import copy
import json
import tempfile
import unittest
from pathlib import Path

from dcqg import GUIDE, IDS, POLICY, ROOT, TEMPLATE, check_evidence, check_policy, read_json


class DcqgTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.controls = check_policy(ROOT)
        cls.sha = "a" * 40

    def setUp(self):
        self.report = {
            "version": 1,
            "candidate_sha": self.sha,
            "results": {key: {"status": "NOT_RUN", "note": "No observation yet.", "evidence": []} for key in IDS},
        }

    def mutate_policy(self, mutate):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            policy = read_json(ROOT / POLICY)
            for name in {"AGENTS.md", GUIDE, TEMPLATE, *(ref for row in policy["controls"] for ref in row["references"])}:
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text((ROOT / name).read_text(encoding="utf-8") if name in {"AGENTS.md", GUIDE, TEMPLATE} else "", encoding="utf-8")
            mutate(policy)
            (root / POLICY).write_text(json.dumps(policy), encoding="utf-8")
            return check_policy(root)

    def test_exact_policy(self):
        self.assertEqual(tuple(self.controls), IDS)

    def test_missing_control(self):
        with self.assertRaisesRegex(ValueError, "20 ordered"):
            self.mutate_policy(lambda policy: policy["controls"].pop())

    def test_duplicate_control(self):
        with self.assertRaisesRegex(ValueError, "20 ordered"):
            self.mutate_policy(lambda policy: policy["controls"][1].update(id=IDS[0]))

    def test_out_of_tree_reference(self):
        with self.assertRaisesRegex(ValueError, "invalid repository reference"):
            self.mutate_policy(lambda policy: policy["controls"][0].update(references=["../AGENTS.md"]))

    def test_missing_reference(self):
        with self.assertRaisesRegex(ValueError, "missing or out-of-tree"):
            self.mutate_policy(lambda policy: policy["controls"][0].update(references=["absent.md"]))

    def test_duplicate_json_key(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "duplicate.json"
            path.write_text('{"version":1,"version":2}', encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate JSON key"):
                read_json(path)

    def test_incomplete_is_recordable_not_ready(self):
        self.assertEqual(check_evidence(self.report, self.controls, self.sha)["NOT_RUN"], 20)
        with self.assertRaisesRegex(ValueError, "unexecuted"):
            check_evidence(self.report, self.controls, self.sha, require_complete=True)

    def test_stale_candidate(self):
        with self.assertRaisesRegex(ValueError, "expected candidate SHA"):
            check_evidence(self.report, self.controls, "b" * 40)

    def test_missing_control_result(self):
        self.report["results"].pop(IDS[0])
        with self.assertRaisesRegex(ValueError, "cover every control"):
            check_evidence(self.report, self.controls, self.sha)

    def test_pass_requires_evidence(self):
        self.report["results"][IDS[15]]["status"] = "PASS"
        with self.assertRaisesRegex(ValueError, "requires evidence"):
            check_evidence(self.report, self.controls, self.sha)

    def test_human_pass_requires_reviewer(self):
        self.report["results"][IDS[0]].update(status="PASS", evidence=["run evidence"])
        with self.assertRaisesRegex(ValueError, "require a reviewer"):
            check_evidence(self.report, self.controls, self.sha)

    def test_complete_record_and_failed_gate(self):
        for result in self.report["results"].values():
            result.update(status="NOT_APPLICABLE", note="Excluded from a docs-only scope.")
        self.report["results"][IDS[15]].update(status="PASS", evidence=["fixture run"])
        with self.assertRaisesRegex(ValueError, "cannot be waived"):
            check_evidence(self.report, self.controls, self.sha, require_complete=True)
        self.report["results"][IDS[16]].update(status="PASS", evidence=["candidate record"], reviewer="test reviewer")
        self.assertEqual(check_evidence(self.report, self.controls, self.sha, require_complete=True)["PASS"], 2)
        failed = copy.deepcopy(self.report)
        failed["results"][IDS[15]].update(status="FAIL")
        with self.assertRaisesRegex(ValueError, "failed"):
            check_evidence(failed, self.controls, self.sha, require_complete=True)


if __name__ == "__main__":
    unittest.main()
