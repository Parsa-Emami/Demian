import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';

const blocked=Object.freeze({
    'F-01':'Independent full isolation review and dependency acceptance absent.',
    'F-02':'Public runtime, actual host/operator access and all games not accepted.',
    'F-03':'Only Dino-Run diagnostic runtime is tested; full renderer/lobby, Open World and other games open.',
    'F-04':'Disposable privilege probes do not prove deployed roles or global write freeze.',
    'F-05':'Actual ownership mapping, native conversion and frozen financial baseline absent.',
    'F-06':'Commercial terms, actual financial reconciliation and independent finance approval absent.',
    'F-07':'Native live workload and real queue broker not certified.',
    'F-08':'Real credential delivery, identity proof, deployed authentication and QR/table launch absent.',
    'F-09':'Physical devices, PWA installation/update and main-target mobile acceptance absent.',
    'F-10':'Actual authorized production backup restoration and rollback rehearsal absent.',
    'F-11':'Independent security review and predecessor merge receipts absent.',
    'F-12':'Operational evidence and main integration absent.',
});
const outcomes=v=>Array.isArray(v)&&v.length===2&&[...v].sort().join(',')==='accepted,denied';
const positive=v=>Number.isSafeInteger(v)&&v>0;
const checks=Object.freeze([
    ['sqlite','closure02e-live-browser.json','DEA-CLOSURE-02E',v=>v.verifiedRuns===2&&v.legacyWrites===false&&Array.isArray(v.viewports)&&v.viewports.length===2&&v.viewports.some(x=>x.width===390&&x.height===844)&&v.viewports.some(x=>x.width===1280&&x.height===800)],
    ['mysql','dea16-queue-recovery.json','DEA-16',v=>v.independentOnceWorkers===2&&v.completed===1&&v.staleRejected===2&&v.failedJobs===0&&v.queueRemaining===0],
    ['mysql','closure02-contention.json','DEA-CLOSURE-02',v=>outcomes(v.enrollmentOutcomes)&&outcomes(v.qrOutcomes)&&v.sessions===1&&v.consumedQr===1],
    ['mysql','closure02c-contention.json','DEA-CLOSURE-02C',v=>Array.isArray(v.sealOutcomes)&&v.sealOutcomes.length===2&&v.sealOutcomes.every(x=>x==='accepted')&&outcomes(v.redemptionOutcomes)&&v.receipts===1&&v.redeemedMinor===1000],
    ['mysql','closure02d-rehearsal.json','DEA-CLOSURE-02D',v=>v.tables===64&&positive(v.mappedRows)&&v.resumeVerified===true&&v.repeatedReconciliation===true&&v.sourcePreserved===true&&v.twoCurrencyTotalsVerified===true&&v.sourceReaderDeniedDmlChecks===192&&v.nativeWriterDeniedLegacyDmlChecks===192&&v.nativeReceiptDeleteDenied===true&&v.nativeWriterGrantProbePassed===true&&v.restoredSchemaEqual===true&&v.restoredInventoryEqual===true&&v.encryptedBackup===true&&v.backupTamperDetected===true&&v.globalWriteFreezeVerified===false],
    ['mysql','http.json','PR09',v=>v.users===50&&v.verifiedRuns===50&&v.initialReplayAttempts===100&&v.duplicateReplayAttempts===100&&v.maxInFlightRequests>=50&&v.noProductionWrites===true&&v.noRealPrizeIssuance===true&&v.productionCapacityCertified===false&&v.physicalDeviceVerified===false&&v.independentSecurityAudit===false&&v.failures?.length===0&&Array.isArray(v.security)&&v.security.length>0&&v.security.every(x=>x.passed===true)&&['complete','identity','leaderboard'].every(k=>positive(v.timings?.[k]?.p95Ms)&&v.timings[k].p95Ms<2000&&positive(v.timings[k].p99Ms)&&v.timings[k].p99Ms<4000)&&v.integrity?.status==='ok'],
]);
export function assess({sha,load}){
    assert.match(sha,/^[a-f0-9]{40}$/);
    const results=[];
    for(const [group,file,phase,validate] of checks){
        try{
            const v=load(group,file);
            assert.ok(v&&typeof v==='object'&&!Array.isArray(v));
            assert.equal(v.sourceSha,sha);
            assert.equal(v.status,'passed');
            assert.equal(v.phase,phase);
            if(phase!=='PR09')assert.equal(v.productionAuthorized,false);
            assert.ok(validate(v));
            results.push({group,file,status:'passed'});
        }catch{results.push({group,file,status:'failed_or_missing'});}
    }
    const labPassed=results.every(v=>v.status==='passed');
    return {schema:1,phase:'DEA-CLOSURE-02F',sourceSha:sha,
        status:labPassed?'LAB_EVIDENCE_PASSED_OPERATIONAL_BLOCKED':'LAB_EVIDENCE_FAILED_OR_MISSING',
        labPassed,productionAuthorized:false,tenantOnboardingAuthorized:false,phaseAccepted:false,
        results,operationalGates:Object.entries(blocked).map(([id,reason])=>({id,status:'open',reason}))};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
    assert.equal(process.env.CI,'true');
    const [sqlite,mysql,output]=process.argv.slice(2);
    assert.ok(sqlite&&mysql&&output);
    const report=assess({sha:process.env.GITHUB_SHA,load:(group,file)=>JSON.parse(readFileSync(join(group==='sqlite'?sqlite:mysql,file),'utf8'))});
    mkdirSync(resolve(output),{recursive:true});
    writeFileSync(join(output,'closure02f-acceptance.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report,null,2));
    if(!report.labPassed)process.exitCode=1;
}
