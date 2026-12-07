import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const paths = ['composer.json','composer.lock','package.json','package-lock.json'];
const severity = ['critical','high','medium','low'];
const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
const nonempty = s => typeof s === 'string' && s.trim().length > 0;
const blob = bytes => createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const sorted = value => Array.isArray(value) ? value.map(sorted) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k=>[k,sorted(value[k])])) : value;
const same = (a,b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

export function inspectLocks(inputs) {
    const [composer, cl, pkg, nl] = paths.map(p=>JSON.parse(inputs[p].toString('utf8')));
    const errors = [];
    const direct = (manifest, dev, lookup) => Object.entries({...manifest,...dev}).filter(([name])=>name!=='php').map(([name,constraint])=>{
        const version=lookup(name);
        if (!nonempty(version)) errors.push('Missing direct locked dependency: '+name);
        return {name,constraint,version,scope:Object.hasOwn(manifest,name)?'runtime':'development'};
    });
    const all = [...cl.packages,...cl['packages-dev']];
    if (new Set(all.map(p=>p.name)).size!==all.length) errors.push('Duplicate Composer package');
    const npmRoot = nl.packages[''];
    if (nl.lockfileVersion!==3 || !same(pkg.dependencies??{},npmRoot?.dependencies??{}) || !same(pkg.devDependencies??{},npmRoot?.devDependencies??{})) errors.push('npm root lock/manifest mismatch');
    if (!same(composer.require.php,cl.platform?.php) || !same(composer.config?.platform??{},cl['platform-overrides']??{})) errors.push('Composer platform lock mismatch');
    if (!/^[a-f0-9]{32}$/.test(cl['content-hash']??'')) errors.push('Missing Composer content hash');
    const comp = direct(composer.require??{},composer['require-dev']??{},name=>all.find(p=>p.name===name)?.version);
    const npm = direct(pkg.dependencies??{},pkg.devDependencies??{},name=>nl.packages['node_modules/'+name]?.version);
    return {files:Object.fromEntries(paths.map(p=>[p,blob(inputs[p])])),composer:{runtime:cl.packages.length,development:cl['packages-dev'].length,platform:cl.platform,platformOverrides:cl['platform-overrides'],direct:comp},npm:{lockfileVersion:nl.lockfileVersion,entries:Object.keys(nl.packages).length-1,direct:npm},errors};
}

export function validateRegistry(registry, snapshot, adrs, prior=null) {
    const errors=[...snapshot.errors];
    const revisions=registry?.revisions??[];
    const knownAdrs=new Set((adrs?.decisions??[]).map(a=>a.id));
    if (registry?.schemaVersion!==1 || !Array.isArray(revisions) || !revisions.length) return [...errors,'Invalid dependency registry'];
    for (const [i,r] of revisions.entries()) {
        if (r.id!=='DEP-'+String(i+1).padStart(3,'0') || !nonempty(r.reason) || !knownAdrs.has(r.adr) || !/^DEA-(0[1-9]|[1-6][0-9]|70)$/.test(r.phase??'')) errors.push('Invalid dependency revision: '+r.id);
        if (Object.keys(r.files??{}).length!==paths.length || paths.some(p=>!/^[a-f0-9]{40}$/.test(r.files?.[p]??''))) errors.push('Invalid lock blob identity: '+r.id);
        if (i && same(r.files,revisions[i-1].files)) errors.push('Redundant dependency revision: '+r.id);
        if (i && r.adr===revisions[i-1].adr) errors.push('Dependency revision requires new ADR: '+r.id);
    }
    const latest=revisions.at(-1);
    for (const key of ['files','composer','npm']) if (!same(latest[key],snapshot[key])) errors.push('Dependency inventory drift: '+key);
    if (prior) {
        if (prior.schemaVersion!==registry.schemaVersion || !Array.isArray(prior.revisions)) errors.push('Invalid prior dependency registry');
        else for (const [i,r] of prior.revisions.entries()) if (!same(r,revisions[i])) errors.push('Historical dependency revision rewritten: '+r.id);
    }
    return errors;
}

export function validateDebt(registry, phases, now, previous=null) {
    const errors=[], overdue=[], seen=new Set(), ids=new Set(phases.map(p=>p.id));
    if (registry?.schemaVersion!==1 || !validDate(registry.asOf) || !validDate(now) || !Array.isArray(registry.items) || !Array.isArray(registry.exceptions)) return {errors:['Invalid debt registry'],overdue};
    for (const item of registry.items) {
        if (!/^TD-\d{2,}$/.test(item.id??'') || seen.has(item.id) || !severity.includes(item.severity) || !nonempty(item.owner) || !ids.has(item.phase) || !validDate(item.due) || !nonempty(item.remediation) || typeof item.releaseBlocker!=='boolean' || !['open','closed'].includes(item.status) || !Array.isArray(item.evidence)) errors.push('Invalid debt item: '+item.id);
        if (item.status==='closed' && (!item.evidence?.length || !item.evidence.every(nonempty))) errors.push('Closed debt missing evidence: '+item.id);
        if (item.status==='open' && item.due<now) overdue.push(item.id);
        seen.add(item.id);
    }
    if (previous) for (const item of previous.items??[]) if (!seen.has(item.id)) errors.push('Historical debt removed: '+item.id);
    const exceptionIds=new Set();
    for (const ex of registry.exceptions) {
        if (!/^EX-\d{3,}$/.test(ex.id??'') || exceptionIds.has(ex.id) || !seen.has(ex.debtId) || !nonempty(ex.owner) || !nonempty(ex.scope) || !nonempty(ex.reason) || !nonempty(ex.reviewEvidence) || !validDate(ex.expires) || !validDate(ex.created) || ex.expires<=ex.created || ex.created>now || ex.status!=='reviewed') errors.push('Invalid exception: '+ex.id);
        if (ex.expires<=now) errors.push('Expired exception: '+ex.id);
        exceptionIds.add(ex.id);
    }
    return {errors,overdue};
}

export function run(root, priorDir=null, now=new Date().toISOString().slice(0,10)) {
    const read = p=>JSON.parse(readFileSync(p,'utf8'));
    const docs=resolve(root,'docs/enterprise-architecture');
    const snapshot=inspectLocks(Object.fromEntries(paths.map(p=>[p,readFileSync(resolve(root,p))])));
    const registry=read(resolve(docs,'dependencies/registry.json'));
    const debt=read(resolve(docs,'technical-debt.json'));
    const roadmap=read(resolve(docs,'roadmap.json'));
    const adrs=read(resolve(docs,'adr/registry.json'));
    const errors=validateRegistry(registry,snapshot,adrs,priorDir?read(resolve(priorDir,'dependencies.json')):null);
    const d=validateDebt(debt,roadmap.phases,now,priorDir?read(resolve(priorDir,'debt.json')):null);
    return {schemaVersion:1,asOf:now,dependencyInventory:snapshot,debts:debt.items.length,overdue:d.overdue,exceptions:debt.exceptions.length,violations:[...errors,...d.errors]};
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
    const report=run(resolve(import.meta.dirname,'../..'),process.argv[2]??null);
    console.log(JSON.stringify(report,null,2));
    if (report.violations.length) process.exitCode=1;
}
