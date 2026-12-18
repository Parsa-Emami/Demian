import argparse
from pathlib import Path
from statistics import median

import numpy as np
from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, digest, read_json
from build_helia_v164 import unpack, visible_signature
from build_helia_v1618 import GAITS, PET, REVISION, SHEET, TEMPLATE, project, read_lift, world_poses
from check_helia_reference import GOLDEN, POLICY, PROFILES, same
from check_helia_v1610 import silhouette
from check_helia_v1617 import SEAL as PRIOR, verify_export, verify_motion as verify_world

SEAL = GOLDEN.with_name('helia-v1618.json')


def verify_motion(root, profile, expected):
    verify_world(root, profile, expected, revision=REVISION)
    if profile == 'runner':
        return
    atlas = read_json(atlas_path(root, 'helia', 16, profile))
    cell = atlas['meta']['frameSize']['w']
    poses = world_poses(read_lift(root))
    with Image.open(root / atlas['meta']['image']) as texture:
        frames = unpack(atlas, texture.convert('RGBA'))
        texture.apply_transparency()
        colors = np.array(texture.getpalette('RGBA'), dtype=np.uint8).reshape(-1, 4)
        palette = colors[colors[:, 3] > 32]
    canonical = cell * atlas['render']['referenceBodyHeightRatio']
    for direction, route in atlas['animations']['idle']['framesByDirection'].items():
        bounds = [silhouette(frames[key], key) for key in route]
        ratio = median(bottom - y for _, y, _, bottom in bounds) / canonical
        if not .95 <= ratio <= 1.05:
            raise ValueError(f'{profile}/{direction}: standing height ratio {ratio}')
    for gait in GAITS:
        for direction, route in atlas['animations'][gait]['framesByDirection'].items():
            for sample, key in zip(poses[gait], route, strict=True):
                target = project(direction, sample, cell, palette, False)
                same(visible_signature(frames[key]), visible_signature(target), profile + '/' + key)


def reference():
    record = read_json(SEAL)
    policy = read_json(POLICY)
    same(policy['worldLocomotion']['runnerReference'], '16.9', 'Runner reference')
    same(policy['practiceGoldenReference'], dict(character='helia', revision=REVISION,
         contract=read_json(CONTRACT)['id'], seal=SEAL.relative_to(ROOT).as_posix()), 'Practice policy')
    same(record['character'], 'helia', 'Practice character')
    same(record['revision'], REVISION, 'Practice revision')
    same(record['artRevision'], REVISION, 'Practice art revision')
    same(record['contractSha256'], digest(CONTRACT), 'motion contract')
    same(record['baselineSha256'], digest(GOLDEN), 'historical RC1')
    same(record['previousSha256'], digest(TEMPLATE), '16.9 reference')
    same(record['rollbackSha256'], digest(PRIOR), '16.17 rollback')
    same(record['referenceSha256'], digest(SHEET), 'sheet')
    same(record['rabbitSha256'], digest(PET), 'companion strip')
    same(set(record['profiles']), set(PROFILES), 'profile coverage')
    return record


def verify_site(site):
    verify_export(site, reference(), REVISION, verify_motion)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--site', required=True, type=Path)
    verify_site(parser.parse_args().site)
