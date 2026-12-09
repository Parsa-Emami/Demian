"""DEA-69 read-only release audit. Inventory success is not release acceptance."""
import argparse
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import urlparse
from cumulative_quality import REQUIRED as CUMULATIVE
from release_certification import verify_artifacts

ROOT=Path(__file__).resolve().parents[3]
DOC=ROOT/'demian/docs/enterprise-architecture'
REGISTER=DOC/'release-audit/register.json'
SHA=re.compile(r'[a-f0-9]{40}')
REPO='Parsa-Emami/Demian'
PHASES=[f'DEA-{i:02}' for i in range(1,71)]
PREDECESSORS=set(PHASES[:68])
RECONCILE=set(PHASES[40:68])
ACCEPTED={'VERIFIED','MERGED'}
VALID={'PLANNED','IMPLEMENTED_PENDING_CI_REVIEW','IMPLEMENTED','TESTED','REVIEWED','VERIFIED','MERGED','BLOCKED','REOPENED'}
HUMAN={'H-01','H-02','H-03','H-04','H-05','H-06','H-07'}
# Independent audit workflow is deliberately excluded from its own prerequisites.
REQUIRED=set(CUMULATIVE)|{'.github/workflows/dea61-cumulative-quality.yml','.github/workflows/dea69-release-audit.yml'}

def require(ok,message):
    if not ok: raise ValueError(message)

def read(path): return json.loads(path.read_text(encoding='utf-8'))

def valid_sha(v): return isinstance(v,str) and SHA.fullmatch(v) is not None

def exact_keys(obj,keys):
    require(isinstance(obj,dict) and set(obj)==set(keys),'Unexpected or missing fields')

