import argparse
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, digest, logical_frame, read_json
from check_helia_reference import GOLDEN, MANIFEST, POLICY, PROFILES, check_files, same
from check_helia_v169 import SEAL as PREVIOUS_SEAL, verify_motion as verify_atlas
from helia_motion_art import box

REVISION = '16.10'
SEAL = GOLDEN.with_name('helia-v1610.json')


def silhouette(frame, label):
    alpha = np.asarray(frame.getchannel('A'))
    components, _ = cv2.connectedComponents((alpha > 32).astype(np.uint8), connectivity=8)
    if components != 2:
        raise ValueError(f'{label} expected one connected silhouette, found {components - 1}')
    return box(frame)


def verify_motion(root, profile, expected, *, revision=REVISION):
    if profile == 'runner':
        same(expected, read_json(PREVIOUS_SEAL)['profiles']['runner'], 'unchanged Dino Run')
        return verify_atlas(root, profile, expected)
    verify_atlas(root, profile, expected, revision=revision)
    path = atlas_path(root, 'helia', 16, profile)
    atlas = read_json(path)
    cell = atlas['meta']['frameSize']['w']
    ground = round(cell * atlas['pivot']['y'])
    with Image.open(path.with_name(atlas['meta']['image'])) as source:
        sheet = source.convert('RGBA')
    for gait in ('walk', 'run', 'sprint'):
        for direction, route in atlas['animations'][gait]['framesByDirection'].items():
            label = f'{profile}/{gait}/{direction}'
            bounds = [silhouette(logical_frame(sheet, atlas['frames'][key], cell), f'{label}/{i}')
                      for i, key in enumerate(route)]
            for i, (x, y, right, bottom) in enumerate(bounds):
                if not (0 < x < right < cell and 0 < y < bottom <= ground):
                    raise ValueError(f'{label}/{i} clipping or ground penetration')
                if abs(y - bounds[i - 1][1]) > 3:
                    raise ValueError(f'{label}/{i} vertical discontinuity')
                if gait == 'walk' or i % 16 == 0:
                    same(bottom, ground, f'{label}/{i} planted sole')
            if gait != 'walk':
                for start in (0, 16):
                    same(any(b[3] < ground for b in bounds[start:start + 16]), True, label + ' flight')
            if direction in ('e', 'w'):
                same(atlas['sideViewAnimations'][gait]['framesByDirection'][direction], route, label + ' side')


def reference():
    record = read_json(SEAL)
    same(read_json(POLICY)['previousPracticeReference'], dict(character='helia', revision=REVISION,
         contract=read_json(CONTRACT)['id'], seal=SEAL.relative_to(ROOT).as_posix()), 'Practice policy')
    same(record['revision'], REVISION, 'Practice revision')
    same(record['artRevision'], REVISION, 'Practice art revision')
    same(record['character'], 'helia', 'Practice character')
    same(record['contractSha256'], digest(CONTRACT), 'motion contract')
    same(record['baselineSha256'], digest(GOLDEN), 'historical RC1')
    same(record['previousSha256'], digest(PREVIOUS_SEAL), '16.9 motion source')
    same(set(record['profiles']), set(PROFILES), 'profile coverage')
    return record


def verify_site(site, *, record=None, revision=REVISION):
    if record is None:
        record = reference()
    pack = site / 'assets/characters/helia'
    check_files(pack, record['practice'])
    same(read_json(pack / MANIFEST)['art_revision'], revision, 'Practice manifest')
    same(read_json(pack / MANIFEST)['runnerArtRevision'], '16.9', 'Dino Run version')
    same(read_json(site / 'release-version.json')['characterRevisions']['helia'], revision, 'Practice loader')
    for profile in PROFILES:
        if profile != 'desktop':
            verify_motion(pack, profile, record['profiles'][profile], revision=revision)
    for library, files in read_json(GOLDEN.with_name('helia-v167.json'))['combat'].items():
        check_files(site / 'assets/combat' / library / 'helia', files)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--site', required=True, type=Path)
    verify_site(parser.parse_args().site)
