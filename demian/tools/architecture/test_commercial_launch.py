from fractions import Fraction
import unittest
from commercial_launch import (
    DOC, PLAN, SCENARIO, GATES, SIGNALS, assess, read, triage, validate,
)

class CommercialLaunchTest(unittest.TestCase):
    def setUp(self):
        self.plan=read(PLAN)
        self.scenario=read(SCENARIO)
        self.release=read(DOC/'release-certification/plan.json')
        self.pilot=read(DOC/'pilot/pilot-plan.json')
        self.ops=read(DOC/'operations/catalog.json')
    def validate(self):
        return validate(self.plan,self.release,self.pilot,self.ops)
    def assess(self):
        return assess(self.plan,self.scenario,self.release,self.pilot,self.ops)
    def assert_ratio(self,row,key,value):
        self.assertEqual(row[key],{'numerator':value.numerator,'denominator':value.denominator})
    def test_exact_unit_economics(self):
        r=self.assess()
        self.assertEqual(r['paid_tenants_hypothetical'],11)
        self.assertEqual(r['trial_tenants_hypothetical'],4)
        self.assert_ratio(r,'projected_mrr_minor',Fraction(150500))
        self.assert_ratio(r,'projected_arr_minor',Fraction(1806000))
        self.assertEqual(r['modeled_monthly_cost_minor'],62000)
        self.assert_ratio(r,'projected_monthly_result_minor',Fraction(88500))
        self.assert_ratio(r,'contribution_margin_ratio',Fraction(257,301))
        self.assert_ratio(r,'projected_cac_minor',Fraction(30000,11))
        self.assert_ratio(r,'projected_cac_payback_months',Fraction(60,257))
        self.assertEqual(r['break_even_paid_tenants_at_assumed_mix'],4)
        self.assert_ratio(r,'funnel_conversion_ratio',Fraction(11,40))
        self.assert_ratio(r,'logo_churn_ratio',Fraction(1,10))
    def test_plan_never_approves(self):
        r=self.assess()
        self.assertEqual(r['gate_count'],10)
        self.assertTrue(r['all_launch_gates_unverified'])
        self.assertTrue(r['release_blocked'])
        for key in ('actual_revenue_verified','commercial_launch_authorized','public_prices_authorized','live_billing_authorized','production_authorized'):
            self.assertFalse(r[key])
    def test_fractional_annual_normalization(self):
        self.plan['plans'][0]['annual_price_minor']=108001
        r=self.assess()
        self.assert_ratio(r,'projected_mrr_minor',Fraction(903001,6))
    def test_no_paying_tenants(self):
        for row in self.scenario['cohorts']: row.update(monthly=0,annual=0)
        r=self.assess()
        self.assert_ratio(r,'projected_mrr_minor',Fraction(0))
        self.assertIsNone(r['contribution_margin_ratio'])
        self.assertIsNone(r['projected_cac_payback_months'])
        self.assertIsNone(r['break_even_paid_tenants_at_assumed_mix'])
    def test_empty_funnel_and_retention(self):
        self.scenario['funnel']={k:0 for k in self.scenario['funnel']}
        self.scenario['retention']={'opening_paid':0,'churned':0}
        r=self.assess()
        for key in ('projected_cac_minor','projected_cac_payback_months','funnel_conversion_ratio','logo_churn_ratio'):
            self.assertIsNone(r[key])
    def test_negative_contribution(self):
        self.scenario['variable_monthly_cost_per_active_minor']=100000
        r=self.assess()
        self.assertIsNone(r['break_even_paid_tenants_at_assumed_mix'])
        self.assertIsNone(r['projected_cac_payback_months'])
        self.assertLess(r['projected_monthly_result_minor']['numerator'],0)
    def test_no_fixed_cost(self):
        self.scenario['fixed_monthly_cost_minor']=0
        self.assertEqual(self.assess()['break_even_paid_tenants_at_assumed_mix'],0)
    def test_mixed_currency(self):
        self.scenario['currency']='EUR'
        self.assertRaises(ValueError,self.assess)
    def test_scale_mismatch(self):
        self.plan['minor_digits']=0
        self.assertRaises(ValueError,self.validate)
    def test_float_price(self):
        self.plan['plans'][0]['monthly_price_minor']=10000.0
        self.assertRaises(ValueError,self.validate)
    def test_bool_price(self):
        self.plan['plans'][0]['monthly_price_minor']=True
        self.assertRaises(ValueError,self.validate)
    def test_annual_overcharge(self):
        self.plan['plans'][0]['annual_price_minor']=120001
        self.assertRaises(ValueError,self.validate)
    def test_duplicate_package(self):
        self.plan['plans'].append(self.plan['plans'][0])
        self.assertRaises(ValueError,self.validate)
    def test_invalid_entitlement(self):
        self.plan['plans'][0]['entitlements']['reports_read']=1
        self.assertRaises(ValueError,self.validate)
    def test_tier_regression(self):
        self.plan['plans'][1]['entitlements']['reports_read']=False
        self.assertRaises(ValueError,self.validate)
    def test_missing_gate(self):
        self.plan['gates'].pop()
        self.assertRaises(ValueError,self.validate)
    def test_missing_predecessor(self):
        self.plan['gates'][3]['requires'].pop()
        self.assertRaises(ValueError,self.validate)
    def test_fake_approval(self):
        self.plan['approval']['commercial_launch_authorized']=True
        self.assertRaises(ValueError,self.validate)
    def test_invalid_predecessor_approval(self):
        self.release['production_authorized']=True
        self.assertRaises(ValueError,self.validate)
    def test_fake_sla(self):
        self.plan['support']['status']='approved'
        self.assertRaises(ValueError,self.validate)
    def test_unsafe_support_target(self):
        self.plan['support']['targets_minutes']['P1']=120
        self.assertRaises(ValueError,self.validate)
    def test_missing_anchor(self):
        self.plan['source_anchors'].pop()
        self.assertRaises(ValueError,self.validate)
    def test_real_customer_input(self):
        self.scenario['kind']='production'
        self.assertRaises(ValueError,self.assess)
    def test_unknown_cohort(self):
        self.scenario['cohorts'][0]['code']='other'
        self.assertRaises(ValueError,self.assess)
    def test_customer_identity_rejected(self):
        self.scenario['cohorts'][0]['customer_name']='synthetic-name'
        self.assertRaises(ValueError,self.assess)
    def test_negative_count(self):
        self.scenario['cohorts'][0]['monthly']=-1
        self.assertRaises(ValueError,self.assess)
    def test_total_count_limit(self):
        self.scenario['cohorts'][0]['monthly']=1000000
        self.assertRaises(ValueError,self.assess)
    def test_invalid_funnel(self):
        self.scenario['funnel']['converted']=16
        self.assertRaises(ValueError,self.assess)
    def test_invalid_churn(self):
        self.scenario['retention']['churned']=11
        self.assertRaises(ValueError,self.assess)
    def test_support_never_executes(self):
        self.validate()
        for signal,(priority,role,rb) in SIGNALS.items():
            r=triage(self.plan,signal)
            self.assertEqual((r['priority_candidate'],r['owner_role'],r['runbook']),(priority,role,rb))
            self.assertEqual(r['automatic_actions'],[])
            self.assertTrue(r['requires_human_review'])
            self.assertFalse(r['sla_guaranteed'])
    def test_unknown_support_signal(self):
        self.assertRaises(ValueError,triage,self.plan,'restart-production')

if __name__=='__main__': unittest.main()
