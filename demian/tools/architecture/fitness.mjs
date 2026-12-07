import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { summarize, validatePhaseEvidence } from './fitness_policy.mjs';

const root=resolve(import.meta.dirname,'../..');
const docs=resolve(root,'docs/enterprise-architecture');
const read=name=>JSON.parse(readFileSync(resolve(docs,name),'utf8'));
const opts=Object.fromEntries(process.argv.slice(2).map(arg=>{
    const i=arg.indexOf('=');
    if (!arg.startsWith('--') || i<0) throw Error('Expected --key=value');
    return [arg.slice(2,i),arg.slice(i+1)];
}));
if (Object.keys(opts).some(k=>!['mode','base','output'].includes(k))) throw Error('Unknown option');
const mode=opts.mode??'local';
if (!['local','strict'].includes(mode)) throw Error('Invalid mode');
const output=resolve(opts.output??resolve(root,'storage/app/qa/dea-fitness'));
mkdirSync(output,{recursive:true});
const scratch=mkdtempSync(resolve(tmpdir(),'dea-fitness-'));
const baseline=read('fitness/baseline.json');
const policy=read('fitness/policy.json');
const expected=Array.from({length:14},(_,i)=>'FIT-'+String(i+1).padStart(2,'0'));
if (policy.schemaVersion!==1 || policy.productionAuthorized!==false || policy.tenancyAuthorized!==false || JSON.stringify(policy.checks.map(c=>c.id))!==JSON.stringify(expected) || policy.checks.slice(0,13).some(c=>c.mode!=='blocking') || policy.checks[13].mode!=='separate-ci') throw Error('Invalid fitness policy');
const results=[];
const sha=/^[a-f0-9]{40}$/;
const execute=(cmd,args,cwd=root)=> {
    const p=spawnSync(cmd,args,{cwd,encoding:'utf8',timeout:180000,maxBuffer:32*1024*1024});
    return {ok:p.status===0&&!p.error,exitCode:p.status,stdout:p.stdout??'',stderr:p.stderr??'',error:p.error?.message??null};
};
const git=(...args)=>{
    const r=execute('git',['-C',root,...args]);
    if (!r.ok) throw Error('Git read failed: '+args[0]+' '+(r.error??r.stderr.trim()));
    return r.stdout;
};
function step(id,fn) {
    try {
        const r=fn();
        if (r?.skipped) {results.push({id,status:'NOT_RUN',reason:r.skipped});return;}
        const ok=r?.ok!==false;
        if (r?.stdout!==undefined) writeFileSync(resolve(output,id+'.stdout.txt'),r.stdout);
        if (r?.stderr) writeFileSync(resolve(output,id+'.stderr.txt'),r.stderr);
        results.push({id,status:ok?'PASS':'FAIL',exitCode:r?.exitCode??(ok?0:1),error:r?.error??null,...(r?.details?{details:r.details}:{})});
    } catch(error) {
        results.push({id,status:'FAIL',error:String(error.message??error)});
    }
}
const php=(file,...args)=>execute('php',['tools/architecture/'+file,...args]);
const node=(file,...args)=>execute(process.execPath,[file,...args]);
const requireCommit=value=>{
    if (!sha.test(value??'')) throw Error('Missing or invalid comparison SHA');
    if (git('cat-file','-t',value).trim()!=='commit') throw Error('Comparison object is not a commit');
    return value;
};
const priorFiles={
    'contracts.json':'contracts/registry.json',
    'baseline.json':'contracts/v1-baseline.json',
    'adr.json':'adr/registry.json',
    'dependencies.json':'dependencies/registry.json',
    'debt.json':'technical-debt.json'
};
const fromCommit=(commit,path)=>git('show',commit+':demian/docs/enterprise-architecture/'+path);
const existsAt=(commit,path)=> {
    const listing=git('ls-tree','--full-tree','-r','--name-only',commit,'--','demian/docs/enterprise-architecture/'+path);
    return listing.trim()==='demian/docs/enterprise-architecture/'+path;
};
function history(commit,label,required) {
    const dir=resolve(scratch,label);mkdirSync(dir);
    const available=Object.fromEntries(Object.entries(priorFiles).map(([name,path])=>[name,existsAt(commit,path)]));
    const contractNames=['contracts.json','baseline.json','adr.json'], depNames=['dependencies.json','debt.json'];
    const all=(names)=>names.every(n=>available[n]);
    const any=(names)=>names.some(n=>available[n]);
    if ((required&&!all([...contractNames,...depNames])) || (any(contractNames)&&!all(contractNames)) || (any(depNames)&&!all(depNames))) throw Error('Incomplete historical governance registry: '+label);
    for (const [name,path] of Object.entries(priorFiles)) if(available[name]) writeFileSync(resolve(dir,name),fromCommit(commit,path));
    const checks=[];
    if (all(contractNames)) checks.push(php('contracts.php',...contractNames.map(n=>resolve(dir,n))));
    if (all(depNames)) checks.push(node('tools/architecture/dependency_governance.mjs',dir));
    return {ok:checks.every(c=>c.ok),stdout:checks.map(c=>c.stdout).join('\n'),stderr:checks.map(c=>c.stderr).join('\n'),details:{comparison:commit,registries:available}};
}
let candidate=null,anchor=null,base=null;
try {
    step('FIT-01',()=>{
        const roadmap=read('roadmap.json'), audit=read('baseline.json');
        candidate=requireCommit(git('rev-parse','HEAD').trim());
        anchor=requireCommit(baseline.sourceCommit);
        if (baseline.schemaVersion!==1 || baseline.initialAuditCommit!==audit.commit || git('rev-parse',anchor+'^{tree}').trim()!==baseline.sourceTree) throw Error('Fitness anchor identity mismatch');
        if (opts.base) base=requireCommit(opts.base);
        else if (mode==='strict') throw Error('Strict mode requires actual base SHA');
        if (base&&existsAt(base,'fitness/baseline.json') && JSON.stringify(JSON.parse(fromCommit(base,'fitness/baseline.json')))!==JSON.stringify(baseline)) throw Error('Pinned fitness baseline changed');
        requireCommit(audit.commit);
        if (roadmap.baseline!==audit.commit || !Array.isArray(audit.sources) || audit.sources.length<15) throw Error('Invalid historical audit');
        const seen=new Set();
        for (const entry of audit.sources) {
            if (!sha.test(entry.blob)||typeof entry.path!=='string'||entry.path.startsWith('/')||entry.path.split('/').includes('..')||seen.has(entry.path)) throw Error('Invalid audit source entry');
            if (git('rev-parse',audit.commit+':'+entry.path).trim()!==entry.blob) throw Error('Historical audit blob mismatch: '+entry.path);
            seen.add(entry.path);
        }
        return {details:{candidate,anchor,base,auditSources:seen.size}};
    });
    step('FIT-02',()=>php('check.php'));
    step('FIT-03',()=>php('context_map.php'));
    step('FIT-04',()=>php('weekly_catalog.php','--check'));
    step('FIT-05',()=>php('contracts.php'));
    step('FIT-06',()=>node('tools/architecture/dependency_governance.mjs'));
    step('FIT-07',()=>execute('composer',['validate','--no-check-publish']));
    step('FIT-08',()=>anchor?php('cycle_gate.php',anchor):({ok:false,error:'Anchor not available'}));
    step('FIT-09',()=>base?php('cycle_gate.php',base):({skipped:'No actual base supplied'}));
    step('FIT-10',()=>anchor?history(anchor,'anchor',true):({ok:false,error:'Anchor not available'}));
    step('FIT-11',()=>base?history(base,'base',false):({skipped:'No actual base supplied'}));
    step('FIT-12',()=>{
        const errors=validatePhaseEvidence(read('roadmap.json'),read);
        return {ok:!errors.length,stdout:JSON.stringify({violations:errors},null,2)};
    });
    step('FIT-13',()=>execute(process.execPath,['--test','tests/js/architecture/EnterpriseArchitectureContract.test.js','tests/js/architecture/DependencyGovernance.test.js','tests/js/architecture/FitnessPolicy.test.js']));
    const report={schemaVersion:1,mode,candidate,base,anchor,checks:results,...summarize(policy.checks,results,mode),separateChecks:[{id:'FIT-14',status:'EXTERNAL_CI_REQUIRED'}]};
    writeFileSync(resolve(output,'report.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report,null,2));
    if(report.status==='FAIL') process.exitCode=1;
} finally { rmSync(scratch,{recursive:true,force:true}); }
