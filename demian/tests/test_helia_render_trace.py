import math
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from analyze_helia_render_trace import transform, analyze, RUNNER_HEIGHT, CONTRACT

class HeliaRenderTraceTest(unittest.TestCase):
    def test_world_transform(self):
        self.assertEqual(transform([2,0,0,2,10,-4],[3,5]),[16,6])
    def test_affine_transform_retains_both_axes(self):
        self.assertEqual(transform([0,2,-2,0,5,7],[3,4]),[-3,13])
    def test_mismatched_exact_build_rejected(self):
        with self.assertRaisesRegex(ValueError,'differ'):
            analyze({'sourceCommit':'a'},{'sourceCommit':'b'},Path('.'))
    def test_contract_and_runner_units_not_confused(self):
        self.assertEqual(RUNNER_HEIGHT,58)
        self.assertEqual(CONTRACT['geometry']['display']['worldHeight'],3.75)
if __name__=='__main__':
    unittest.main()
