import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize,validatePhaseEvidence } from '../../../tools/architecture/fitness_policy.mjs';

const checks=[{id:'FIT-01',mode:'blocking'},{id:'FIT-02',mode:'blocking'},{id:'FIT-14',mode:'separate-ci'}];
const result=(id,status)=>({id,status});
test('fitness is fail-closed for failure, missing results and duplicates',()=>{
    assert.equal(summarize(checks,[result('FIT-01','PASS')],'strict').status,'FAIL');
    assert.equal(summarize(checks,[result('FIT-01','PASS'),result('FIT-02','FAIL')],'strict').status,'FAIL');
    assert.equal(summarize(checks,[result('FIT-01','PASS'),result('FIT-02','PASS'),result('FIT-02','PASS')],'strict').status,'FAIL');
    assert.equal(summarize(checks,[result('FIT-01','PASS'),result('FIT-02','PASS'),result('unknown','PASS')],'strict').status,'FAIL');
});
test('strict requires all gates and local status never authorizes deployment',()=>{
    const results=[result('FIT-01','PASS'),result('FIT-02','NOT_RUN')];
    assert.equal(summarize(checks,results,'strict').status,'FAIL');
    assert.equal(summarize(checks,results,'local').status,'LOCAL_ONLY');
    const pass=summarize(checks,[result('FIT-01','PASS'),result('FIT-02','PASS')],'strict');
    assert.equal(pass.status,'PASS');
    assert.equal(pass.productionAuthorized,false);
    assert.equal(pass.tenancyAuthorized,false);
});
const phases=()=>Array.from({length:70},(_,i)=>{
    const id='DEA-'+String(i+1).padStart(2,'0');
    return {id,dependencies:i?['DEA-'+String(i).padStart(2,'0')]:[],evidence:'evidence/'+id+'.json',status:'PLANNED'};
});
const read=path=>({phase:path.match(/DEA-\d+/)[0],baseline:'a'.repeat(40),productionAuthorized:false});
test('phase evidence rejects premature verification and missing receipts',()=>{
    const roadmap={schemaVersion:1,phases:phases()};
    roadmap.phases[1].status='VERIFIED';
    const errors=validatePhaseEvidence(roadmap,read);
    assert.ok(errors.includes('Unaccepted phase dependency: DEA-02'));
    assert.ok(errors.includes('Missing formal acceptance receipt: DEA-02'));
});
test('phase evidence rejects missing files and unsafe paths',()=>{
    const roadmap={schemaVersion:1,phases:phases()};
    roadmap.phases[0].status='IMPLEMENTED_PENDING_CI_REVIEW';
    assert.deepEqual(validatePhaseEvidence(roadmap,read),[]);
    assert.ok(validatePhaseEvidence(roadmap,()=>{throw Error('missing');}).includes('Missing phase evidence/review: DEA-01'));
    roadmap.phases[0].evidence='../outside.json';
    assert.ok(validatePhaseEvidence(roadmap,read).includes('Invalid evidence path: DEA-01'));
});
