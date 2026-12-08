"""DEA-68: fail-closed stabilization inventory and documentation evidence."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess

ROOT=Path(__file__).resolve().parents[3]
DOC=ROOT/'demian/docs/enterprise-architecture'
REGISTER=DOC/'stabilization/register.json'
ID=re.compile(r'[a-f0-9]{40}')
REQUIRED={
 'STAB-01':('TD-17','critical','security','.github/workflows/dea57-release-acceptance.yml'),
 'STAB-02':('TD-18','critical','operations','.github/workflows/dea62-security.yml'),
 'STAB-03':('TD-19','high','engineering','.github/workflows/dea61-quality.yml'),
 'STAB-04':('TD-20','high','engineering','.github/workflows/arcade-backend.yml'),
 'STAB-05':('TD-21','critical','engineering','.github/workflows/dea61-cumulative-quality.yml'),
 'STAB-06':('TD-22','high','operations','.github/workflows/dea66-release-certification.yml'),
}
DOCS={'INFRASTRUCTURE-DEPLOYMENT.md','OBSERVABILITY-SRE.md','PERFORMANCE-RESILIENCE.md',
 'QUALITY-ENGINEERING.md','SECURITY-VALIDATION.md','GOVERNANCE-RISK-COMPLIANCE.md',
 'OPERATIONAL-READINESS.md','operations/OPERATIONAL-RUNBOOKS.md','CUSTOMER-PILOT-READINESS.md',
 'RELEASE-CERTIFICATION.md','COMMERCIAL-LAUNCH-READINESS.md','STABILIZATION-AND-OPERATIONS.md'}
DOCS={'demian/docs/enterprise-architecture/'+x for x in DOCS}

def require(ok,message):
    if not ok: raise ValueError(message)

def read(path): return json.loads(path.read_text(encoding='utf-8'))

def validate(register,debt,roadmap,evidence,review):
    require(set(register)=={'schema','phase','official_title','companion_scope','observed_source','status','blockers','docs','production_authorized'},'Unexpected register schema')
    require(type(register['schema']) is int and register['schema']==1 and register['phase']=='DEA-68' and register['official_title']=='Enterprise documentation' and register['companion_scope']=='Launch stabilization and continuous improvement','Invalid phase scope')
    require(register['status']=='candidate' and register['production_authorized'] is False and ID.fullmatch(register['observed_source']),'Unapproved release or source')
    require(len(register['docs'])==len(DOCS) and set(register['docs'])==DOCS,'Missing or duplicate operator documentation')
    phases={x['id']:x for x in roadmap['phases']}
    phase=phases['DEA-68']
    require(phase['title']==register['official_title'] and phase['dependencies']==['DEA-55','DEA-59','DEA-66'] and phase['status']=='IMPLEMENTED_PENDING_CI_REVIEW','Official roadmap mismatch')
    require(evidence['phase']==review['phase']=='DEA-68' and evidence['baseline']==register['observed_source'] and evidence['status']==phase['status'] and evidence['productionAuthorized'] is False and review['productionAuthorized'] is False,'Invalid phase evidence')
    require(not evidence.get('acceptanceReceipt'),'Unverified acceptance receipt')
    debts={x['id']:x for x in debt['items']}
    require(len(debts)==len(debt['items']),'Duplicate debt ID')
    ids=set()
    for row in register['blockers']:
        require(set(row)=={'id','owner','severity','state','debt','problem','source_run','acceptance'},'Unexpected blocker schema')
        key=row['id']
        require(key in REQUIRED and key not in ids,'Missing or duplicate blocker')
        did,severity,owner,workflow=REQUIRED[key]
        require((row['debt'],row['severity'],row['owner'],row['acceptance'])==(did,severity,owner,workflow),'Blocker mapping changed')
        require(row['state'] in {'open','candidate-fixed'} and row['problem'].strip(),'Unsupported blocker closure')
        require(row['source_run'] is None or (type(row['source_run']) is int and row['source_run']>0),'Invalid historical run')
        d=debts.get(did,{})
        require(d.get('status')=='open' and d.get('releaseBlocker') is True and d.get('phase')=='DEA-68' and d.get('severity')==severity,'Debt must remain an unresolved release blocker')
        ids.add(key)
    require(ids==set(REQUIRED),'Required blocker removed')
    return {'schema':'demian.dea68.stabilization.v1','inventory_valid':True,'blocker_count':len(ids),'candidate_fix_count':sum(x['state']=='candidate-fixed' for x in register['blockers']),'documentation_count':len(DOCS),'formal_roadmap_status':phase['status'],'independent_acceptance_verified':False,'production_authorized':False,'release_blocked':True}

def tracked_hash(path):
    rel=Path(path); f=ROOT/rel
    require(not rel.is_absolute() and '..' not in rel.parts and f.is_file() and not f.is_symlink() and f.resolve().is_relative_to(ROOT),'Unsafe or absent evidence path')
    subprocess.run(['git','-C',str(ROOT),'ls-files','--error-unmatch','--',path],check=True,stdout=subprocess.DEVNULL)
    return hashlib.sha256(f.read_bytes()).hexdigest()

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--output',type=Path,required=True)
    a=p.parse_args()
    reg=read(REGISTER)
    report=validate(reg,read(DOC/'technical-debt.json'),read(DOC/'roadmap.json'),read(DOC/'evidence/DEA-68.json'),read(DOC/'reviews/DEA-68.json'))
    source=subprocess.check_output(['git','-C',str(ROOT),'rev-parse','HEAD'],text=True).strip()
    require(ID.fullmatch(source),'Invalid checked-out SHA')
    clean=not subprocess.check_output(['git','-C',str(ROOT),'status','--porcelain','--untracked-files=all'],text=True).strip()
    paths=DOCS|{row['acceptance'] for row in reg['blockers']}
    report.update(source_commit=source,source_tree_clean=clean,tracked_anchors_sha256={x:tracked_hash(x) for x in sorted(paths)},register_sha256=hashlib.sha256(REGISTER.read_bytes()).hexdigest())
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(report,indent=2,sort_keys=True)+'\n',encoding='utf-8')
    if not clean: raise SystemExit('Dirty source tree')

if __name__=='__main__': main()
