import copy
from datetime import datetime, timezone
import json
from pathlib import Path
import tempfile
import unittest
from enterprise_publication import (PLAN, DOC, ROOT, VERSION, PAYLOAD, MANIFEST,
    EXTRA_WORKFLOWS, REQUIRED, validate_plan, decision, manifest, file_record, read)

SOURCE='a'*40
NOW=datetime(2026,12,8,17,0,tzinfo=timezone.utc)

class PublicationTests(unittest.TestCase):
    def setUp(self):
        self.plan=read(PLAN)
        self.roadmap=read(DOC/'roadmap.json')
        self.product=read(ROOT/'demian/package.json')['version']
        self.audit={'source_commit':SOURCE,'production_authorized':False,'release_blocked':True,
            'decision':'NO-GO','receipt_shape_and_ancestry_passed_count':0,'scope_gap_count':6,
            'open_high_critical_or_release_debt':['TD-18'],'unverified_human_gates':['H-01']}
    def validate(self): return validate_plan(self.plan,self.roadmap,self.product)
    def test_candidate_contract(self):
        self.validate();self.assertEqual(self.plan['enterprise_version'],VERSION)
    def test_wrong_product_version(self):
        self.plan['product_version']='999.0.0';self.assertRaises(ValueError,self.validate)
    def test_final_version_not_published(self):
        self.plan['enterprise_version']='1.0.0';self.assertRaises(ValueError,self.validate)
    def test_wrong_channel(self):
        self.plan['channel']='public';self.assertRaises(ValueError,self.validate)
    def test_authorization_flags_rejected(self):
        for key in ('publication_authorized','production_authorized','financial_activation_authorized'):
            old=copy.deepcopy(self.plan);self.plan[key]=True
            self.assertRaises(ValueError,self.validate);self.plan=old
    def test_missing_human_gate(self):
        self.plan['required_human_gates'].pop();self.assertRaises(ValueError,self.validate)
    def test_missing_workflow(self):
        self.plan['required_workflows'].pop();self.assertRaises(ValueError,self.validate)
    def test_false_roadmap_acceptance(self):
        self.roadmap['phases'][-1]['status']='MERGED';self.assertRaises(ValueError,self.validate)
    def test_invalid_base(self):
        self.plan['base_candidate']='bad';self.assertRaises(ValueError,self.validate)
    def test_no_go_current_audit(self):
        result=decision(self.audit,SOURCE)
        self.assertIn('historical-acceptance-incomplete',result['blockers'])
        self.assertIn('official-scope-gaps',result['blockers'])
        self.assertIn('open-release-debt',result['blockers'])
        self.assertIn('human-gates-pending',result['blockers'])
        self.assertFalse(result['publication_authorized'])
    def test_wrong_audit_source(self):
        self.assertRaises(ValueError,decision,self.audit,'b'*40)
    def test_forged_audit_approval(self):
        self.audit['production_authorized']=True
        self.assertRaises(ValueError,decision,self.audit,SOURCE)
    def test_wrong_main_source(self):
        self.assertRaises(ValueError,decision,self.audit,SOURCE,'b'*40,[],NOW)
    def test_missing_workflows_block(self):
        d=decision(self.audit,SOURCE,SOURCE,[],NOW)
        self.assertIn('required-workflows-not-passed',d['blockers'])
    def test_all_green_workflows_do_not_authorize_publication(self):
        paths=set(REQUIRED)|EXTRA_WORKFLOWS
        rows=[{'path':p,'head_sha':SOURCE,'head_branch':'main','event':'workflow_dispatch','id':i+1,
            'run_number':1,'run_attempt':1,'status':'completed','conclusion':'success',
            'updated_at':'2026-12-08T16:00:00Z'} for i,p in enumerate(sorted(paths))]
        self.audit.update(receipt_shape_and_ancestry_passed_count=69,scope_gap_count=0,
            open_high_critical_or_release_debt=[],unverified_human_gates=[])
        d=decision(self.audit,SOURCE,SOURCE,rows,NOW)
        self.assertNotIn('required-workflows-not-passed',d['blockers'])
        self.assertEqual(d['decision'],'NO-GO')
        self.assertFalse(d['signature_provenance_verified'])
        self.assertFalse(d['publication_authorized'])
    def test_payload_manifest_exact_hashes(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            for name in PAYLOAD: (root/name).write_text(name)
            m=manifest(root,SOURCE,self.plan,self.audit)
            self.assertEqual(len(m['artifacts']),len(PAYLOAD))
            self.assertEqual(m['signature_status'],'unsigned')
            self.assertEqual(m['artifacts'],[file_record(root,n) for n in sorted(PAYLOAD)])
            (root/'DEA70-RELEASE-NOTES.md').write_text('changed')
            self.assertNotEqual(m,manifest(root,SOURCE,self.plan,self.audit))
    def test_missing_payload_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertRaises(ValueError,manifest,Path(d),SOURCE,self.plan,self.audit)
    def test_linked_payload_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); (root/'target').write_text('test');(root/'link').symlink_to(root/'target')
            self.assertRaises(ValueError,file_record,root,'link')
    def test_empty_payload_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);(root/'empty').touch()
            self.assertRaises(ValueError,file_record,root,'empty')

if __name__=='__main__': unittest.main()
