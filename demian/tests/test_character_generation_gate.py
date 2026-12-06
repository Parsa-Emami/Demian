import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from enforce_character_generation import affected, signature, check_acceptance, checked_path

class CharacterGenerationGateTest(unittest.TestCase):
    def setUp(self):
        self.old = {'slug': 'legacy', 'packVersion': 14}
        self.policy = {'legacyRegistry': {'legacy': signature(self.old)}, 'reference': {},
                       'requiredAcceptance': ['androidPhysical']}
    def test_unchanged_legacy_is_not_certified(self):
        self.assertEqual(affected({'legacy': self.old}, {'legacy': self.old}, ['README.md'], self.policy), set())
    def test_new_and_rebuilt_registrations(self):
        new = {'slug': 'new', 'packVersion': 16}
        self.assertEqual(affected({'legacy': self.old, 'new': new}, {'legacy': self.old}, [], self.policy), {'new'})
        changed = {**self.old, 'packVersion': 16}
        self.assertEqual(affected({'legacy': changed}, {'legacy': self.old}, [], self.policy), {'legacy'})
    def test_asset_change_requires_migration(self):
        self.assertEqual(affected({'legacy': self.old}, {'legacy': self.old},
            ['demian/public/assets/characters/legacy/legacy-atlas-v14-mobile.json'], self.policy), {'legacy'})
    def test_no_approval_without_evidence(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                check_acceptance(Path(tmp), {'status': 'accepted', 'reference': {}}, self.policy, {})
            with self.assertRaises(ValueError):
                checked_path(Path(tmp), '../outside')
    def test_emulation_cannot_be_physical_acceptance(self):
        with tempfile.TemporaryDirectory() as tmp:
            import hashlib
            p=Path(tmp)/'evidence.json'; p.write_text('{}')
            row={'status':'PASS','reviewer':'reviewer','sourceCommit':'a'*40,'releaseId':'b'*16,
                 'evidence':'evidence.json','sha256':hashlib.sha256(p.read_bytes()).hexdigest(),
                 'physical':False,'model':'emulator','os':'Android','browser':'Chromium'}
            record={'status':'accepted','reference':{},'sourceCommit':'a'*40,'releaseId':'b'*16,
                    'profiles':{},'gates':{'androidPhysical':row}}
            with self.assertRaisesRegex(ValueError, 'physical device'):
                check_acceptance(Path(tmp),record,self.policy,{})

if __name__ == '__main__':
    unittest.main()
