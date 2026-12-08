"""DEA-64: deterministic operational inventory and read-only incident triage.
No network calls, production actions, approval or credentials.
"""
import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
CATALOG = ROOT / 'demian/docs/enterprise-architecture/operations/catalog.json'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def index(items, prefix):
    require(isinstance(items, list) and items, f'Empty {prefix} inventory')
    result = {}
    for row in items:
        key = row['id']
        require(isinstance(key, str) and re.fullmatch(prefix + r'-\d{2}', key) and key not in result, f'Invalid or duplicate {prefix} ID')
        result[key] = row
    return result


def validate(data):
    require(data['schema'] == 1 and data['status'] == 'draft', 'Unsupported or unapproved catalog')
    roles = set(data['roles'])
    require(len(roles) == len(data['roles']) and roles, 'Duplicate or missing role')
    services = index(data['services'], 'SVC')
    runbooks = index(data['runbooks'], 'RB')
    assets = index(data['assets'], 'ASSET')
    problems = index(data['problems'], 'PRB')
    def owner(row):
        require(row['owner_role'] in roles, 'Unknown owner role')
    def dfs(key, stack, seen):
        require(key not in stack, 'Service dependency cycle')
        if key in seen:
            return
        for child in services[key]['dependencies']:
            require(child in services, 'Unknown service dependency')
            dfs(child, stack | {key}, seen)
        seen.add(key)
    seen = set()
    for key, row in services.items():
        owner(row)
        require(row['state'] == 'unverified' and type(row['critical']) is bool, 'Unsupported service acceptance')
        require(row['runbook'] in runbooks, 'Missing runbook')
        require(len(set(row['dependencies'])) == len(row['dependencies']), 'Duplicate dependency')
        slo = row['slo']
        if slo is not None:
            require(slo['status'] == 'proposed' and type(slo['availability_percent']) in (float, int) and 0 < slo['availability_percent'] <= 100 and slo['window_days'] == 30, 'Invalid or unapproved SLO')
        dfs(key, set(), seen)
    for row in runbooks.values():
        require(row['status'] == 'draft' and row['path'] == 'OPERATIONAL-RUNBOOKS.md', 'Unsafe or unapproved runbook')
    for row in assets.values():
        owner(row)
        path = Path(row['configuration'])
        require(row['service'] in services and row['status'] == 'unverified' and row['environment'] in ('candidate','lab'), 'Invalid asset')
        require(not path.is_absolute() and '..' not in path.parts and path.parts and path.parts[0] == 'demian', 'Unsafe configuration path')
    for row in problems.values():
        owner(row)
        require(row['service'] in services and row['state'] == 'open' and row['summary'].strip(), 'Unverified problem closure')
    cap = data['capacity']
    require(cap['status'] == 'proposed' and cap['measured_concurrent_players'] is None, 'Unsupported capacity claim')
    require(type(cap['baseline_concurrent_players']) is int and type(cap['target_concurrent_players']) is int and 0 < cap['baseline_concurrent_players'] <= cap['target_concurrent_players'], 'Invalid capacity objective')
    maintenance = data['maintenance']
    owner(maintenance)
    require(maintenance['status'] == 'draft' and maintenance['window'] == 'unassigned', 'Maintenance window requires operator approval')
    policy = data['change_policy']
    require(policy['status'] == 'draft' and set(policy['required_roles']) == {'engineering','operations','security'} and set(policy['required_roles']) <= roles and policy['financial_approval_role'] == 'finance' and 'finance' in roles, 'Invalid change approval policy')
    require(policy['rollback_required'] is True and policy['exact_source_evidence_required'] is True, 'Unsafe change policy')
    return {'schema':'demian.dea64.inventory.v1','service_count':len(services),'critical_service_count':sum(r['critical'] for r in services.values()),'asset_count':len(assets),'runbook_count':len(runbooks),'open_problem_count':len(problems),'inventory_valid':True,'capacity_certified':False,'production_authorized':False,'release_blocked':True}


def triage(data, service_id, signal):
    validate(data)
    service = index(data['services'], 'SVC').get(service_id)
    require(service is not None, 'Unknown service')
    require(signal in {'unavailable','degraded','security','financial','no-data'}, 'Unknown incident signal')
    priority = 'P1-candidate' if signal in {'security','financial'} or (signal == 'unavailable' and service['critical']) else 'P2-candidate'
    return {'service':service_id,'signal':signal,'priority':priority,'owner_role':service['owner_role'],'runbook':service['runbook'],'requires_human_review':True,'automatic_actions':[],'production_authorized':False}


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--output', type=Path, required=True)
    p.add_argument('--service')
    p.add_argument('--signal')
    args = p.parse_args()
    data = json.loads(CATALOG.read_text())
    require(bool(args.service) == bool(args.signal), 'Provide both service and signal')
    report = triage(data,args.service,args.signal) if args.service else validate(data)
    report['catalog_sha256'] = hashlib.sha256(CATALOG.read_bytes()).hexdigest()
    try:
        report['source_commit'] = subprocess.check_output(['git','-C',str(ROOT),'rev-parse','HEAD'], text=True, stderr=subprocess.DEVNULL).strip()
        clean = subprocess.check_output(['git','-C',str(ROOT),'status','--porcelain','--untracked-files=all'], text=True).strip() == ''
        report['source_tree_clean'] = clean
    except (OSError,subprocess.CalledProcessError):
        report['source_commit'] = None
        report['source_tree_clean'] = False
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report,indent=2,sort_keys=True)+'\n')

if __name__ == '__main__':
    main()
