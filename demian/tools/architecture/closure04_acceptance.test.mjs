import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {assessLaboratory,assessIntegration,inspectPredecessor,gitRunner,validateManifest} from './closure04_acceptance.mjs';

const sha='a'.repeat(40);
const flags={productionAuthorized:false,tenantOnboardingAuthorized:false,phaseAccepted:false};
function fixture(){
    return [{schema:1,phase:'DEA-CLOSURE-02F',sourceSha:sha,status:'LAB_EVIDENCE_PASSED_OPERATIONAL_BLOCKED',labPassed:true,...flags,results:['closure02e-live-browser.json','dea16-queue-recovery.json','closure02-contention.json','closure02c-contention.json','closure02d-rehearsal.json','http.json'].map(file=>({file,status:'passed'}))},
    {schema:1,phase:'DEA-CLOSURE-03',sourceSha:sha,status:'FINANCIAL_LAB_PASSED_OPERATIONAL_ACCEPTANCE_OPEN',labPassed:true,...flags,results:['sqlite','mysql'].map(backend=>({backend,status:'passed',suiteTests:603,suiteAssertions:backend==='sqlite'?15568:15567,suiteSkipped:0,certificationAssertions:25}))}];
}
test('requires exact same-source complete non-authorizing laboratory evidence',()=>{
    assert.equal(assessLaboratory(sha,...fixture()).passed,true);
    for(const mutate of [a=>a[0].sourceSha='b'.repeat(40),a=>a[0].results.pop(),a=>a[0].results[0]=a[0].results[1],a=>a[1].results[0].suiteSkipped=1,a=>a[1].results[0].suiteTests=602,a=>a[1].results[0].suiteAssertions=15567,a=>a[1].results[0].certificationAssertions=24,a=>a[1].productionAuthorized=true,a=>a[1].phaseAccepted=true,a=>a[1]=null]){
        const a=fixture();mutate(a);assert.equal(assessLaboratory(sha,...a).passed,false);
    }
});
test('content equivalence does not certify history, main or production',()=>{
    const predecessors=Array.from({length:22},(_,i)=>({pr:188+i,status:'ancestor'}));
    const args={sha,context:'main_pull_request',lab:{passed:true},predecessors,baselineContained:true,targetContained:true};
    let r=assessIntegration(args);assert.equal(r.historyComplete,true);assert.equal(r.mainLabVerified,false);assert.equal(r.phaseAccepted,false);
    predecessors[0].status='content_covered_history_open';r=assessIntegration(args);assert.equal(r.candidatePassed,true);assert.equal(r.historyComplete,false);
    predecessors[0].status='merge_conflict';assert.equal(assessIntegration(args).candidatePassed,false);
    predecessors[0].status='ancestor';assert.equal(assessIntegration({...args,targetContained:false}).historyComplete,false);
    r=assessIntegration({...args,context:'main'});assert.equal(r.mainLabVerified,true);assert.equal(r.paymentIntegrationAuthorized,false);assert.equal(r.productionAuthorized,false);
});
test('real Git distinguishes ancestors, mirrored changes, conflicts and changed heads',()=>{
    const dir=mkdtempSync(join(tmpdir(),'dea04-'));
    try{
        const git=gitRunner(dir);const run=(...a)=>{const r=git(...a);assert.equal(r.status,0,a.join(' '));return r.stdout.trim();};
        run('init','-b','main');run('config','user.name','Fixture');run('config','user.email','fixture@example.invalid');
        writeFileSync(join(dir,'a'),'base');run('add','.');run('commit','-m','base');const base=run('rev-parse','HEAD');
        run('checkout','-b','predecessor');writeFileSync(join(dir,'a'),'mirrored');run('commit','-am','predecessor');const tip=run('rev-parse','HEAD');
        run('checkout','main');writeFileSync(join(dir,'a'),'mirrored');run('commit','-am','candidate');const head=run('rev-parse','HEAD'),tree=run('rev-parse','HEAD^{tree}');
        const p={pr:188,branch:'dea-fixture',sha:tip};
        assert.equal(inspectPredecessor(git,p,head,tree,tip).status,'content_covered_history_open');
        assert.equal(inspectPredecessor(git,p,head,tree,base).status,'branch_head_changed');
        assert.equal(inspectPredecessor(git,{...p,sha:base},head,tree,base).status,'ancestor');
        run('checkout','-b','conflict',base);writeFileSync(join(dir,'a'),'conflict');run('commit','-am','conflict');const conflict=run('rev-parse','HEAD');
        assert.equal(inspectPredecessor(git,{...p,sha:conflict},head,tree,conflict).status,'merge_conflict');
        run('checkout','-b','missing',base);writeFileSync(join(dir,'b'),'missing');run('add','.');run('commit','-m','missing');const missing=run('rev-parse','HEAD');
        const r=inspectPredecessor(git,{...p,sha:missing},head,tree,missing);assert.equal(r.status,'unintegrated_changes');assert.deepEqual(r.changedPaths,['b']);
    }finally{rmSync(dir,{recursive:true,force:true});}
});
test('manifest cannot silently omit a predecessor',()=>{
    const m={schema:1,phase:'DEA-CLOSURE-04',baselineMain:sha,predecessors:Array.from({length:22},(_,i)=>({pr:188+i,branch:'dea-'+i,sha}))};
    validateManifest(m);m.predecessors.pop();assert.throws(()=>validateManifest(m));
});
