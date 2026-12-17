import argparse
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, audit_atlas, digest, logical_frame, read_json
from check_helia_reference import GOLDEN, MANIFEST, POLICY, PROFILES, check_files, same
from check_helia_v168 import motion_hash, pixel_hash
from check_helia_v169 import runner_stride_hash, verify_slide
from check_helia_v1610 import silhouette, verify_motion as verify_world
from check_helia_v1613 import SEAL as PREVIOUS_SEAL, SHEET

REVISION = '16.14'
SEAL = GOLDEN.with_name('helia-v1614.json')


def verify_identity(atlas, sheet):
    cell = atlas['meta']['frameSize']['w']
    def decode(name):
        return logical_frame(sheet, atlas['frames'][name], cell)
    checked = set()
    for d, idle in atlas['animations']['idle']['framesByDirection'].items():
        neutral = decode(idle[0])
        x, y, right, _ = neutral.getbbox()
        middle = (x + right) // 2
        half = round(.066 * cell)
        patch = np.asarray(neutral)[y + round(.105 * cell):y + round(.19 * cell), middle - half:middle + half]
        for group in ('animations', 'sideViewAnimations', 'arenaAnimations'):
            for clip in atlas.get(group, {}).values():
                for key in clip['framesByDirection'].get(d, []):
                    if key in checked:
                        continue
                    frame = decode(key)
                    left, top, end, bottom = silhouette(frame, key)
                    if not (0 < left < end < cell and 0 < top < bottom <= round(.94 * cell)):
                        raise ValueError(f'{key}: clipped body or ground penetration')
                    pixels = np.asarray(frame)
                    _, _, (u, v), _ = cv2.minMaxLoc(cv2.matchTemplate(pixels, patch, cv2.TM_SQDIFF))
                    if not np.array_equal(patch, pixels[v:v + patch.shape[0], u:u + patch.shape[1]]):
                        raise ValueError(f'{key}: changed directional head pixels')
                    checked.add(key)
    same(set(atlas['frames']), checked, 'all poses covered')
    return len(checked)


def verify_motion(root, profile, expected):
    path = atlas_path(root, 'helia', 16, profile)
    atlas = read_json(path)
    texture = path.with_name(atlas['meta']['image'])
    if profile != 'runner':
        verify_world(root, profile, expected, revision=REVISION)
        same(set(atlas['arenaAnimations']), {'arena-' + name for name in (
            'guard', 'recoil', 'jab', 'cross', 'power', 'aerial', 'vertical', 'backward')}, 'arena actions')
    else:
        same(atlas['motion']['phaseAwareGaitTransitions'], True, 'Runner stride handoff')
        same(motion_hash(atlas), expected['motionSha256'], 'Runner 16.14 poses, trim and timing')
        same(pixel_hash(texture), expected['rgbaSha256'], 'Runner RGBA')
    report = audit_atlas(path, read_json(CONTRACT), 'helia', REVISION, profile, expected)
    same(report['issues'], [], profile + ' animation contract')
    with Image.open(texture) as image:
        sheet = image.convert('RGBA')
    if profile == 'runner':
        same(runner_stride_hash(atlas, sheet), expected['strideSha256'], 'Runner foot contacts')
        verify_slide(atlas, sheet)
    count = verify_identity(atlas, sheet)
    print(profile, count, 'connected frames with unchanged head detail')


def reference():
    record = read_json(SEAL)
    same(read_json(POLICY)['practiceGoldenReference'], dict(character='helia', revision=REVISION,
         contract=read_json(CONTRACT)['id'], seal=SEAL.relative_to(ROOT).as_posix()), 'Practice policy')
    same(record['revision'], REVISION, 'Practice revision')
    same(record['artRevision'], REVISION, 'Practice art revision')
    same(record['character'], 'helia', 'Practice character')
    same(record['contractSha256'], digest(CONTRACT), 'motion contract')
    same(record['baselineSha256'], digest(GOLDEN), 'historical RC1')
    same(record['previousSha256'], digest(PREVIOUS_SEAL), '16.13 motion source')
    same(set(record['profiles']), set(PROFILES), 'profile coverage')
    same(record['referenceSha256'], digest(SHEET), 'Helia character sheet')
    return record


def verify_site(site):
    record = reference()
    pack = site / 'assets/characters/helia'
    check_files(pack, record['practice'])
    manifest = read_json(pack / MANIFEST)
    same(manifest['art_revision'], REVISION, 'Practice manifest')
    same(manifest['runnerArtRevision'], REVISION, 'Runner version')
    same(read_json(site / 'release-version.json')['characterRevisions']['helia'], REVISION, 'Practice loader')
    for profile in PROFILES:
        if profile != 'desktop':
            verify_motion(pack, profile, record['profiles'][profile])
    for library, files in read_json(GOLDEN.with_name('helia-v167.json'))['combat'].items():
        check_files(site / 'assets/combat' / library / 'helia', files)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--site', required=True, type=Path)
    verify_site(parser.parse_args().site)
