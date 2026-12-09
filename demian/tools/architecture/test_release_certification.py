import copy
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from release_certification import DOC, PLAN, WORKFLOWS, validate, evaluate_runs, verify_artifacts, utc

SOURCE='a'*40
NOW=datetime(2026,12,8,12,0,tzinfo=timezone.utc)
PATH=sorted(WORKFLOWS)[0]

class ReleaseCertificationTests(unittest.TestCase):
    def setUp(self):
        self.plan=json.loads(PLAN.read_text())
        self.pilot=json.loads((DOC/'pilot/pilot-plan.json').read_text())
        self.ops=json.loads((DOC/'operations/catalog.json').read_text())
    def validate(self):
        return validate(self.plan,self.pilot,self.ops)
    def row(self,**changes):
        return {'path':PATH,'head_sha':SOURCE,'head_branch':'main','event':'push','id':1,'run_number':1,'run_attempt':1,'updated_at':'2026-12-08T11:00:00Z','status':'completed','conclusion':'success'}|changes
    def result(self,*rows):
        return evaluate_runs(list(rows),SOURCE,NOW)[PATH]['status']
    def test_draft_never_authorizes(self):
        r=self.validate();self.assertTrue(r['release_blocked']);self.assertFalse(r['production_authorized']);self.assertFalse(r['independent_review_verified'])
        self.assertEqual(r['required_workflow_count'],12);self.assertEqual(r['required_review_count'],14)
    def test_missing_check(self):
        self.plan['checks'].pop();self.assertRaises(ValueError,self.validate)
    def test_missing_workflow(self):
        self.plan['workflow_paths'].pop();self.assertRaises(ValueError,self.validate)
    def test_duplicate_check(self):
        self.plan['checks'].append(copy.deepcopy(self.plan['checks'][0]));self.assertRaises(ValueError,self.validate)
    def test_fake_approval(self):
        self.plan['production_authorized']=True;self.assertRaises(ValueError,self.validate)
    def test_fake_check(self):
        self.plan['checks'][0]['status']='pass';self.assertRaises(ValueError,self.validate)
    def test_owner_change(self):
        self.plan['checks'][-1]['owner_role']='engineering';self.assertRaises(ValueError,self.validate)
    def test_evidence_age_policy(self):
        self.plan['evidence_max_age_days']=31;self.assertRaises(ValueError,self.validate)
    def test_invalid_predecessor(self):
        self.pilot['approval']['production_authorized']=True;self.assertRaises(ValueError,self.validate)
    def test_missing_run(self): self.assertEqual(self.result(),'missing')
    def test_exact_main_success(self): self.assertEqual(self.result(self.row()),'success')
    def test_wrong_sha(self): self.assertEqual(self.result(self.row(head_sha='b'*40)),'missing')
    def test_wrong_branch(self): self.assertEqual(self.result(self.row(head_branch='feature')),'missing')
    def test_pr_not_main(self): self.assertEqual(self.result(self.row(event='pull_request')),'missing')
    def test_latest_failure(self): self.assertEqual(self.result(self.row(),self.row(id=2,run_number=2,conclusion='failure')),'failure')
    def test_latest_retry_pending(self): self.assertEqual(self.result(self.row(),self.row(run_attempt=2,status='in_progress',conclusion=None)),'pending')
    def test_skip_cancel_not_success(self):
        for s in ('skipped','cancelled','neutral','timed_out'):
            self.assertEqual(self.result(self.row(conclusion=s)),s)
    def test_future_stale(self):
        for ts in ('2026-12-09T00:00:00Z','2026-11-07T00:00:00Z'):
            self.assertEqual(self.result(self.row(updated_at=ts)),'stale-or-future')
    def test_duplicate_attempt(self): self.assertRaises(ValueError,self.result,self.row(),self.row())
    def test_boolean_run_number(self): self.assertRaises(ValueError,self.result,self.row(run_number=True))
    def test_bad_timestamp(self): self.assertRaises(ValueError,utc,'2026-12-08')
    def test_all_workflow_statuses(self):
        runs=[self.row(path=p,id=i+1) for i,p in enumerate(sorted(WORKFLOWS))]
        self.assertTrue(all(r['status']=='success' for r in evaluate_runs(runs,SOURCE,NOW).values()))
    def artifact(self, folder):
        data=b'synthetic release bytes';(folder/'candidate.tar.gz').write_bytes(data)
        return {'schema':1,'source_commit':SOURCE,'artifacts':[{'name':'candidate.tar.gz','sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data)}]}
    def test_artifact_bytes(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);m=self.artifact(p);self.assertEqual(verify_artifacts(p,m,SOURCE),m['artifacts'])
    def test_artifact_same_size_tamper(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);m=self.artifact(p);(p/'candidate.tar.gz').write_bytes(b'x'*m['artifacts'][0]['bytes']);self.assertRaises(ValueError,verify_artifacts,p,m,SOURCE)
    def test_artifact_path_traversal(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);m=self.artifact(p);m['artifacts'][0]['name']='../candidate.tar.gz';self.assertRaises(ValueError,verify_artifacts,p,m,SOURCE)
    def test_artifact_symlink(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);m=self.artifact(p);(p/'candidate.tar.gz').rename(p/'other');(p/'candidate.tar.gz').symlink_to(p/'other');self.assertRaises(ValueError,verify_artifacts,p,m,SOURCE)
    def test_artifact_wrong_source(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);m=self.artifact(p);self.assertRaises(ValueError,verify_artifacts,p,m,'b'*40)
    def test_artifact_duplicate(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);m=self.artifact(p);m['artifacts']*=2;self.assertRaises(ValueError,verify_artifacts,p,m,SOURCE)
    def test_artifact_missing(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);m=self.artifact(p);(p/'candidate.tar.gz').unlink();self.assertRaises(ValueError,verify_artifacts,p,m,SOURCE)
    def test_artifact_boolean_size(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);m=self.artifact(p);m['artifacts'][0]['bytes']=True;self.assertRaises(ValueError,verify_artifacts,p,m,SOURCE)
if __name__=='__main__': unittest.main()
