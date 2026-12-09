from datetime import datetime, timezone
import unittest
from enterprise_release_audit import DOC, REGISTER, REQUIRED, read, evaluate, validate_register, inspect_phases, workflow_history, github_url

SOURCE='a'*40
NOW=datetime(2026,12,8,16,30,tzinfo=timezone.utc)
PATH=sorted(REQUIRED)[0]
class AuditTests(unittest.TestCase):
    def setUp(self):
        self.reg=read(REGISTER)
        self.roadmap=read(DOC/'roadmap.json')
        self.debt=read(DOC/'technical-debt.json')
    def assess(self,**kwargs):
        return evaluate(self.reg,self.roadmap,self.debt,lambda name:None,lambda sha:True,SOURCE,**kwargs)
    def row(self,**changes):
        return {'path':PATH,'head_sha':SOURCE,'head_branch':'main','event':'push','id':1,'run_number':1,'run_attempt':1,'updated_at':'2026-12-08T16:00:00Z','status':'completed','conclusion':'success'}|changes
    def status(self,*rows):
        return workflow_history(list(rows),SOURCE,NOW)[PATH]['status']
    def test_inventory_never_authorizes(self):
        r=self.assess()
        self.assertEqual(r['formal_phase_count'],70)
        self.assertEqual(len(r['reconciliation']),28)
        self.assertEqual(r['scope_gap_count'],6)
        self.assertEqual(r['receipt_shape_and_ancestry_passed_count'],0)
        self.assertEqual(r['decision'],'NO-GO')
        self.assertTrue(r['release_blocked'])
        self.assertFalse(r['production_authorized'])
    def test_missing_mapping(self):
        self.reg['reconciliation'].pop()
        self.assertRaises(ValueError,self.assess)
    def test_duplicate_mapping(self):
        self.reg['reconciliation'][0]=self.reg['reconciliation'][1]
        self.assertRaises(ValueError,self.assess)
    def test_fake_merge(self):
        self.reg['reconciliation'][0]['observed_merged']=True
        self.assertRaises(ValueError,self.assess)
    def test_fake_human_review(self):
        self.reg['human_gates'][0]['state']='approved'
        self.assertRaises(ValueError,self.assess)
    def test_invalid_source(self):
        self.reg['observed_base']='bad'
        self.assertRaises(ValueError,self.assess)
    def test_roadmap_changed(self):
        self.roadmap['phases'][68]['title']='Different phase'
        self.assertRaises(ValueError,self.assess)
    def test_invalid_graph(self):
        self.roadmap['phases'][0]['dependencies']=['DEA-70']
        self.assertRaises(ValueError,self.assess)
    def test_unapproved_publication(self):
        self.roadmap['phases'][69]['status']='MERGED'
        self.assertRaises(ValueError,self.assess)
    def test_debt_kept_open(self):
        r=self.assess()
        self.assertIn('TD-18',r['open_high_critical_or_release_debt'])
    def test_duplicate_debt(self):
        self.debt['items'].append(self.debt['items'][0])
        self.assertRaises(ValueError,self.assess)
    def test_wrong_main(self):
        self.assertRaises(ValueError,self.assess,main_source='b'*40,runs=[],now=NOW)
    def test_missing_run(self): self.assertEqual(self.status(),'missing')
    def test_success(self): self.assertEqual(self.status(self.row()),'success')
    def test_wrong_sha_or_branch(self):
        self.assertEqual(self.status(self.row(head_sha='b'*40),self.row(head_branch='feature')),'missing')
    def test_pr_is_not_main(self): self.assertEqual(self.status(self.row(event='pull_request')),'missing')
    def test_latest_failure(self):
        self.assertEqual(self.status(self.row(),self.row(id=2,run_number=2,conclusion='failure')),'failure')
    def test_latest_pending(self):
        self.assertEqual(self.status(self.row(),self.row(run_attempt=2,status='in_progress',conclusion=None)),'pending')
    def test_stale_and_future(self):
        for stamp in ('2026-10-01T00:00:00Z','2026-12-09T00:00:00Z'):
            self.assertEqual(self.status(self.row(updated_at=stamp)),'stale-or-future')
    def test_duplicate_attempt(self):
        self.assertRaises(ValueError,self.status,self.row(),self.row())
    def test_boolean_id(self):
        self.assertRaises(ValueError,self.status,self.row(id=True))
    def test_all_green_claims_never_approve(self):
        rows=[self.row(path=p,id=i+1) for i,p in enumerate(sorted(REQUIRED))]
        result=self.assess(main_source=SOURCE,runs=rows,now=NOW)
        self.assertTrue(result['workflow_claims_complete'])
        self.assertTrue(result['release_blocked'])
        self.assertFalse(result['reviewer_identity_authenticated'])
        self.assertFalse(result['production_authorized'])
    def test_receipt_host_strict(self):
        self.assertTrue(github_url('https://github.com/Parsa-Emami/Demian/actions/runs/123','run'))
        self.assertFalse(github_url('https://github.com.evil.test/Parsa-Emami/Demian/actions/runs/123','run'))
        self.assertFalse(github_url('https://github.com/other/Demian/actions/runs/123','run'))
        self.assertFalse(github_url('https://github.com/Parsa-Emami/Demian/pull/12','review'))
    def test_unverified_phase_no_receipt(self):
        p={'id':'DEA-01','title':'Example','status':'VERIFIED','dependencies':[]}
        r=inspect_phases([p],lambda name:None,lambda sha:False)[0]
        self.assertFalse(r['receipt_shape_and_ancestry_passed'])
        self.assertIn('receipt-absent',r['blockers'])
    def test_receipt_wrong_ancestry(self):
        p={'id':'DEA-01','title':'Example','status':'MERGED','dependencies':[]}
        receipt={'candidateSha':'b'*40,'mergeSha':'c'*40,'ciConclusion':'success','workflowUrls':['https://github.com/Parsa-Emami/Demian/actions/runs/123'],'independentReviewUrl':'https://github.com/Parsa-Emami/Demian/pull/12#pullrequestreview-1'}
        e={'phase':'DEA-01','baseline':SOURCE,'productionAuthorized':False,'acceptanceReceipt':receipt}
        v={'phase':'DEA-01','productionAuthorized':False}
        r=inspect_phases([p],lambda name:e if name.startswith('evidence/') else v,lambda sha:sha==SOURCE)[0]
        self.assertIn('receipt-source-not-ancestor',r['blockers'])
        self.assertIn('receipt-merge-not-ancestor',r['blockers'])
    def test_unaccepted_dependency(self):
        p={'id':'DEA-02','title':'Example','status':'VERIFIED','dependencies':['DEA-01']}
        r=inspect_phases([p],lambda name:None,lambda sha:True)[0]
        self.assertIn('unaccepted-dependency',r['blockers'])

if __name__=='__main__': unittest.main()
