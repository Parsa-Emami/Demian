import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assess} from './closure03_acceptance.mjs';
const sha='a'.repeat(40);
const fixture=()=>Object.fromEntries(['sqlite','mysql'].map(backend=>[backend,{schema:1,phase:'DEA-CLOSURE-03',sourceSha:sha,backend,status:'passed',suiteTests:602,suiteAssertions:15000,suiteSkipped:0,certificationTests:1,certificationAssertions:18,productionAuthorized:false,independentReview:false}]));
test('successful laboratory evidence never authorizes production',()=>{
    const r=assess(sha,fixture());assert.equal(r.labPassed,true);assert.equal(r.phaseAccepted,false);assert.equal(r.productionAuthorized,false);
});
test('missing, stale, swapped, skipped and overclaiming reports fail',()=>{
    for(const mutate of [f=>delete f.mysql,f=>f.mysql.sourceSha='b'.repeat(40),f=>f.mysql.backend='sqlite',f=>f.mysql.certificationTests=0,f=>f.mysql.certificationAssertions=0,f=>f.mysql.productionAuthorized=true,f=>f.mysql.independentReview=true]){
        const f=fixture();mutate(f);assert.equal(assess(sha,f).labPassed,false);
    }
});
