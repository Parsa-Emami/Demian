import assert from 'node:assert/strict';
import test from 'node:test';
import {assess,validateManifest} from './closure05_acceptance.mjs';
const sha='a'.repeat(40);
const predecessors=Array.from({length:43},(_,i)=>({pr:188+i,branch:'dea-'+i,sha,status:'ancestor'}));
const manifest={schema:1,phase:'DEA-CLOSURE-05',baselineMain:sha,predecessors};
const financial={schema:1,phase:'DEA-34',sourceSha:sha,labPassed:true,productionAuthorized:false,phaseAccepted:false,externalProviderVerified:false,independentReview:false};
const valid={sha,lab:{passed:true},financial,predecessors,baselineContained:true,targetContained:true,context:'candidate'};
test('requires all exact predecessor ancestors and both laboratory gates',()=>{
    validateManifest(manifest);assert.equal(assess(valid).passed,true);assert.equal(assess(valid).productionAuthorized,false);
    for(const change of [{predecessors:predecessors.slice(1)},{predecessors:predecessors.map((p,i)=>i===0?{...p,status:'content_covered_history_open'}:p)},{targetContained:false},{baselineContained:false},{lab:{passed:false}},{financial:{...financial,sourceSha:'b'.repeat(40)}},{financial:{...financial,phaseAccepted:true}}])assert.equal(assess({...valid,...change}).passed,false);
    assert.throws(()=>validateManifest({...manifest,predecessors:predecessors.slice(1)}));
});
