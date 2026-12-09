"""DEA-66: exact-source release evidence screening, not deployment authorization."""
import argparse
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import re
import subprocess
from pilot_readiness import validate as validate_pilot, REQUIRED as PILOT_WORKFLOWS

ROOT = Path(__file__).resolve().parents[3]
DOC = ROOT / 'demian/docs/enterprise-architecture'
PLAN = DOC / 'release-certification/plan.json'
SHA = re.compile(r'[0-9a-f]{40}')
DIGEST = re.compile(r'[0-9a-f]{64}')
WORKFLOWS = PILOT_WORKFLOWS | {'.github/workflows/dea65-pilot-readiness.yml', '.github/workflows/pr06-cpanel-release-acceptance.yml'}
CHECKS = dict(zip((f'RC-{i:02d}' for i in range(1,15)), ('engineering','security','security','security','finance','product','operations','operations','engineering','operations','operations','product','privacy','independent-reviewer')))
MAX_ARTIFACT_BYTES = 2 * 1024**3


def require(ok, message):
    if not ok:
        raise ValueError(message)


def keys(row, expected):
    require(isinstance(row,dict) and set(row)==set(expected),'Unexpected or missing fields')


def utc(value):
    require(isinstance(value,str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z',value),'Invalid UTC timestamp')
    return datetime.strptime(value,'%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)


def validate(plan, pilot, ops):
    validate_pilot(pilot,ops)
    keys(plan,{'schema','status','workflow_paths','evidence_max_age_days','checks','production_authorized'})
    require(type(plan['schema']) is int and plan['schema']==1 and plan['status']=='draft' and plan['production_authorized'] is False,'Unsupported approval')
    require(type(plan['evidence_max_age_days']) is int and plan['evidence_max_age_days']==30,'Evidence age policy changed')
    require(set(plan['workflow_paths'])==WORKFLOWS and len(plan['workflow_paths'])==len(WORKFLOWS),'Required workflow inventory changed')
    seen=set()
    for row in plan['checks']:
        keys(row,{'id','title','owner_role','status'})
        k=row['id']
        require(k in CHECKS and k not in seen and row['owner_role']==CHECKS[k] and row['status']=='unverified' and isinstance(row['title'],str) and row['title'].strip(),'Invalid acceptance check')
        seen.add(k)
    require(seen==CHECKS.keys(),'Required acceptance check missing')
    return {'schema':'demian.dea66.release.v1','plan_valid':True,'required_workflow_count':len(WORKFLOWS),'required_review_count':len(CHECKS),'production_authorized':False,'release_blocked':True,'independent_review_verified':False}


def evaluate_runs(runs, source, as_of):
    require(isinstance(source,str) and SHA.fullmatch(source),'Invalid source SHA')
    require(isinstance(runs,list),'Workflow runs must be a list')
    by_path={p:[] for p in WORKFLOWS}
    seen=set()
    for row in runs:
        require(isinstance(row,dict),'Invalid workflow run')
        path=row.get('path','').split('@',1)[0]
        if path not in by_path or row.get('head_sha')!=source or row.get('head_branch')!='main' or row.get('event') not in ('push','workflow_dispatch'):
            continue
        # Reruns and superseding runs must not be masked by historical success.
        for field in ('id','run_number','run_attempt'):
            require(type(row.get(field)) is int and row[field]>0,'Invalid run identity')
        identity=(path,row['id'],row['run_attempt'])
        require(identity not in seen,'Duplicate workflow attempt')
        seen.add(identity)
        by_path[path].append(row)
    result={}
    for path,rows in sorted(by_path.items()):
        if not rows:
            result[path]={'status':'missing'};continue
        latest=max(rows,key=lambda r:(r['run_number'],r['run_attempt'],r['id']))
        updated=utc(latest['updated_at'])
        status='pending' if latest.get('status')!='completed' else latest.get('conclusion') or 'unknown'
        if not (timedelta(0)<=as_of-updated<=timedelta(days=30)):
            status='stale-or-future'
        result[path]={'status':status,'run_id':latest['id'],'attempt':latest['run_attempt']}
    return result


def verify_artifacts(directory, manifest, source):
    """Verify supplied bytes, not provenance or signatures. No archive extraction."""
    keys(manifest,{'schema','source_commit','artifacts'})
    require(type(manifest['schema']) is int and manifest['schema']==1 and manifest['source_commit']==source,'Artifact source mismatch')
    require(isinstance(source,str) and SHA.fullmatch(source),'Invalid source SHA')
    require(isinstance(manifest['artifacts'],list) and 1<=len(manifest['artifacts'])<=32,'Invalid artifact inventory')
    root=directory.resolve(strict=True)
    require(root.is_dir() and not directory.is_symlink(),'Unsafe artifact directory')
    seen=set(); result=[]; total=0
    for row in manifest['artifacts']:
        keys(row,{'name','sha256','bytes'})
        name=row['name']
        require(isinstance(name,str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,159}',name) and name not in seen,'Unsafe or duplicate artifact name')
        require(isinstance(row['sha256'],str) and DIGEST.fullmatch(row['sha256']),'Invalid digest')
        require(type(row['bytes']) is int and 0<row['bytes']<=MAX_ARTIFACT_BYTES,'Invalid artifact size')
        total+=row['bytes'];require(total<=MAX_ARTIFACT_BYTES,'Artifact budget exceeded')
        file=root/name
        require(not file.is_symlink() and file.is_file() and file.stat().st_size==row['bytes'],'Artifact missing, unsafe or size mismatch')
        h=hashlib.sha256(); count=0
        with file.open('rb') as f:
            while chunk:=f.read(1024*1024):
                count+=len(chunk);require(count<=row['bytes'],'Artifact grew during read');h.update(chunk)
        require(count==row['bytes'] and h.hexdigest()==row['sha256'],'Artifact digest mismatch')
        seen.add(name);result.append({'name':name,'sha256':h.hexdigest(),'bytes':count})
    return sorted(result,key=lambda r:r['name'])


def main():
    p=argparse.ArgumentParser()
    p.add_argument('--output',required=True,type=Path)
    p.add_argument('--runs',type=Path)
    p.add_argument('--as-of',type=utc)
    p.add_argument('--artifact-manifest',type=Path)
    p.add_argument('--artifact-dir',type=Path)
    a=p.parse_args()
    require(bool(a.runs)==bool(a.as_of),'Runs require explicit UTC time')
    require(bool(a.artifact_manifest)==bool(a.artifact_dir),'Supply both artifact inputs')
    source=subprocess.check_output(['git','-C',str(ROOT),'rev-parse','HEAD'],text=True).strip()
    require(SHA.fullmatch(source),'Invalid checkout SHA')
    clean=not subprocess.check_output(['git','-C',str(ROOT),'status','--porcelain','--untracked-files=all'],text=True).strip()
    plan=json.loads(PLAN.read_text())
    report=validate(plan,json.loads((DOC/'pilot/pilot-plan.json').read_text()),json.loads((DOC/'operations/catalog.json').read_text()))
    report.update(source_commit=source,source_tree_clean=clean,plan_sha256=hashlib.sha256(PLAN.read_bytes()).hexdigest(),missing_workflow_files=sorted(x for x in WORKFLOWS if not (ROOT/x).is_file()),workflow_history_authenticated=False,artifact_provenance_verified=False)
    if a.runs:
        require(clean,'Dirty source tree')
        report['workflow_results']=evaluate_runs(json.loads(a.runs.read_text())['workflow_runs'],source,a.as_of)
        report['workflow_claims_complete']=not report['missing_workflow_files'] and all(x['status']=='success' for x in report['workflow_results'].values())
    if a.artifact_manifest:
        report['verified_artifact_bytes']=verify_artifacts(a.artifact_dir,json.loads(a.artifact_manifest.read_text()),source)
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(report,indent=2,sort_keys=True)+'\n')
    if a.runs and not report['workflow_claims_complete']:
        raise SystemExit(1)

if __name__=='__main__':
    main()
