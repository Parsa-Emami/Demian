import tempfile
import unittest
from pathlib import Path
from quality_evidence import report

class QualityEvidenceTests(unittest.TestCase):
    def test_reject_empty_failed_or_skipped_required(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"junit.xml"
            for body in ("",'<testcase class="Tests\\Required"><failure/></testcase>','<testcase class="Tests\\Required"><skipped/></testcase>'):
                path.write_text("<testsuite>"+body+"</testsuite>")
                with self.assertRaises(ValueError):
                    report(path,"a"*40,"sqlite",["Required"])
            path.write_text('<testsuite><testcase class="Tests\\Required"/><testcase class="Tests\\Other"><skipped/></testcase></testsuite>')
            result=report(path,"a"*40,"sqlite",["Required"])
            self.assertEqual((result["tests"],result["passed"],result["skipped"]),(2,1,1))
            self.assertFalse(result["production_authorized"])
            with self.assertRaises(ValueError):
                report(path,"invalid","sqlite",["Required"])
            with self.assertRaises(ValueError):
                report(path,"a"*40,"unknown",["Required"])
if __name__=="__main__":
    unittest.main()
