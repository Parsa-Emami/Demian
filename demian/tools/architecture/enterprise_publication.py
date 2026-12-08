"""DEA-70: build and verify an internal, exact-source candidate; never publish."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
from enterprise_release_audit import (DOC, ROOT, REGISTER, evaluate, read, record,
    ancestor, git, workflow_history, REQUIRED, timestamp)
from release_trust import scan_archive, verify as verify_backend, sbom
from release_certification import verify_artifacts

PLAN=DOC/'publication/release-plan.json'
VERSION='1.0.0-rc.1'
EXTRA_WORKFLOWS={
    '.github/workflows/phase11-controlled-go-no-go.yml',
    '.github/workflows/deploy-demian-pages.yml',
    '.github/workflows/dea69-main-release-audit.yml',
    '.github/workflows/dea70-publication-candidate.yml',
}
HUMAN={f'H-{i:02}' for i in range(1,8)}
PAYLOAD={
    'demian-cpanel.tar.gz','demian-cpanel.sha256','demian-cpanel.manifest.json',
    'dea57-release.json','dea57-sbom.cdx.json','dea70-application-sbom.cdx.json',
    'dea70-audit.json','DEA70-RELEASE-NOTES.md','DEA70-ROLLOUT-ROLLBACK.md',
}
FLAGS={'publication_authorized','production_authorized','financial_activation_authorized'}
MANIFEST='dea70-candidate.json'

def require(ok,msg):
    if not ok: raise ValueError(msg)

def dump(path,obj):
    path.write_text(json.dumps(obj,sort_keys=True,indent=2)+'\n',encoding='utf-8')

def validate_plan(plan,roadmap,product):
    require(set(plan)=={'schema','phase','enterprise_version','product_version','status','channel','repository','base_candidate','required_human_gates','required_workflows'}|FLAGS,'Invalid publication contract')
    require(type(plan['schema']) is int and plan['schema']==1 and plan['phase']=='DEA-70' and plan['enterprise_version']==VERSION,'Invalid enterprise candidate version')
    require(plan['product_version']==product and isinstance(product,str) and re.fullmatch(r'\d+\.\d+\.\d+',product),'Product version mismatch')
    require(plan['status']=='candidate' and plan['channel']=='internal-ci-artifact-only' and plan['repository']=='Parsa-Emami/Demian','Unsafe publication channel')
    require(isinstance(plan['base_candidate'],str) and re.fullmatch(r'[a-f0-9]{40}',plan['base_candidate']),'Invalid base candidate')
    require(all(plan[k] is False for k in FLAGS),'Unverified publication authorization')
    require(len(plan['required_human_gates'])==len(HUMAN) and set(plan['required_human_gates'])==HUMAN,'Human approval missing')
    require(len(plan['required_workflows'])==len(EXTRA_WORKFLOWS) and set(plan['required_workflows'])==EXTRA_WORKFLOWS,'Required workflow missing')
    phase=roadmap['phases'][-1]
    require(phase['id']=='DEA-70' and phase['title']=='Enterprise V1 publication' and phase['dependencies']==['DEA-69'] and phase['status']=='IMPLEMENTED_PENDING_CI_REVIEW','Official roadmap mismatch')

def file_record(directory,name):
    f=directory/name
    require(f.is_file() and not f.is_symlink() and f.stat().st_size>0,'Missing or unsafe payload: '+name)
    with f.open('rb') as stream: digest=hashlib.file_digest(stream,'sha256').hexdigest()
    return {'name':name,'sha256':digest,'bytes':f.stat().st_size}

def decision(audit,source,main_source=None,runs=None,now=None):
    require(audit.get('source_commit')==source and re.fullmatch(r'[a-f0-9]{40}',source),'Wrong audit source')
    require(audit.get('production_authorized') is False and audit.get('release_blocked') is True and audit.get('decision')=='NO-GO','Untrusted audit authorization')
    blockers=['independent-acceptance-not-authenticated','signed-publication-not-verified']
    if audit.get('receipt_shape_and_ancestry_passed_count')!=69: blockers.append('historical-acceptance-incomplete')
    if audit.get('scope_gap_count')!=0: blockers.append('official-scope-gaps')
    if audit.get('open_high_critical_or_release_debt'): blockers.append('open-release-debt')
    if audit.get('unverified_human_gates'): blockers.append('human-gates-pending')
    result={'decision':'NO-GO','blockers':blockers,'source_commit':source,'main_source_matches_claim':False,'workflow_history_authenticated':False,
        'workflow_history_screened':False,'publication_authorized':False,'production_authorized':False,
        'financial_activation_authorized':False,'signature_provenance_verified':False}
    if runs is None:
        blockers.append('exact-main-history-not-screened')
    else:
        require(main_source==source and now is not None,'History must match exact main')
        checks=workflow_history(runs,source,now,set(REQUIRED)|EXTRA_WORKFLOWS)
        result.update(main_source_matches_claim=True,workflow_history_screened=True,workflow_results=checks)
        if any(v['status']!='success' for v in checks.values()): blockers.append('required-workflows-not-passed')
    return result

def manifest(directory,source,plan,audit):
    require(directory.is_dir() and not directory.is_symlink(),'Unsafe candidate directory')
    return {'schema':'demian.dea70.candidate.v1','source_commit':source,'enterprise_version':plan['enterprise_version'],
        'product_version':plan['product_version'],'channel':'internal-ci-artifact-only',
        'artifacts':[file_record(directory,n) for n in sorted(PAYLOAD)],
        'decision':decision(audit,source),'signature_status':'unsigned',
        'publication_authorized':False,'production_authorized':False,'financial_activation_authorized':False}

def verify(directory,source,plan):
    require({p.name for p in directory.iterdir()}==PAYLOAD|{MANIFEST},'Unexpected candidate files')
    audit=read(directory/'dea70-audit.json')
    expected_audit=evaluate(read(REGISTER),read(DOC/'roadmap.json'),read(DOC/'technical-debt.json'),record,ancestor,source)
    require(audit==expected_audit,'Candidate audit differs from exact source')
    expected=manifest(directory,source,plan,audit)
    actual=read(directory/MANIFEST)
    require(actual==expected,'Candidate manifest mismatch')
    verify_artifacts(directory,{'schema':1,'source_commit':source,'artifacts':actual['artifacts']},source)
    verify_backend(directory,source)
    scan_archive(directory/'demian-cpanel.tar.gz')
    require(read(directory/'dea57-sbom.cdx.json')==sbom(ROOT/'demian',source,True),'Backend SBOM differs from exact source locks')
    for name in ('DEA70-RELEASE-NOTES.md','DEA70-ROLLOUT-ROLLBACK.md'):
        require((directory/name).read_bytes()==(DOC/'publication'/name).read_bytes(),'Candidate documentation differs from exact source')
    full=read(directory/'dea70-application-sbom.cdx.json')
    require(full==sbom(ROOT/'demian',source),'Application SBOM differs from exact source locks')
    return actual

def build(directory,source,plan,roadmap):
    require(directory.is_dir() and not directory.is_symlink(),'Unsafe package directory')
    require(set(p.name for p in directory.iterdir())=={'demian-cpanel.tar.gz','demian-cpanel.sha256','demian-cpanel.manifest.json','dea57-release.json','dea57-sbom.cdx.json'},'Start from canonical backend package only')
    verify_backend(directory,source)
    scan_archive(directory/'demian-cpanel.tar.gz')
    audit=evaluate(read(REGISTER),roadmap,read(DOC/'technical-debt.json'),record,ancestor,source)
    dump(directory/'dea70-audit.json',audit)
    dump(directory/'dea70-application-sbom.cdx.json',sbom(ROOT/'demian',source))
    for name in ('DEA70-RELEASE-NOTES.md','DEA70-ROLLOUT-ROLLBACK.md'):
        (directory/name).write_bytes((DOC/'publication'/name).read_bytes())
    dump(directory/MANIFEST,manifest(directory,source,plan,audit))
    return verify(directory,source,plan)

def main():
    p=argparse.ArgumentParser()
    p.add_argument('command',choices=['build','verify','decision'])
    p.add_argument('--directory',type=Path)
    p.add_argument('--output',type=Path)
    p.add_argument('--runs',type=Path)
    p.add_argument('--main-source')
    p.add_argument('--as-of',type=timestamp)
    a=p.parse_args()
    source=git('rev-parse','HEAD')
    require(not git('status','--porcelain','--untracked-files=all'),'Dirty source tree')
    plan=read(PLAN); roadmap=read(DOC/'roadmap.json')
    validate_plan(plan,roadmap,read(ROOT/'demian/package.json')['version'])
    require(ancestor(plan['base_candidate']),'Candidate base is absent from history')
    require(all((ROOT/path).is_file() for path in set(REQUIRED)|EXTRA_WORKFLOWS),'Missing required workflow file')
    if a.command=='decision':
        require(a.output is not None and a.runs is not None and a.as_of is not None and a.main_source==source,'Exact-main history and output required')
        audit=evaluate(read(REGISTER),roadmap,read(DOC/'technical-debt.json'),record,ancestor,source)
        result=decision(audit,source,a.main_source,read(a.runs)['workflow_runs'],a.as_of)
        dump(a.output,result)
        print(json.dumps({k:v for k,v in result.items() if k!='workflow_results'},sort_keys=True))
        raise SystemExit(1) # No authenticated final human acceptance yet.
    require(a.directory is not None and a.runs is None,'Candidate directory required')
    result=build(a.directory,source,plan,roadmap) if a.command=='build' else verify(a.directory,source,plan)
    print(json.dumps({k:v for k,v in result.items() if k!='artifacts'},sort_keys=True))

if __name__=='__main__': main()
