import unittest
from stabilization import DOC, REGISTER, read, validate

class StabilizationTests(unittest.TestCase):
    def setUp(self):
        self.r=read(REGISTER)
        self.d=read(DOC/'technical-debt.json')
        self.p=read(DOC/'roadmap.json')
        self.e=read(DOC/'evidence/DEA-68.json')
        self.v=read(DOC/'reviews/DEA-68.json')
    def assess(self): return validate(self.r,self.d,self.p,self.e,self.v)
    def test_candidate(self):
        r=self.assess()
        self.assertEqual(r['blocker_count'],6)
        self.assertEqual(r['documentation_count'],12)
        self.assertTrue(r['release_blocked'])
        self.assertFalse(r['production_authorized'])
    def test_remove_blocker(self):
        self.r['blockers'].pop(); self.assertRaises(ValueError,self.assess)
    def test_duplicate_blocker(self):
        self.r['blockers'].append(self.r['blockers'][0]); self.assertRaises(ValueError,self.assess)
    def test_false_closure(self):
        self.r['blockers'][0]['state']='closed'; self.assertRaises(ValueError,self.assess)
    def test_debt_closed(self):
        next(x for x in self.d['items'] if x['id']=='TD-17')['status']='closed'; self.assertRaises(ValueError,self.assess)
    def test_debt_not_blocking(self):
        next(x for x in self.d['items'] if x['id']=='TD-18')['releaseBlocker']=False; self.assertRaises(ValueError,self.assess)
    def test_severity_downgrade(self):
        self.r['blockers'][0]['severity']='low'; self.assertRaises(ValueError,self.assess)
    def test_wrong_workflow(self):
        self.r['blockers'][0]['acceptance']='fake.yml'; self.assertRaises(ValueError,self.assess)
    def test_remove_document(self):
        self.r['docs'].pop(); self.assertRaises(ValueError,self.assess)
    def test_invalid_source(self):
        self.r['observed_source']='bad'; self.assertRaises(ValueError,self.assess)
    def test_false_approval(self):
        self.r['production_authorized']=True; self.assertRaises(ValueError,self.assess)
    def test_fake_receipt(self):
        self.e['acceptanceReceipt']={'ciConclusion':'success'}; self.assertRaises(ValueError,self.assess)
    def test_roadmap_drift(self):
        self.p['phases'][67]['title']='Launch stabilization'; self.assertRaises(ValueError,self.assess)
    def test_roadmap_false_acceptance(self):
        self.p['phases'][67]['status']='MERGED'; self.assertRaises(ValueError,self.assess)
if __name__=='__main__': unittest.main()
