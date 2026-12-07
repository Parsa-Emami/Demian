import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assess} from './closure02f_acceptance.mjs';
const sha='a'.repeat(40);
function fixtures(){
    const base={sourceSha:sha,status:'passed',productionAuthorized:false};
    return {
        'closure02e-live-browser.json':{...base,phase:'DEA-CLOSURE-02E',verifiedRuns:2,legacyWrites:false,viewports:[{width:390,height:844},{width:1280,height:800}]},
        'dea16-queue-recovery.json':{...base,phase:'DEA-16',independentOnceWorkers:2,completed:1,staleRejected:2,failedJobs:0,queueRemaining:0},
        'closure02-contention.json':{...base,phase:'DEA-CLOSURE-02',enrollmentOutcomes:['accepted','denied'],qrOutcomes:['denied','accepted'],sessions:1,consumedQr:1},
        'closure02c-contention.json':{...base,phase:'DEA-CLOSURE-02C',sealOutcomes:['accepted','accepted'],redemptionOutcomes:['accepted','denied'],receipts:1,redeemedMinor:1000},
        'closure02d-rehearsal.json':{...base,phase:'DEA-CLOSURE-02D',tables:64,mappedRows:10,resumeVerified:true,repeatedReconciliation:true,sourcePreserved:true,twoCurrencyTotalsVerified:true,sourceReaderDeniedDmlChecks:192,nativeWriterDeniedLegacyDmlChecks:192,nativeReceiptDeleteDenied:true,nativeWriterGrantProbePassed:true,restoredSchemaEqual:true,restoredInventoryEqual:true,encryptedBackup:true,backupTamperDetected:true,globalWriteFreezeVerified:false},
        'http.json':{...base,phase:'PR09',users:50,verifiedRuns:50,initialReplayAttempts:100,duplicateReplayAttempts:100,maxInFlightRequests:50,noProductionWrites:true,noRealPrizeIssuance:true,productionCapacityCertified:false,physicalDeviceVerified:false,independentSecurityAudit:false,failures:[],security:[{passed:true}],timings:Object.fromEntries(['complete','identity','leaderboard'].map(k=>[k,{p95Ms:999,p99Ms:1500}])),integrity:{status:'ok'}},
    };
}
const run=files=>assess({sha,load:(_group,file)=>files[file]});
test('all matching lab artifacts never authorize production or phase acceptance',()=>{
    const r=run(fixtures());
    assert.equal(r.labPassed,true);assert.equal(r.phaseAccepted,false);assert.equal(r.productionAuthorized,false);
    assert.equal(r.operationalGates.length,12);assert.ok(r.operationalGates.every(g=>g.status==='open'));
});
test('missing, stale, failed, wrong phase and unsafe artifact each fail closed',()=>{
    for(const mutate of [
        f=>delete f['closure02e-live-browser.json'],
        f=>f['closure02-contention.json'].sourceSha='b'.repeat(40),
        f=>f['closure02d-rehearsal.json'].status='failed',
        f=>f['closure02c-contention.json'].phase='DEA-30',
        f=>f['closure02d-rehearsal.json'].productionAuthorized=true,
        f=>f['closure02e-live-browser.json'].legacyWrites=true,
    ]){const f=fixtures();mutate(f);assert.equal(run(f).labPassed,false);}
});
test('reduced coverage, double spending and threshold regression cannot pass',()=>{
    for(const mutate of [
        f=>f['closure02d-rehearsal.json'].nativeWriterDeniedLegacyDmlChecks=191,
        f=>f['closure02c-contention.json'].redemptionOutcomes=['accepted','accepted'],
        f=>f['http.json'].timings.complete.p95Ms=2000,
        f=>f['http.json'].maxInFlightRequests=49,
        f=>f['closure02d-rehearsal.json'].twoCurrencyTotalsVerified=false,
        f=>f['dea16-queue-recovery.json'].failedJobs=1,
    ]){const f=fixtures();mutate(f);assert.equal(run(f).labPassed,false);}
});
test('malformed expected commit is rejected',()=>assert.throws(()=>assess({sha:'latest',load:()=>null})));
