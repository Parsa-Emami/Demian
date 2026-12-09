"""DEA-67: exact, synthetic commercial planning; never bills or approves a launch."""
import argparse
from datetime import date
from fractions import Fraction
import hashlib
import json
from pathlib import Path
import re
import subprocess
from release_certification import validate as validate_release, CHECKS, WORKFLOWS
from pilot_readiness import GATE_IDS

ROOT=Path(__file__).resolve().parents[3]
DOC=ROOT/'demian/docs/enterprise-architecture'
PLAN=DOC/'commercial/launch-plan.json'
SCENARIO=DOC/'commercial/synthetic-scenario.json'
LIMIT=10**12
COUNT_LIMIT=10**6
FEATURES={'reports_read','competition_manage','staff_invite'}
CURRENCIES={'EUR':2,'GBP':2,'IRR':2,'JPY':0,'USD':2}  # Existing fixture domain, not an FX service.
STATES=['trial','active','grace','suspended','cancelled']
STAGES=['qualified','demo','trial','converted']
APPROVAL={'commercial_launch_authorized','production_authorized','public_prices_authorized','real_customer_data','live_billing'}
GATES={
    'CL-01':('product',{'PIL-01','RC-01'}),
    'CL-02':('finance',{'PIL-01','RC-13'}),
    'CL-03':('finance',{'PIL-07','RC-05'}),
    'CL-04':('security',{'PIL-03','PIL-04','RC-02','RC-03','RC-04'}),
    'CL-05':('operations',{'PIL-05','PIL-08','RC-06','RC-07','RC-08'}),
    'CL-06':('product',{'PIL-06','PIL-09','RC-12'}),
    'CL-07':('privacy',{'PIL-02','PIL-11','RC-11','RC-13'}),
    'CL-08':('engineering',{'RC-09','RC-10','RC-11'}),
    'CL-09':('finance',{'RC-05','RC-12'}),
    'CL-10':('independent-reviewer',{'PIL-10','RC-14'}),
}
ANCHORS={
    'demian/src/Domain/Tenancy/Subscription/CommercialPlanTerms.php',
    'demian/src/Domain/Tenancy/Subscription/FeatureEntitlement.php',
    'demian/src/Domain/Tenancy/Subscription/SubscriptionState.php',
    'demian/app/Infrastructure/Tenancy/DatabaseCommercialPlans.php',
    'demian/app/Infrastructure/Tenancy/DatabaseSubscriptions.php',
    'demian/app/Infrastructure/Tenancy/DatabaseSubscriptionLifecycle.php',
    'demian/app/Infrastructure/Tenancy/DatabaseFeatureEntitlements.php',
    'demian/app/Http/Tenancy/PlatformSaasRevenueController.php',
    'demian/config/demian-subscriptions.php',
    'demian/tests/Feature/TenantFinancialAcceptanceTest.php',
}
REQUIRED_WORKFLOWS=WORKFLOWS|{'.github/workflows/dea66-release-certification.yml'}
SIGNALS={
    'security':('P1','security','RB-08'),
    'cross-tenant':('P1','security','RB-08'),
    'financial-integrity':('P1','finance','RB-04'),
    'critical-outage':('P1','operations','RB-02'),
    'degraded-service':('P2','operations','RB-02'),
    'pwa-update':('P2','engineering','RB-01'),
    'billing-question':('P3','finance',None),
    'training':('P4','product',None),
}

def require(ok,message):
    if not ok:
        raise ValueError(message)

def keys(row,fields):
    require(isinstance(row,dict) and set(row)==set(fields),'Unexpected or missing fields')

def integer(value,maximum=LIMIT,minimum=0):
    require(type(value) is int and minimum<=value<=maximum,'Invalid bounded integer')
    return value

def unique_list(values,expected):
    require(isinstance(values,list) and len(values)==len(expected) and set(values)==set(expected),'Missing or duplicate required inventory')

def read(path):
    return json.loads(path.read_text(encoding='utf-8'))

