import csv
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('caspian_review', Path(__file__).resolve().parents[1]/'Tools/lantern_review.py')
review = importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)


class ReviewTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)

    def asset(self, name, content):
        path=self.root/name
        path.write_text(content)
        return {'path':name,'sha256':review.digest(path)}

    def profile(self):
        path=self.root/'fixture.csv'
        with path.open('w',newline='') as out:
            writer=csv.writer(out)
            writer.writerow(['Demian2D/Scenario','Demian2D/Draws','Demian2D/ResidentMiB','Demian2D/PeakMiB','GPU/Fixture'])
            for i in range(36000):
                writer.writerow([1+i//600%30,55,300+i//18000 if i%30==0 else 0,321 if i%30==0 else 0,2.3])
        return path

    def test_atlases_and_matrix(self):
        self.assertEqual(len(review.read_matrix()),70)
        result=review.sheets()
        self.assertEqual(sum(row['cells'] for row in result.values()),1052)
        self.assertTrue(all(item['minimumGripAlpha']>192 for item in result.values()))

    def test_F02_F03_synthetic_capture_parser(self):
        path=self.profile()
        data=review.profile(path)
        self.assertEqual(data['residentChangeMiB'],1)
        self.assertEqual(data['gpuMs']['GPU/Fixture']['p95'],2.3)
        self.assertEqual(min(data['perScenario']),1200)
        path.write_text(path.read_text().replace('GPU/Fixture','CPU/Fixture'))
        with self.assertRaisesRegex(ValueError,'hardware GPU'):
            review.profile(path)

    def test_reject_incomplete_or_stale_capture(self):
        path=self.profile()
        path.write_text(path.read_text()[:340])
        with self.assertRaisesRegex(ValueError,'Incomplete'):
            review.profile(path)
        with self.assertRaisesRegex(ValueError,'fresh'):
            review.profile(self.root,path)

    def test_F10_fixture_rejects_emulation_and_reused_proof(self):
        data={'devices':[]}
        for os in ('ios','android','desktop'):
            actors={}
            for actor in ('helia','hannaneh'):
                filename=os+actor
                actors[actor]=dict(coldMs=2111,controls=True,resume=True,offline=True,reducedMotion=True,
                                   capture=self.asset(filename,filename))
            data['devices'].append(dict(platform=os,model='parser fixture',os='test',physical=True,actors=actors))
        self.assertEqual(review.device_matrix(data,self.root),3)
        first=data['devices'][0]
        first['physical']=False
        with self.assertRaisesRegex(ValueError,'hardware'):
            review.device_matrix(data,self.root)
        first['physical']=True
        first['actors']['helia']['capture']=first['actors']['hannaneh']['capture']
        with self.assertRaisesRegex(ValueError,'Reused'):
            review.device_matrix(data,self.root)

    def test_F12_stale_evidence_and_incomplete_editor_run(self):
        meta={'candidate':'stale'}
        file=self.root/'review.json'
        file.write_text(json.dumps(meta))
        with self.assertRaisesRegex(ValueError,'another candidate'):
            review.check_release(self.root,'new',[])
        meta.update(candidate='new',engine='5.9.0',automation=self.asset('previous.json','{"tests":[],"failed":0}'))
        file.write_text(json.dumps(meta))
        with self.assertRaisesRegex(ValueError,'UE tests incomplete'):
            review.check_release(self.root,'new',[])
        (self.root/'previous.json').write_text('altered')
        with self.assertRaisesRegex(ValueError,'mismatched'):
            review.check_release(self.root,'new',[])


if __name__=='__main__':
    unittest.main()
