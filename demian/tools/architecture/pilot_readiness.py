"""DEA-65 pilot readiness planning and untrusted evidence screening.
No external calls, real tenant mutations, customer PII, or approval authority.
"""
import argparse
from datetime import date
import hashlib
import json
from pathlib import Path
import re
import subprocess
from operational_readiness import validate as validate_operations

ROOT = Path(__file__).resolve().parents[3]
PLAN = ROOT / 'demian/docs/enterprise-architecture/pilot/pilot-plan.json'
OPS = ROOT / 'demian/docs/enterprise-architecture/operations/catalog.json'
GATE_IDS = {f'PIL-{i:02d}' for i in range(1, 12)}
KINDS = {'operator-review', 'legal-review', 'technical-evidence', 'customer-review', 'independent-review'}
REQUIRED = {
    '.github/workflows/arcade-backend.yml',
    '.github/workflows/dea56-supply-chain.yml',
    '.github/workflows/dea57-release-acceptance.yml',
    '.github/workflows/dea58-infrastructure.yml',
    '.github/workflows/dea59-observability.yml',
    '.github/workflows/dea60-performance.yml',
    '.github/workflows/dea61-quality.yml',
    '.github/workflows/dea62-security.yml',
    '.github/workflows/dea63-governance.yml',
    '.github/workflows/dea64-operational-readiness.yml',
}
STOPS = {'tenant-isolation-failure','financial-integrity-failure','security-gate-failure',
         'backup-or-restore-failure','privacy-approval-missing','critical-outage','customer-withdrawal'}
REQUIRED_LINKS = {'PIL-02': {'PIL-01'}, 'PIL-04': {'PIL-03'}, 'PIL-05': {'PIL-03'},
                  'PIL-06': {'PIL-04','PIL-05'}, 'PIL-07': {'PIL-04','PIL-06'},
                  'PIL-08': {'PIL-04','PIL-05'}, 'PIL-09': {'PIL-02','PIL-06','PIL-07','PIL-08'},
                  'PIL-10': {'PIL-09','PIL-11'}, 'PIL-11': {'PIL-04','PIL-05','PIL-07'}}
SHA = re.compile(r'[a-f0-9]{40}')
DIGEST = re.compile(r'[a-f0-9]{64}')


def require(ok, message):
    if not ok:
        raise ValueError(message)


def strict_keys(row, expected):
    require(isinstance(row, dict) and set(row) == set(expected), 'Unexpected or missing fields')