def validate(plan,release,pilot,ops):
    validate_release(release,pilot,ops)
    keys(plan,{'schema','revision','status','pricing_status','environment','currency','minor_digits','plans','subscription_states','source_anchors','acquisition_stages','support','gates','approval'})
    require(type(plan['schema']) is int and plan['schema']==1 and plan['status']=='draft' and plan['pricing_status']=='illustrative-only' and plan['environment']=='synthetic-only','Unapproved commercial state')
    require(isinstance(plan['revision'],str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}-v[1-9]\d*',plan['revision']),'Invalid revision')
    require(plan['currency'] in CURRENCIES and type(plan['minor_digits']) is int and plan['minor_digits']==CURRENCIES[plan['currency']],'Unsupported currency scale')
    require(plan['subscription_states']==STATES and plan['acquisition_stages']==STAGES,'Unsupported lifecycle or funnel')
    unique_list(plan['source_anchors'],ANCHORS)
    keys(plan['approval'],APPROVAL)
    require(all(v is False for v in plan['approval'].values()),'Unapproved commercial or data activation')
    require(isinstance(plan['plans'],list) and 1<=len(plan['plans'])<=20,'Invalid plan count')
    packages={}
    for p in plan['plans']:
        keys(p,{'code','version','currency','minor_digits','monthly_price_minor','annual_price_minor','entitlements'})
        code=p['code']
        require(isinstance(code,str) and re.fullmatch(r'[a-z][a-z0-9-]{1,39}',code) and code not in packages,'Invalid or duplicate package')
        integer(p['version'],10**6,1)
        require(p['currency']==plan['currency'] and type(p['minor_digits']) is int and p['minor_digits']==plan['minor_digits'],'Mixed currency or scale')
        monthly=integer(p['monthly_price_minor'],minimum=1)
        annual=integer(p['annual_price_minor'],minimum=1)
        require(monthly<=annual<=monthly*12,'Invalid illustrative annual price')
        keys(p['entitlements'],FEATURES)
        require(all(type(v) is bool for v in p['entitlements'].values()),'Invalid entitlement')
        packages[code]=p
    ordered=sorted(packages.values(),key=lambda p:p['monthly_price_minor'])
    for lower,higher in zip(ordered,ordered[1:]):
        require(lower['monthly_price_minor']<higher['monthly_price_minor'] and lower['annual_price_minor']<higher['annual_price_minor'],'Ambiguous pricing tier')
        require(all(not lower['entitlements'][f] or higher['entitlements'][f] for f in FEATURES),'Higher tier removes a lower-tier feature')
    support=plan['support']
    keys(support,{'status','coverage','targets_minutes'})
    require(support['status']=='proposed' and support['coverage']=='unassigned','Unsupported SLA or staffed coverage')
    keys(support['targets_minutes'],{'P1','P2','P3','P4'})
    targets=[integer(support['targets_minutes'][f'P{i}'],10080,1) for i in range(1,5)]
    require(targets==sorted(targets) and targets[0]<=60,'Invalid priority target')
    unique_list([row['id'] for row in plan['gates']],GATES)
    for row in plan['gates']:
        keys(row,{'id','title','owner_role','requires','status'})
        role,required=GATES[row['id']]
        require(row['owner_role']==role and row['status']=='unverified' and isinstance(row['title'],str) and row['title'].strip(),'Unapproved launch gate')
        unique_list(row['requires'],required)
        require(set(row['requires'])<=GATE_IDS|set(CHECKS),'Unknown predecessor gate')
    return packages

def ratio(value):
    return None if value is None else {'numerator':value.numerator,'denominator':value.denominator}

def divide(a,b):
    return Fraction(a,b) if b else None

def assess(plan,scenario,release,pilot,ops):
    packages=validate(plan,release,pilot,ops)
    keys(scenario,{'schema','kind','currency','minor_digits','cohorts','fixed_monthly_cost_minor','variable_monthly_cost_per_active_minor','acquisition_cost_minor','funnel','retention'})
    require(type(scenario['schema']) is int and scenario['schema']==1 and scenario['kind']=='synthetic-only','Only synthetic aggregate inputs are accepted')
    require(scenario['currency']==plan['currency'] and type(scenario['minor_digits']) is int and scenario['minor_digits']==plan['minor_digits'],'Mixed currency or scale')
    unique_list([row['code'] for row in scenario['cohorts']],packages)
    mrr=Fraction(0)
    active=trial=0
    by_package={}
    for row in scenario['cohorts']:
        keys(row,{'code','monthly','annual','trial'})
        p=packages[row['code']]
        m=integer(row['monthly'],COUNT_LIMIT)
        y=integer(row['annual'],COUNT_LIMIT)
        t=integer(row['trial'],COUNT_LIMIT)
        recurring=Fraction(m*p['monthly_price_minor'])+Fraction(y*p['annual_price_minor'],12)
        active+=m+y
        trial+=t
        mrr+=recurring
        by_package[row['code']]={'paid':m+y,'trial':t,'projected_mrr_minor':ratio(recurring)}
    require(active+trial<=COUNT_LIMIT,'Aggregate tenant limit exceeded')
    fixed=integer(scenario['fixed_monthly_cost_minor'])
    variable=integer(scenario['variable_monthly_cost_per_active_minor'])
    acquisition=integer(scenario['acquisition_cost_minor'])
    keys(scenario['funnel'],STAGES)
    funnel=[integer(scenario['funnel'][s],COUNT_LIMIT) for s in STAGES]
    require(funnel==sorted(funnel,reverse=True),'Invalid single-cohort funnel')
    keys(scenario['retention'],{'opening_paid','churned'})
    opening=integer(scenario['retention']['opening_paid'],COUNT_LIMIT)
    churned=integer(scenario['retention']['churned'],COUNT_LIMIT)
    require(churned<=opening,'Invalid churn count')
    # The funnel and retention windows are separate from the installed-base snapshot.
    cost=fixed+variable*active
    contribution=mrr-variable*active
    per_tenant=divide(contribution,active)
    break_even=None
    if per_tenant is not None and per_tenant>0:
        q=Fraction(fixed)/per_tenant
        break_even=(q.numerator+q.denominator-1)//q.denominator
    cac=divide(acquisition,funnel[-1])
    payback=cac/per_tenant if cac is not None and per_tenant is not None and per_tenant>0 else None
    return {'schema':'demian.dea67.commercial.v1','plan_valid':True,'mode':'synthetic-only',
        'currency':plan['currency'],'minor_digits':plan['minor_digits'],'package_count':len(packages),'gate_count':len(GATES),
        'predecessor_workflow_count':len(REQUIRED_WORKFLOWS),'paid_tenants_hypothetical':active,'trial_tenants_hypothetical':trial,
        'per_package':by_package,'projected_mrr_minor':ratio(mrr),'projected_arr_minor':ratio(mrr*12),
        'modeled_monthly_cost_minor':cost,'projected_monthly_result_minor':ratio(mrr-cost),
        'contribution_margin_ratio':ratio(divide(contribution,mrr)),
        'projected_cac_minor':ratio(cac),'projected_cac_payback_months':ratio(payback),
        'break_even_paid_tenants_at_assumed_mix':break_even,
        'funnel_conversion_ratio':ratio(divide(funnel[-1],funnel[0])),
        'logo_churn_ratio':ratio(divide(churned,opening)),
        'all_launch_gates_unverified':True,'actual_revenue_verified':False,
        'commercial_launch_authorized':False,'public_prices_authorized':False,'live_billing_authorized':False,
        'production_authorized':False,'release_blocked':True}

def triage(plan,signal):
    require(signal in SIGNALS,'Unknown support signal')
    priority,role,runbook=SIGNALS[signal]
    return {'signal':signal,'priority_candidate':priority,'owner_role':role,'runbook':runbook,
        'proposed_response_minutes':plan['support']['targets_minutes'][priority],
        'requires_human_review':True,'automatic_actions':[],'sla_guaranteed':False,'production_authorized':False}

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--scenario',type=Path,default=SCENARIO)
    parser.add_argument('--support-signal',choices=sorted(SIGNALS))
    a=parser.parse_args()
    plan=read(PLAN)
    report=assess(plan,read(a.scenario),read(DOC/'release-certification/plan.json'),read(DOC/'pilot/pilot-plan.json'),read(DOC/'operations/catalog.json'))
    source=subprocess.check_output(['git','-C',str(ROOT),'rev-parse','HEAD'],text=True).strip()
    require(re.fullmatch(r'[a-f0-9]{40}',source),'Invalid source SHA')
    clean=not subprocess.check_output(['git','-C',str(ROOT),'status','--porcelain','--untracked-files=all'],text=True).strip()
    hashes={}
    for name in sorted(ANCHORS):
        p=ROOT/name
        require(p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(ROOT),'Missing or unsafe source anchor')
        subprocess.run(['git','-C',str(ROOT),'ls-files','--error-unmatch','--',name],check=True,stdout=subprocess.DEVNULL)
        hashes[name]=hashlib.sha256(p.read_bytes()).hexdigest()
    report.update(source_commit=source,source_tree_clean=clean,source_anchors_sha256=hashes,
        plan_sha256=hashlib.sha256(PLAN.read_bytes()).hexdigest(),
        scenario_sha256=hashlib.sha256(a.scenario.read_bytes()).hexdigest(),
        missing_predecessor_workflows=sorted(w for w in REQUIRED_WORKFLOWS if not (ROOT/w).is_file()))
    if a.support_signal:
        report['support_triage']=triage(plan,a.support_signal)
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(report,indent=2,sort_keys=True)+'\n',encoding='utf-8')
    if not clean or report['missing_predecessor_workflows']:
        raise SystemExit(1)

if __name__=='__main__':
    main()
