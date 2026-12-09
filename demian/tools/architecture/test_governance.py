import copy
from datetime import date
import json
import unittest
from governance import DIR, evaluate, score, band

class GovernanceTest(unittest.TestCase):
    def setUp(self):
        self.register=json.loads((DIR/"register.json").read_text())
        self.inventory=json.loads((DIR/"inventory.json").read_text())
    def run_register(self,r=None,i=None,as_of=date(2026,12,8)):
        return evaluate(r if r is not None else self.register,i if i is not None else self.inventory,as_of,lambda p:"a"*64)
    def test_valid_draft_never_certifies(self):
        result=self.run_register()
        self.assertEqual(result["risk_count"],8)
        self.assertTrue(result["release_blocked"])
        self.assertFalse(result["production_authorized"])
        self.assertFalse(result["compliance_certified"])
        self.assertEqual(result["overdue_reviews"],[])
    def test_all_scores_and_bands(self):
        for impact in range(1,6):
            for likelihood in range(1,6):
                self.assertEqual(score(impact,likelihood),impact*likelihood)
        self.assertEqual([band(x) for x in (1,6,12,20)],["low","medium","high","critical"])
        for value in (True,0,6,1.2,"5"):
            with self.assertRaises(ValueError): score(value,1)
    def test_reject_unsafe_claims_and_missing_ownership(self):
        for mutate in (
            lambda r:r["controls"][0].update(status="effective"),
            lambda r:r["risks"][0].update(status="accepted"),
            lambda r:r["risks"][0].update(owner="unassigned"),
            lambda r:r["risks"][0].update(controls=["GOV-99"]),
            lambda r:r["risks"][0].update(likelihood=1),
            lambda r:r["policies"][0].update(status="approved"),
            lambda r:r["controls"].append(r["controls"][0]),
            lambda r:r["controls"][0].update(evidence=[]),
        ):
            r=copy.deepcopy(self.register);mutate(r)
            with self.assertRaises(ValueError):self.run_register(r)
    def test_overdue_and_unapproved_data(self):
        self.assertTrue(self.run_register(as_of=date(2027,1,8))["overdue_reviews"])
        for field,value in [("classification","unknown"),("basis","consent")]:
            i=copy.deepcopy(self.inventory);i["data_assets"][0][field]=value
            with self.assertRaises(ValueError):self.run_register(i=i)
        i=copy.deepcopy(self.inventory);i["suppliers"][0]["status"]="approved"
        with self.assertRaises(ValueError):self.run_register(i=i)
if __name__=="__main__":
    unittest.main()
