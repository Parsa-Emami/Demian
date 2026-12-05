import json
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from audit_playable_human_animation import audit_atlas, digest, frame_fingerprint, logical_frame


class PlayableHumanAnimationTest(unittest.TestCase):
    def test_transparent_rgb_does_not_create_distinct_poses(self):
        first = Image.new('RGBA', (2, 2))
        first.putpixel((1, 1), (3, 6, 9, 255))
        second = first.copy()
        second.putpixel((0, 0), (201, 72, 8, 0))
        self.assertEqual(frame_fingerprint(first), frame_fingerprint(second))

    def test_trim_matches_the_untrimmed_render_and_rejects_outside_offsets(self):
        sheet = Image.new('RGBA', (1, 1), (3, 6, 9, 255))
        frame = {'x': 0, 'y': 0, 'w': 1, 'h': 1, 'trim': {'x': 2, 'y': 1, 'w': 4, 'h': 4}}
        full = Image.new('RGBA', (4, 4))
        full.putpixel((2, 1), sheet.getpixel((0, 0)))
        self.assertEqual(logical_frame(sheet, frame, 4).tobytes(), full.tobytes())
        frame['trim']['x'] = 4
        with self.assertRaisesRegex(ValueError, 'outside'):
            logical_frame(sheet, frame, 4)

    def test_in_bounds_trim_shift_breaks_the_reviewed_seal(self):
        geometry = {'pivot': {'x': .5, 'y': .94}, 'display': {'worldHeight': 3.75},
                    'render': {'lockBodyScale': True}, 'motion': {'diagonalScale': 1}}
        contract = {'id': 'fixtures-v1', 'geometry': {**geometry, 'profileCells': {'lite': 4}},
                    'world': {'directions': ['s'], 'minimumDistinctFrames': {'idle': 1},
                              'phaseMappedGaits': []}}
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            path = root / 'atlas.json'
            sheet = Image.new('RGBA', (2, 2))
            sheet.putpixel((0, 0), (7, 13, 17, 255))
            sheet.save(root / 'atlas.png')
            image_hash = digest(root / 'atlas.png')
            atlas = {**geometry, 'meta': {
                'slug': 'fixture', 'variant': 'lite', 'artRevision': '1',
                'animationContract': contract['id'], 'frameSize': {'w': 4, 'h': 4},
                'image': 'atlas.png', 'imageRevision': image_hash, 'size': {'w': 2, 'h': 2}, 'decodedBytes': 16,
            }, 'frames': {'neutral': {'x': 0, 'y': 0, 'w': 1, 'h': 1, 'trim': {'x': 2, 'y': 3, 'w': 4, 'h': 4}}},
                'animations': {'idle': {'framesByDirection': {'s': ['neutral']}, 'frames': ['neutral']}}}
            path.write_text(json.dumps(atlas), encoding='utf-8')
            seal = {'atlasSha256': digest(path), 'imageSha256': image_hash}
            self.assertEqual(audit_atlas(path, contract, 'fixture', '1', 'lite', seal)['status'], 'PASS')

            atlas['frames']['neutral']['trim']['x'] = 1
            path.write_text(json.dumps(atlas), encoding='utf-8')
            result = audit_atlas(path, contract, 'fixture', '1', 'lite', seal)
            self.assertEqual(result['status'], 'FAIL')
            self.assertEqual([issue['criterion'] for issue in result['issues']], ['sealed atlasSha256'])


if __name__ == '__main__':
    unittest.main()