def validate(plan, operations):
    validate_operations(operations)
    strict_keys(plan, {'schema','revision','status','environment','roles','limits','required_predecessor_workflows','gates','stop_conditions','approval'})
    require(type(plan['schema']) is int and plan['schema']==1 and plan['status']=='draft' and plan['environment']=='isolated-staging', 'Unsafe pilot state')
    require(isinstance(plan['revision'], str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}-v\d+',plan['revision']), 'Invalid revision')
    roles=set(plan['roles'])
    require(roles=={'engineering','operations','security','finance','product','privacy'} and len(roles)==len(plan['roles']), 'Invalid roles')
    require(set(plan['required_predecessor_workflows'])==REQUIRED and len(plan['required_predecessor_workflows'])==len(REQUIRED), 'Missing or duplicate predecessor gate')
    require(set(plan['stop_conditions'])==STOPS and len(plan['stop_conditions'])==len(STOPS), 'Missing or duplicate stop condition')
    limits=plan['limits']
    strict_keys(limits, {'maximum_pilot_tenants','target_concurrent_players','financial_mode','real_customer_data','public_activation'})
    require(type(limits['maximum_pilot_tenants']) is int and limits['maximum_pilot_tenants']==1, 'Pilot must remain single synthetic tenant')
    require(type(limits['target_concurrent_players']) is int and 1<=limits['target_concurrent_players']<=operations['capacity']['baseline_concurrent_players'], 'Invalid pilot capacity target')
    require(limits['financial_mode']=='sandbox-only' and limits['real_customer_data'] is False and limits['public_activation'] is False, 'Unsafe activation or data handling')
    approval=plan['approval']
    strict_keys(approval, {'status','independent_review_required','production_authorized'})
    require(approval['status']=='unapproved' and approval['independent_review_required'] is True and approval['production_authorized'] is False, 'Unsupported approval')
    services={row['id'] for row in operations['services']}
    gates={}
    for row in plan['gates']:
        strict_keys(row, {'id','title','owner_role','depends_on','services','evidence_kind','status'})
        key=row['id']
        require(key in GATE_IDS and key not in gates, 'Unknown or duplicate gate')
        require(row['title'].strip() and row['owner_role'] in roles and row['evidence_kind'] in KINDS and row['status']=='unverified', 'Unverified gate incorrectly approved')
        require(row['services'] and set(row['services'])<=services and len(set(row['services']))==len(row['services']), 'Unknown or duplicate service link')
        require(len(set(row['depends_on']))==len(row['depends_on']), 'Duplicate gate dependency')
        gates[key]=row
    require(set(gates)==GATE_IDS, 'Missing required gate')
    for key,deps in REQUIRED_LINKS.items():
        require(deps<=set(gates[key]['depends_on']), 'Mandatory gate dependency removed')
    expected_kinds={'PIL-01':'operator-review','PIL-02':'legal-review','PIL-03':'technical-evidence','PIL-04':'technical-evidence','PIL-05':'technical-evidence','PIL-06':'operator-review','PIL-07':'technical-evidence','PIL-08':'technical-evidence','PIL-09':'customer-review','PIL-10':'independent-review','PIL-11':'technical-evidence'}
    require(all(gates[k]['evidence_kind']==v for k,v in expected_kinds.items()), 'Gate evidence kind changed')
    require(gates['PIL-02']['owner_role']=='privacy' and gates['PIL-02']['evidence_kind']=='legal-review', 'Legal review removed')
    require(gates['PIL-07']['owner_role']=='finance' and gates['PIL-07']['evidence_kind']=='technical-evidence', 'Finance owner or evidence removed')
    require(gates['PIL-09']['evidence_kind']=='customer-review' and gates['PIL-10']['evidence_kind']=='independent-review', 'Independent or customer review removed')
    order=[]
    def visit(key, active):
        require(key in gates and key not in active, 'Unknown dependency or cycle')
        if key in order:
            return
        for dep in sorted(gates[key]['depends_on']):
            visit(dep,active|{key})
        order.append(key)
    for key in sorted(gates):
        visit(key,set())
    return {'schema':'demian.dea65.pilot.v1','plan_valid':True,'gate_count':len(gates),
            'predecessor_count':len(REQUIRED),'review_sequence':order,'all_gates_unverified':True,
            'pilot_authorized':False,'production_authorized':False,'release_blocked':True}


def assess(plan, operations, evidence, source, as_of):
    """Screen claims only. Even complete claims are NOT verified approvals."""
    report=validate(plan,operations)
    require(isinstance(source,str) and SHA.fullmatch(source), 'Invalid source commit')
    strict_keys(evidence, {'schema','source_commit','environment','records','active_stop_conditions'})
    require(type(evidence['schema']) is int and evidence['schema']==1 and evidence['source_commit']==source and evidence['environment']=='isolated-staging', 'Evidence source or environment mismatch')
    stops=evidence['active_stop_conditions']
    require(isinstance(stops,list) and set(stops)<=STOPS and len(set(stops))==len(stops), 'Invalid stop conditions')
    claims={}
    gates={x['id']:x for x in plan['gates']}
    for row in evidence['records']:
        strict_keys(row,{'gate','kind','source_commit','observed_on','sha256','outcome'})
        key=row['gate']
        require(key in gates and key not in claims and row['kind']==gates[key]['evidence_kind'], 'Wrong, unknown or duplicate evidence kind')
        require(row['source_commit']==source and isinstance(row['sha256'],str) and DIGEST.fullmatch(row['sha256']), 'Invalid evidence identity')
        observed=date.fromisoformat(row['observed_on'])
        require(row['observed_on']==observed.isoformat() and 0<=(as_of-observed).days<=30, 'Future or stale evidence claim')
        require(row['outcome'] in {'pass','fail','pending'}, 'Unknown outcome')
        claims[key]=row['outcome']
    missing=sorted(GATE_IDS-claims.keys())
    failing=sorted(key for key,value in claims.items() if value!='pass')
    report.update({'source_commit':source,'as_of':as_of.isoformat(),'claimed_pass_count':sum(v=='pass' for v in claims.values()),'missing_claims':missing,'nonpassing_claims':failing,'active_stop_conditions':sorted(stops),'claim_screen_complete':not (missing or failing or stops),'evidence_authenticity_verified':False,'independent_review_verified':False})
    return report


def triage(plan, operations, condition):
    validate(plan,operations)
    require(condition in STOPS,'Unknown stop condition')
    owners={'tenant-isolation-failure':'security','financial-integrity-failure':'finance','security-gate-failure':'security','backup-or-restore-failure':'operations','privacy-approval-missing':'privacy','critical-outage':'operations','customer-withdrawal':'product'}
    return {'condition':condition,'decision':'stop-pilot-candidate','owner_role':owners[condition],'automatic_actions':[],'requires_human_review':True,'pilot_authorized':False,'production_authorized':False}


def main():
    p=argparse.ArgumentParser()
    p.add_argument('--output',required=True,type=Path)
    p.add_argument('--evidence',type=Path)
    p.add_argument('--as-of',type=date.fromisoformat)
    p.add_argument('--stop-condition')
    a=p.parse_args()
    require(not(a.evidence and a.stop_condition),'Choose assessment or triage')
    require(bool(a.evidence)==bool(a.as_of),'Evidence assessment requires explicit date')
    plan=json.loads(PLAN.read_text()); ops=json.loads(OPS.read_text())
    source=subprocess.check_output(['git','-C',str(ROOT),'rev-parse','HEAD'],text=True).strip()
    if a.evidence:
        result=assess(plan,ops,json.loads(a.evidence.read_text()),source,a.as_of)
    elif a.stop_condition:
        result=triage(plan,ops,a.stop_condition)
    else:
        result=validate(plan,ops)
    result['source_commit']=source
    result['source_tree_clean']=not subprocess.check_output(['git','-C',str(ROOT),'status','--porcelain','--untracked-files=all'],text=True).strip()
    result['plan_sha256']=hashlib.sha256(PLAN.read_bytes()).hexdigest()
    result['operations_catalog_sha256']=hashlib.sha256(OPS.read_bytes()).hexdigest()
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(result,indent=2,sort_keys=True)+'\n')
    if a.evidence and not result['claim_screen_complete']:
        raise SystemExit(1)

if __name__=='__main__':
    main()
