import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';

export function assess(sha,reports){
    assert.match(sha,/^[a-f0-9]{40}$/);
    const results=[];
    for (const backend of ['sqlite','mysql']) {
        const v=reports[backend];
        const ok=v?.schema===1&&v.phase==='DEA-CLOSURE-03'&&v.sourceSha===sha&&v.backend===backend&&v.status==='passed'&&v.certificationTests===1&&Number.isSafeInteger(v.certificationAssertions)&&v.certificationAssertions>0&&Number.isSafeInteger(v.suiteTests)&&v.suiteTests>=v.certificationTests&&Number.isSafeInteger(v.suiteAssertions)&&v.suiteAssertions>=v.certificationAssertions&&Number.isSafeInteger(v.suiteSkipped)&&v.suiteSkipped>=0&&v.suiteSkipped<v.suiteTests&&v.productionAuthorized===false&&v.independentReview===false;
        results.push({backend,status:ok?'passed':'failed_or_missing',...(ok?{suiteTests:v.suiteTests,suiteAssertions:v.suiteAssertions,suiteSkipped:v.suiteSkipped,certificationAssertions:v.certificationAssertions}:{})});
    }
    const labPassed=results.every(v=>v.status==='passed');
    return {schema:1,phase:'DEA-CLOSURE-03',sourceSha:sha,status:labPassed?'FINANCIAL_LAB_PASSED_OPERATIONAL_ACCEPTANCE_OPEN':'LAB_EVIDENCE_FAILED_OR_MISSING',labPassed,productionAuthorized:false,tenantOnboardingAuthorized:false,phaseAccepted:false,results,
        openGates:['02F predecessor and main integration','Independent security and accounting review','Real legacy ownership, migration and currency reconciliation','Deployed least privilege and write freeze','Physical mobile/PWA and full-game visual runtime','Actual credential delivery and recovery','Real infrastructure load, queue broker, backup and recovery']};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
    assert.equal(process.env.CI,'true');
    const [sqlite,mysql,output]=process.argv.slice(2);
    assert.ok(sqlite&&mysql&&output);
    const read=p=>{try{return JSON.parse(readFileSync(p,'utf8'));}catch{return null;}};
    const report=assess(process.env.GITHUB_SHA,{sqlite:read(sqlite),mysql:read(mysql)});
    mkdirSync(dirname(output),{recursive:true});
    writeFileSync(output,JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report,null,2));
    if(!report.labPassed)process.exitCode=1;
}
