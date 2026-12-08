import copy
from datetime import date
import json
import unittest
from pilot_readiness import PLAN, OPS, GATE_IDS, STOPS, validate, assess, triage

class PilotReadinessTest(unittest.TestCase):
    def setUp(self):
        self.plan=json.loads(PLAN.read_text())
        self.ops=json.loads(OPS.read_text())
        self.source='a'*40
        self.today=date(2026,12,8)
        self.evidence={'schema':1,'source_commit':self.source,'environment':'isolated-staging','active_stop_conditions':[], 'records':[{'gate':g['id'],'kind':g['evidence_kind'],'source_commit':self.source,'observed_on':self.today.isoformat(),'sha256':'b'*64,'outcome':'pass'} for g in self.plan['gates']]}
    def validate(self): return validate(self.plan,self.ops)
    def assess(self): return assess(self.plan,self.ops,self.evidence,self.source,self.today)
    def test_valid_draft(self):
        r=self.validate(); self.assertEqual(r['gate_count'],11); self.assertTrue(r['release_blocked']); self.assertFalse(r['pilot_authorized'])
        self.assertLess(r['review_sequence'].index('PIL-11'),r['review_sequence'].index('PIL-10'))
    def test_production_rejected(self):
        self.plan['environment']='production'
        with self.assertRaises(ValueError): self.validate()
    def test_real_data_rejected(self):
        self.plan['limits']['real_customer_data']=True
        with self.assertRaises(ValueError): self.validate()
    def test_financial_activation_rejected(self):
        self.plan['limits']['financial_mode']='live'
        with self.assertRaises(ValueError): self.validate()
    def test_fake_approval_rejected(self):
        self.plan['approval']['production_authorized']=True
        with self.assertRaises(ValueError): self.validate()
    def test_capacity_claim_rejected(self):
        self.plan['limits']['target_concurrent_players']=100
        with self.assertRaises(ValueError): self.validate()
    def test_tenant_limit_rejected(self):
        self.plan['limits']['maximum_pilot_tenants']=2
        with self.assertRaises(ValueError): self.validate()
    def test_missing_predecessor_rejected(self):
        self.plan['required_predecessor_workflows'].pop()
        with self.assertRaises(ValueError): self.validate()
    def test_gate_removal_rejected(self):
        self.plan['gates'].pop()
        with self.assertRaises(ValueError): self.validate()
    def test_cycle_rejected(self):
        self.plan['gates'][0]['depends_on']=['PIL-10']
        with self.assertRaises(ValueError): self.validate()
    def test_missing_dependency_rejected(self):
        self.plan['gates'][9]['depends_on']=['PIL-09']
        with self.assertRaises(ValueError): self.validate()
    def test_unknown_service_rejected(self):
        self.plan['gates'][0]['services']=['SVC-99']
        with self.assertRaises(ValueError): self.validate()
    def test_wrong_evidence_kind_rejected(self):
        self.plan['gates'][2]['evidence_kind']='operator-review'
        with self.assertRaises(ValueError): self.validate()
    def test_missing_claim(self):
        self.evidence['records'].pop(); r=self.assess(); self.assertFalse(r['claim_screen_complete']); self.assertEqual(r['missing_claims'],['PIL-11'])
    def test_failing_claim(self):
        self.evidence['records'][0]['outcome']='fail'; self.assertFalse(self.assess()['claim_screen_complete'])
    def test_stale_claim(self):
        self.evidence['records'][0]['observed_on']='2026-10-01'
        with self.assertRaises(ValueError): self.assess()
    def test_future_claim(self):
        self.evidence['records'][0]['observed_on']='2026-12-09'
        with self.assertRaises(ValueError): self.assess()
    def test_wrong_source(self):
        self.evidence['records'][0]['source_commit']='c'*40
        with self.assertRaises(ValueError): self.assess()
    def test_invalid_digest(self):
        self.evidence['records'][0]['sha256']='bad'
        with self.assertRaises(ValueError): self.assess()
    def test_duplicate_claim(self):
        self.evidence['records'].append(copy.deepcopy(self.evidence['records'][0]))
        with self.assertRaises(ValueError): self.assess()
    def test_untrusted_claims_never_authorize(self):
        r=self.assess(); self.assertTrue(r['claim_screen_complete']); self.assertFalse(r['evidence_authenticity_verified']); self.assertFalse(r['independent_review_verified']); self.assertFalse(r['pilot_authorized']); self.assertTrue(r['release_blocked'])
    def test_stop_condition_blocks_complete_claims(self):
        self.evidence['active_stop_conditions']=['financial-integrity-failure']; self.assertFalse(self.assess()['claim_screen_complete'])
    def test_every_stop_condition_is_read_only(self):
        for stop in STOPS:
            r=triage(self.plan,self.ops,stop); self.assertEqual(r['decision'],'stop-pilot-candidate'); self.assertEqual(r['automatic_actions'],[]); self.assertFalse(r['pilot_authorized'])
    def test_unknown_stop_rejected(self):
        with self.assertRaises(ValueError): triage(self.plan,self.ops,'unknown')
    def test_extra_evidence_fields_rejected(self):
        self.evidence['records'][0]['secret']='synthetic-placeholder'
        with self.assertRaises(ValueError): self.assess()

if __name__=='__main__': unittest.main()
