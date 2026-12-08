import copy
import json
import unittest
from operational_readiness import CATALOG, validate, triage

class ReadinessTest(unittest.TestCase):
    def setUp(self): self.data = json.loads(CATALOG.read_text())
    def test_catalog(self):
        r=validate(self.data)
        self.assertEqual(r['service_count'],9)
        self.assertEqual(r['open_problem_count'],3)
        self.assertTrue(r['release_blocked'])
        self.assertFalse(r['production_authorized'])
    def reject(self, mutate):
        d=copy.deepcopy(self.data); mutate(d)
        with self.assertRaises(ValueError): validate(d)
    def test_duplicate(self): self.reject(lambda d:d['services'].append(d['services'][0]))
    def test_cycle(self): self.reject(lambda d:d['services'][1]['dependencies'].append('SVC-03'))
    def test_unknown_dependency(self): self.reject(lambda d:d['services'][0]['dependencies'].append('SVC-99'))
    def test_unknown_owner(self): self.reject(lambda d:d['services'][0].update(owner_role='nobody'))
    def test_unknown_runbook(self): self.reject(lambda d:d['services'][0].update(runbook='RB-99'))
    def test_fake_production(self): self.reject(lambda d:d['services'][0].update(state='production-ready'))
    def test_fake_slo(self): self.reject(lambda d:d['services'][2]['slo'].update(status='approved'))
    def test_fake_capacity(self): self.reject(lambda d:d['capacity'].update(measured_concurrent_players=100))
    def test_problem_closure(self): self.reject(lambda d:d['problems'][0].update(state='closed'))
    def test_unsafe_path(self): self.reject(lambda d:d['assets'][0].update(configuration='demian/../../etc/passwd'))
    def test_rollback_required(self): self.reject(lambda d:d['change_policy'].update(rollback_required=False))
    def test_unapproved_maintenance(self): self.reject(lambda d:d['maintenance'].update(window='00:00'))
    def test_triage(self):
        for svc,signal,priority in [('SVC-02','unavailable','P1-candidate'),('SVC-07','unavailable','P2-candidate'),('SVC-01','security','P1-candidate'),('SVC-08','no-data','P2-candidate'),('SVC-05','financial','P1-candidate')]:
            r=triage(self.data,svc,signal)
            self.assertEqual(r['priority'],priority)
            self.assertEqual(r['automatic_actions'],[])
            self.assertTrue(r['requires_human_review'])
    def test_unknown_signal(self):
        with self.assertRaises(ValueError): triage(self.data,'SVC-02','reboot')
    def test_unknown_service(self):
        with self.assertRaises(ValueError): triage(self.data,'SVC-99','unavailable')
if __name__=='__main__': unittest.main()