def timestamp(v):
    require(isinstance(v,str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z',v),'Invalid UTC timestamp')
    return datetime.strptime(v,'%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)

def github_url(value,kind):
    if not isinstance(value,str): return False
    u=urlparse(value)
    prefix='/'+REPO+'/'
    return u.scheme=='https' and u.netloc=='github.com' and not u.query and not u.params and (
        bool(re.fullmatch(re.escape(prefix)+r'actions/runs/[1-9]\d*(?:/job/[1-9]\d*)?',u.path)) if kind=='run'
        else bool(re.fullmatch(re.escape(prefix)+r'pull/[1-9]\d*',u.path)) and bool(re.fullmatch(r'pullrequestreview-[1-9]\d*',u.fragment))
    )

def validate_register(reg,roadmap):
    exact_keys(reg,{'schema','phase','repository','observed_base','reviewed_on','integration_pr','reconciliation','human_gates','production_authorized'})
    require(type(reg['schema']) is int and reg['schema']==1 and reg['phase']=='DEA-69' and reg['repository']==REPO and reg['production_authorized'] is False,'Invalid or approved audit register')
    require(valid_sha(reg['observed_base']),'Invalid observed base')
    timestamp(reg['reviewed_on']+'T00:00:00Z')
    phases=roadmap['phases']
    require(roadmap['schemaVersion']==1 and [p['id'] for p in phases]==PHASES,'Invalid official roadmap')
    seen=set()
    for p in phases:
        require(p['status'] in VALID and p['evidence']=='evidence/'+p['id']+'.json','Invalid phase status or evidence path')
        deps=p['dependencies']
        require(isinstance(deps,list) and len(deps)==len(set(deps)) and set(deps)<=seen,'Invalid phase graph')
        seen.add(p['id'])
    require(phases[68]['title']=='Evidence-based release audit' and phases[68]['dependencies']==['DEA-61','DEA-67','DEA-68'] and phases[68]['status']=='IMPLEMENTED_PENDING_CI_REVIEW','Official DEA-69 contract changed')
    require(phases[69]['title']=='Enterprise V1 publication' and phases[69]['status'] in {'PLANNED','IMPLEMENTED_PENDING_CI_REVIEW'},'Unapproved publication')
    p=reg['integration_pr']
    exact_keys(p,{'pr','sha','observed_merged'})
    require(p['pr']==231 and valid_sha(p['sha']) and p['observed_merged'] is False,'Invalid integration anchor')
    rows=reg['reconciliation']
    require(len(rows)==len(RECONCILE) and {r['phase'] for r in rows}==RECONCILE,'Missing or duplicate reconciliation phase')
    for row in rows:
        exact_keys(row,{'phase','pr','sha','scope','note','observed_merged'})
        require(type(row['pr']) is int and row['pr']>0 and valid_sha(row['sha']) and row['scope'] in {'candidate','partial','scope-gap'} and isinstance(row['note'],str) and row['note'].strip() and row['observed_merged'] is False,'Invalid reconciliation claim')
    human=reg['human_gates']
    require(len(human)==len(HUMAN) and {r['id'] for r in human}==HUMAN,'Missing or duplicate human gate')
    for row in human:
        exact_keys(row,{'id','title','owner','receipt','state'})
        require(row['state']=='unverified' and all(isinstance(row[k],str) and row[k].strip() for k in ('title','owner','receipt')),'Unsupported human approval')
    return phases

def inspect_phases(phases,reader,is_ancestor):
    """Receipt format and ancestry checks do not authenticate reviewer identity."""
    out=[]
    accepted=set()
    for p in phases:
        key=p['id']
        e=reader('evidence/'+key+'.json')
        v=reader('reviews/'+key+'.json')
        problems=[]
        if p['status']=='PLANNED': problems.append('formal-phase-planned')
        if e is None or v is None:
            problems.append('missing-evidence-or-review')
        else:
            if not isinstance(e,dict) or not isinstance(v,dict) or e.get('phase')!=key or v.get('phase')!=key or e.get('productionAuthorized') is not False or v.get('productionAuthorized') is not False or not valid_sha(e.get('baseline')): problems.append('invalid-evidence-identity')
            elif not is_ancestor(e['baseline']): problems.append('baseline-not-ancestor')
        if p['status'] not in ACCEPTED: problems.append('formal-acceptance-absent')
        else:
            receipt=e.get('acceptanceReceipt') if isinstance(e,dict) else None
            if not isinstance(receipt,dict): problems.append('receipt-absent')
            else:
                sha=receipt.get('candidateSha')
                if not valid_sha(sha) or not is_ancestor(sha): problems.append('receipt-source-not-ancestor')
                if receipt.get('ciConclusion')!='success': problems.append('receipt-ci-not-success')
                urls=receipt.get('workflowUrls')
                if not isinstance(urls,list) or not urls or len(set(str(x) for x in urls))!=len(urls) or not all(github_url(x,'run') for x in urls): problems.append('receipt-workflow-url-invalid')
                if not github_url(receipt.get('independentReviewUrl'),'review'): problems.append('receipt-review-url-invalid')
                if p['status']=='MERGED' and (not valid_sha(receipt.get('mergeSha')) or not is_ancestor(receipt['mergeSha'])): problems.append('receipt-merge-not-ancestor')
            if not set(p['dependencies'])<=accepted: problems.append('unaccepted-dependency')
        if not problems: accepted.add(key)
        out.append({'phase':key,'title':p['title'],'roadmap_status':p['status'],'has_evidence':e is not None,'has_review':v is not None,'receipt_shape_and_ancestry_passed':not problems,'blockers':problems})
    return out

def workflow_history(runs,source,now,expected=REQUIRED):
    require(valid_sha(source) and isinstance(runs,list),'Invalid workflow input')
    require(isinstance(now,datetime) and now.tzinfo==timezone.utc,'UTC audit time required')
    result={}
    selected={p:[] for p in expected}
    seen=set()
    for row in runs:
        require(isinstance(row,dict),'Invalid workflow record')
        path=row.get('path','')
        require(isinstance(path,str),'Invalid workflow path')
        path=path.split('@',1)[0]
        if path not in expected or row.get('head_sha')!=source or row.get('head_branch')!='main' or row.get('event') not in {'push','workflow_dispatch'}: continue
        require(all(type(row.get(k)) is int and row[k]>0 for k in ('id','run_number','run_attempt')),'Invalid workflow identity')
        key=(path,row['id'],row['run_attempt'])
        require(key not in seen,'Duplicate workflow attempt')
        seen.add(key);selected[path].append(row)
    for path,rows in sorted(selected.items()):
        if not rows:
            result[path]={'status':'missing'};continue
        row=max(rows,key=lambda x:(x['run_number'],x['run_attempt'],x['id']))
        updated=timestamp(row['updated_at'])
        state=(row.get('conclusion') or 'unknown') if row.get('status')=='completed' else 'pending'
        if not timedelta(0)<=now-updated<=timedelta(days=30): state='stale-or-future'
        result[path]={'status':state,'run_id':row['id'],'run_attempt':row['run_attempt']}
    return result

def evaluate(reg,roadmap,debt,reader,is_ancestor,source,main_source=None,runs=None,now=None):
    require(valid_sha(source),'Invalid candidate source')
    phases=validate_register(reg,roadmap)
    historical=inspect_phases(phases,reader,is_ancestor)
    history=[dict(row,contained_in_candidate=is_ancestor(row['sha'])) for row in reg['reconciliation']]
    require(isinstance(debt.get('items'),list),'Invalid debt register')
    require(len({x['id'] for x in debt['items']})==len(debt['items']),'Duplicate debt ID')
    open_debt=[x['id'] for x in debt['items'] if x.get('status')!='closed' and (x.get('releaseBlocker') is True or x.get('severity') in {'high','critical'})]
    source_is_main=main_source==source if valid_sha(main_source) else False
    result={'schema':'demian.dea69.release-audit.v1','source_commit':source,'formal_phase_count':len(phases),'formal_status_counts':{s:sum(p['status']==s for p in phases) for s in sorted(VALID)},'receipt_shape_and_ancestry_passed_count':sum(x['receipt_shape_and_ancestry_passed'] for x in historical),'phases':historical,'reconciliation':history,'integration_anchor_contained':is_ancestor(reg['integration_pr']['sha']),'scope_gap_count':sum(r['scope']=='scope-gap' for r in history),'open_high_critical_or_release_debt':sorted(open_debt),'unverified_human_gates':sorted(HUMAN),'source_is_current_main':source_is_main,'workflow_history_screened':False,'reviewer_identity_authenticated':False,'artifact_provenance_verified':False,'production_authorized':False,'release_blocked':True,'decision':'NO-GO'}
    if runs is not None:
        require(source_is_main and now is not None,'Audit history requires exact current main source')
        result['workflow_results']=workflow_history(runs,source,now)
        result['workflow_history_screened']=True
        result['workflow_claims_complete']=all(r['status']=='success' for r in result['workflow_results'].values())
    return result

def git(*args):
    return subprocess.check_output(['git','-C',str(ROOT),*args],text=True).strip()

def ancestor(sha):
    require(valid_sha(sha),'Invalid ancestry SHA')
    r=subprocess.run(['git','-C',str(ROOT),'merge-base','--is-ancestor',sha,'HEAD'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    # Missing history and non-ancestor both remain unresolved, never accepted.
    return r.returncode==0

def record(name):
    rel=Path(name)
    require(not rel.is_absolute() and '..' not in rel.parts,'Unsafe evidence path')
    p=DOC/rel
    if not p.exists(): return None
    require(p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(DOC),'Unsafe evidence file')
    git('ls-files','--error-unmatch','--',str(p.relative_to(ROOT)))
    return read(p)

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--output',type=Path,required=True)
    p.add_argument('--runs',type=Path)
    p.add_argument('--main-source')
    p.add_argument('--as-of',type=timestamp)
    p.add_argument('--artifact-dir',type=Path)
    p.add_argument('--artifact-manifest',type=Path)
    a=p.parse_args()
    require(bool(a.runs)==bool(a.main_source)==bool(a.as_of),'History requires main SHA and UTC time')
    require(bool(a.artifact_dir)==bool(a.artifact_manifest),'Supply both artifact inputs')
    source=git('rev-parse','HEAD')
    require(not git('status','--porcelain','--untracked-files=all'),'Dirty source tree')
    reg=read(REGISTER)
    result=evaluate(reg,read(DOC/'roadmap.json'),read(DOC/'technical-debt.json'),record,ancestor,source,a.main_source,read(a.runs)['workflow_runs'] if a.runs else None,a.as_of)
    result['register_sha256']=hashlib.sha256(REGISTER.read_bytes()).hexdigest()
    result['roadmap_sha256']=hashlib.sha256((DOC/'roadmap.json').read_bytes()).hexdigest()
    result['missing_workflow_files']=sorted(x for x in REQUIRED if not (ROOT/x).is_file())
    if a.artifact_manifest:
        result['verified_artifact_bytes']=verify_artifacts(a.artifact_dir,read(a.artifact_manifest),source)
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(result,indent=2,sort_keys=True)+'\n')
    print(json.dumps({k:v for k,v in result.items() if k not in ('phases','reconciliation','workflow_results')},sort_keys=True))
    # Contract mode validates inventory only. Main audit is blocked until external
    # authenticity and independent review are actually implemented and verified.
    if result['missing_workflow_files'] or a.runs: raise SystemExit(1)

if __name__=='__main__': main()
