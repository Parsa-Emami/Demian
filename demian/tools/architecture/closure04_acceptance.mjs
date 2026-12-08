import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';

const oid=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const isolationFiles=['closure02e-live-browser.json','dea16-queue-recovery.json','closure02-contention.json','closure02c-contention.json','closure02d-rehearsal.json','http.json'];
const closedFlags=v=>v?.productionAuthorized===false&&v.tenantOnboardingAuthorized===false&&v.phaseAccepted===false;
const integer=(v,min)=>Number.isSafeInteger(v)&&v>=min;
export function assessLaboratory(sha,isolation,financial){
    assert.ok(oid(sha));
    const common=(v,phase,status)=>v?.schema===1&&v.phase===phase&&v.sourceSha===sha&&v.status===status&&v.labPassed===true&&closedFlags(v);
    const i=common(isolation,'DEA-CLOSURE-02F','LAB_EVIDENCE_PASSED_OPERATIONAL_BLOCKED')&&Array.isArray(isolation.results)&&isolation.results.length===6&&isolationFiles.every(file=>isolation.results.filter(x=>x?.file===file&&x.status==='passed').length===1);
    const f=common(financial,'DEA-CLOSURE-03','FINANCIAL_LAB_PASSED_OPERATIONAL_ACCEPTANCE_OPEN')&&Array.isArray(financial.results)&&financial.results.length===2&&['sqlite','mysql'].every(backend=>financial.results.filter(x=>x?.backend===backend&&x.status==='passed'&&integer(x.suiteTests,603)&&integer(x.suiteAssertions,backend==='sqlite'?15568:15567)&&integer(x.certificationAssertions,25)&&x.suiteAssertions>=x.certificationAssertions&&x.suiteSkipped===0).length===1);
    return {isolation:Boolean(i),financial:Boolean(f),passed:Boolean(i&&f)};
}
export function validateManifest(m){
    assert.equal(m?.schema,1);assert.equal(m.phase,'DEA-CLOSURE-04');assert.ok(oid(m.baselineMain));
    assert.equal(m.predecessors.length,22);
    for(const [i,p] of m.predecessors.entries()){
        assert.equal(p.pr,188+i);assert.match(p.branch,/^dea-[a-z0-9-]+$/);assert.ok(oid(p.sha));
    }
    assert.equal(new Set(m.predecessors.map(p=>p.branch)).size,22);
}
export function gitRunner(cwd){
    return (...args)=>{const r=spawnSync('git',args,{cwd,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});if(r.error||r.status===null)throw new Error('git execution failed: '+args[0]);return {status:r.status,stdout:r.stdout??''};};
}
function checked(git,...args){
    const r=git(...args);if(r.status!==0)throw new Error('git command failed: '+args[0]);return r.stdout.trim();
}
function ancestor(git,a,b){
    const r=git('merge-base','--is-ancestor',a,b);if(r.status===0)return true;if(r.status===1)return false;throw new Error('ancestry unavailable');
}
export function inspectPredecessor(git,p,sha,tree,current){
    const result={pr:p.pr,branch:p.branch,pinnedSha:p.sha,currentSha:current??null,branchDrift:current!=null&&current!==p.sha};
    if(result.branchDrift)return {...result,status:'branch_head_changed'};
    if(git('cat-file','-e',p.sha+'^{commit}').status!==0)return {...result,status:'commit_unavailable'};
    if(ancestor(git,p.sha,sha))return {...result,status:'ancestor'};
    const merge=git('merge-tree','--write-tree',sha,p.sha);
    if(merge.status!==0)return {...result,status:merge.status===1?'merge_conflict':'merge_unavailable'};
    const mergedTree=merge.stdout.trim().split(/\s+/)[0];
    if(!oid(mergedTree))return {...result,status:'merge_unavailable'};
    if(mergedTree===tree)return {...result,status:'content_covered_history_open'};
    const paths=checked(git,'diff','--name-only','-z',tree,mergedTree).split('\0').filter(Boolean);
    return {...result,status:'unintegrated_changes',changedPathCount:paths.length,changedPaths:paths.slice(0,100)};
}
export function assessIntegration({sha,context,lab,predecessors,baselineContained,targetContained}){
    const allCovered=predecessors.length===22&&predecessors.every(x=>['ancestor','content_covered_history_open'].includes(x.status));
    const allAncestors=predecessors.length===22&&predecessors.every(x=>x.status==='ancestor');
    const labPassed=lab.passed===true;
    const candidatePassed=labPassed&&allCovered&&baselineContained&&targetContained;
    const historyComplete=candidatePassed&&allAncestors;
    const mainLabVerified=historyComplete&&context==='main';
    return {schema:1,phase:'DEA-CLOSURE-04',sourceSha:sha,context,
        status:mainLabVerified?'MAIN_LAB_VERIFIED_OPERATIONAL_OPEN':historyComplete?'INTEGRATION_CANDIDATE_PASSED':candidatePassed?'CONTENT_COVERED_HISTORY_OPEN':'INTEGRATION_BLOCKED',
        labPassed,candidatePassed,historyComplete,mainLabVerified,baselineContained,targetContained,lab,predecessors,
        phaseAccepted:false,productionAuthorized:false,tenantOnboardingAuthorized:false,paymentIntegrationAuthorized:false,
        openGates:['Independent security and accounting review','Actual tenant data migration and write fence','Full native lobby and renderer integration for every game','Physical mobile/PWA tests','Actual credential delivery and recovery','Production infrastructure recovery and load','Explicit release authorization']};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
    assert.equal(process.env.CI,'true');const [manifestPath,isolationPath,financialPath,output]=process.argv.slice(2);
    assert.ok(manifestPath&&isolationPath&&financialPath&&output);
    const read=p=>{try{return JSON.parse(readFileSync(p,'utf8'));}catch{return null;}};
    const m=read(manifestPath);validateManifest(m);
    const sha=process.env.GITHUB_SHA;assert.ok(oid(sha));
    const git=gitRunner(process.cwd());assert.equal(checked(git,'rev-parse','HEAD'),sha);
    const tree=checked(git,'rev-parse',sha+'^{tree}');
    const target=process.env.DEA_TARGET_SHA||m.baselineMain;assert.ok(oid(target));
    const context=process.env.GITHUB_REF==='refs/heads/main'?'main':process.env.DEA_BASE_REF==='main'?'main_pull_request':'branch';
    const baselineContained=ancestor(git,m.baselineMain,sha),targetContained=ancestor(git,target,sha);
    const refs=checked(git,'ls-remote','--heads','origin',...m.predecessors.map(p=>'refs/heads/'+p.branch));
    const current=new Map(refs.split('\n').filter(Boolean).map(line=>{const [s,ref]=line.split('\t');return [ref?.replace(/^refs\/heads\//,''),s];}));
    const predecessors=m.predecessors.map(p=>inspectPredecessor(git,p,sha,tree,current.get(p.branch)));
    const report=assessIntegration({sha,context,lab:assessLaboratory(sha,read(isolationPath),read(financialPath)),predecessors,baselineContained,targetContained});
    mkdirSync(dirname(output),{recursive:true});writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
    // The job is deliberately blocking until the exact pinned predecessors are in Git history.
    if(!report.historyComplete)process.exitCode=1;
}
