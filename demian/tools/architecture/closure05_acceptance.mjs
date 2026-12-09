import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gitRunner,inspectPredecessor,assessLaboratory} from './closure04_acceptance.mjs';

const oid=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
export function validateManifest(m){
    assert.equal(m.schema,1);assert.equal(m.phase,'DEA-CLOSURE-05');assert.ok(oid(m.baselineMain));
    assert.equal(m.predecessors.length,43);
    const branches=new Set();
    for(const [i,p] of m.predecessors.entries()){
        assert.equal(p.pr,188+i);assert.match(p.branch,/^dea-[a-z0-9-]+$/);assert.ok(oid(p.sha));assert.ok(!branches.has(p.branch));branches.add(p.branch);
    }
}
export function assess({sha,lab,financial,predecessors,baselineContained,targetContained,context}){
    assert.ok(oid(sha));
    const financialPassed=financial?.schema===1&&financial.phase==='DEA-34'&&financial.sourceSha===sha&&financial.labPassed===true&&financial.productionAuthorized===false&&financial.phaseAccepted===false&&financial.externalProviderVerified===false&&financial.independentReview===false;
    const historyComplete=predecessors.length===43&&predecessors.every(p=>p.status==='ancestor');
    const passed=lab.passed===true&&financialPassed&&historyComplete&&baselineContained&&targetContained;
    return {schema:1,phase:'DEA-CLOSURE-05',sourceSha:sha,context,status:passed?'INTEGRATION_LAB_PASSED_OPERATIONAL_OPEN':'INTEGRATION_BLOCKED',passed,historyComplete,baselineContained,targetContained,lab,financialPassed,predecessors,phaseAccepted:false,productionAuthorized:false,tenantOnboardingAuthorized:false,paymentIntegrationAuthorized:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
    assert.equal(process.env.CI,'true');const [manifest,isolation,financial,dea34,output]=process.argv.slice(2);assert.ok(output);
    const read=p=>JSON.parse(readFileSync(p,'utf8'));const m=read(manifest);validateManifest(m);
    const sha=process.env.GITHUB_SHA;assert.ok(oid(sha));const git=gitRunner(process.cwd());
    const checked=(...args)=>{const r=git(...args);assert.equal(r.status,0);return r.stdout.trim();};
    const ancestor=(a,b)=>{const r=git('merge-base','--is-ancestor',a,b);assert.ok([0,1].includes(r.status));return r.status===0;};
    assert.equal(checked('rev-parse','HEAD'),sha);const tree=checked('rev-parse',sha+'^{tree}');
    const target=process.env.DEA_TARGET_SHA;assert.ok(oid(target));
    const refs=checked('ls-remote','--heads','origin',...m.predecessors.map(p=>'refs/heads/'+p.branch));
    const current=new Map(refs.split('\n').filter(Boolean).map(l=>{const [s,ref]=l.split('\t');return [ref.replace(/^refs\/heads\//,''),s];}));
    const predecessors=m.predecessors.map(p=>current.has(p.branch)?inspectPredecessor(git,p,sha,tree,current.get(p.branch)):{pr:p.pr,branch:p.branch,status:'branch_unavailable'});
    const result=assess({sha,lab:assessLaboratory(sha,read(isolation),read(financial)),financial:read(dea34),predecessors,baselineContained:ancestor(m.baselineMain,sha),targetContained:ancestor(target,sha),context:process.env.GITHUB_REF==='refs/heads/main'?'main':'candidate'});
    mkdirSync(dirname(output),{recursive:true});writeFileSync(output,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));if(!result.passed)process.exitCode=1;
}
