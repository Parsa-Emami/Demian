import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';

export function assess(sha,reports,race){
    assert.match(sha,/^[0-9a-f]{40}$/);
    const results=['sqlite','mysql'].map(backend=>{
        const v=reports[backend];
        const ok=v?.schema===1&&v.phase==='DEA-34'&&v.sourceSha===sha&&v.backend===backend&&v.status==='passed'&&v.tests===2&&Number.isSafeInteger(v.assertions)&&v.assertions>=2&&Number.isSafeInteger(v.suiteTests)&&v.suiteTests>=610&&v.productionAuthorized===false&&v.independentReview===false&&v.externalProviderVerified===false;
        return {backend,passed:ok,...(ok?{tests:v.tests,assertions:v.assertions,suiteTests:v.suiteTests}:{})};
    });
    const competing=v=>Array.isArray(v)&&v.length===2&&v.filter(x=>x==='accepted').length===1&&v.every(x=>['accepted','denied','contention'].includes(x));
    const racePassed=race?.schema===1&&race.phase==='DEA-34'&&race.sourceSha===sha&&race.status==='passed'&&JSON.stringify(race.paymentDuplicate)===JSON.stringify(['accepted','accepted'])&&competing(race.paymentCompeting)&&Array.isArray(race.webhookDuplicates)&&race.webhookDuplicates.length===2&&race.webhookDuplicates.includes(true)&&race.webhookDuplicates.includes(false)&&competing(race.lifecycleCompeting)&&race.intents===2&&race.webhooks===1&&race.outbox===1&&race.lifecycleCommands===1&&race.productionAuthorized===false;
    const labPassed=results.every(r=>r.passed)&&racePassed;
    return {schema:1,phase:'DEA-34',sourceSha:sha,labPassed,results,racePassed,status:labPassed?'FINANCIAL_LAB_PASSED_EXTERNAL_ACCEPTANCE_OPEN':'LAB_EVIDENCE_FAILED_OR_MISSING',productionAuthorized:false,tenantOnboardingAuthorized:false,phaseAccepted:false,externalProviderVerified:false,independentReview:false,openGates:['External provider sandbox','Actual settlement and refund reconciliation','Independent finance and security review','Operational and predecessor acceptance']};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
    assert.equal(process.env.CI,'true');
    const [sqlite,mysql,race,output]=process.argv.slice(2);assert.ok(sqlite&&mysql&&race&&output);
    const read=p=>{try{return JSON.parse(readFileSync(p,'utf8'));}catch{return null;}};
    const report=assess(process.env.GITHUB_SHA,{sqlite:read(sqlite),mysql:read(mysql)},read(race));
    mkdirSync(dirname(output),{recursive:true});writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));if(!report.labPassed)process.exitCode=1;
}
