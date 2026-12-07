import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { inspectLocks, validateRegistry, validateDebt, run } from '../../../tools/architecture/dependency_governance.mjs';

const root=resolve(import.meta.dirname,'../../..');
const read=p=>JSON.parse(readFileSync(resolve(root,'docs/enterprise-architecture',p),'utf8'));
const registry=read('dependencies/registry.json');
const debt=read('technical-debt.json');
const adrs=read('adr/registry.json');
const phases=read('roadmap.json').phases;
const inputs=()=>Object.fromEntries(['composer.json','composer.lock','package.json','package-lock.json'].map(p=>[p,readFileSync(resolve(root,p))]));

test('DEA dependency inventory and debt registry match actual manifests and locks',()=>{
    const report=run(root,null,'2026-12-07');
    assert.deepEqual(report.violations,[]);
    assert.equal(report.exceptions,debt.exceptions.length);
});
test('DEA rejects unregistered lock drift and mismatched npm root',()=>{
    const data=inputs();
    data['composer.lock']=Buffer.concat([data['composer.lock'],Buffer.from('\n')]);
    assert.ok(validateRegistry(registry,inspectLocks(data),adrs).includes('Dependency inventory drift: files'));
    const npm=JSON.parse(data['package-lock.json']);
    npm.packages[''].dependencies.three='^1.0.0';
    data['package-lock.json']=Buffer.from(JSON.stringify(npm));
    assert.ok(inspectLocks(data).errors.includes('npm root lock/manifest mismatch'));
});
test('DEA rejects rewriting dependency history and dropping debt',()=>{
    const next=structuredClone(registry);
    next.revisions[0].reason='rewritten';
    assert.ok(validateRegistry(next,inspectLocks(inputs()),adrs,registry).some(e=>e.includes('Historical dependency revision rewritten')));
    const changed=structuredClone(debt);
    changed.items.shift();
    assert.ok(validateDebt(changed,phases,'2026-12-07',debt).errors.includes('Historical debt removed: TD-01'));
});
test('DEA rejects expired or unreviewed exceptions and unsupported closure',()=>{
    const next=structuredClone(debt);
    next.items[0].status='closed';
    next.exceptions.push({id:'EX-001',debtId:next.items[0].id,owner:'Architecture',scope:'fixture only',reason:'fixture',created:'2026-11-01',expires:'2026-12-07',reviewEvidence:'fixture',status:'reviewed'});
    const result=validateDebt(next,phases,'2026-12-07');
    assert.ok(result.errors.includes('Expired exception: EX-001'));
    assert.ok(result.errors.includes('Closed debt missing evidence: TD-01'));
    next.exceptions[0].status='proposed';
    assert.ok(validateDebt(next,phases,'2026-12-07').errors.includes('Invalid exception: EX-001'));
});
