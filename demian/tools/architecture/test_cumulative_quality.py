import unittest
from cumulative_quality import evaluate

class TestCumulative(unittest.TestCase):
    def test_exact_main_and_latest_attempt(self):
        sha="a"*40
        a={"path":"a.yml","head_sha":sha,"head_branch":"main","event":"push","status":"completed","conclusion":"success","id":1,"run_number":1}
        self.assertTrue(evaluate([a],sha,{"a.yml"})["passed"])
        for change in ({"head_sha":"b"*40},{"head_branch":"topic"},{"event":"pull_request"},{"conclusion":"skipped"},{"status":"in_progress"}):
            self.assertFalse(evaluate([a|change],sha,{"a.yml"})["passed"])
        self.assertFalse(evaluate([a,a|{"run_number":2,"conclusion":"failure"}],sha,{"a.yml"})["passed"])
        self.assertFalse(evaluate([a],sha,{"a.yml","missing.yml"})["passed"])
        self.assertFalse(evaluate([a],sha,{"a.yml"})["production_authorized"])
if __name__=="__main__":
    unittest.main()
