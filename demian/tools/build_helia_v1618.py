import argparse
import os
import shutil
import subprocess
from concurrent.futures import ProcessPoolExecutor
from dataclasses import replace
from functools import partial
from math import tanh
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, audit_atlas, digest, read_json
from build_helia_v16 import write
from build_helia_v164 import repack, unpack
from build_helia_v169 import LIMITS, build as restore, measure
from build_helia_v1617 import PET, SHEET, TEMPLATE, manifests
from check_helia_reference import MANIFEST, PROFILES, check_files, same
from helia_v1617_motion import (AIR, GAITS, MIRRORS, arena_clips, choreography, clean_raster, draw,
                                 finish, runner_lift, sequence, travel)

REVISION = '16.18'
WORLD_PADDING = 4


def project(direction, pose, cell, palette, airborne):
    source = ImageOps.expand(draw(direction, pose), border=WORLD_PADDING)
    result = clean_raster(source, cell)
    lift = 0 if airborne else round(min(step.clearance for step in pose.legs) * cell / 160)
    frame = finish(result, palette, lift)
    return ImageOps.mirror(frame) if direction in MIRRORS else frame


def world_poses(lift):
    poses = choreography(False)
    for i, pose in enumerate(poses['sprint']):
        legs = tuple(replace(step, clearance=step.clearance + 1.15)
                     if (i + side * 16) % 32 == 28 else step for side, step in enumerate(pose.legs))
        poses['sprint'][i] = replace(pose, legs=legs)
    travel(poses, lift)
    for gait in GAITS:
        landing = poses['land-' + gait]
        landing[2:] = sequence(landing[2], poses[gait][0], len(landing) - 2)
    for name, samples in poses.items():
        if name.startswith('arena-'):
            continue
        for i, pose in enumerate(samples):
            if any(step.flexion > 84 for step in pose.legs):
                legs = tuple(replace(s, flexion=84 + 16 * tanh((s.flexion - 84) / 16))
                             if s.flexion > 84 else s for s in pose.legs)
                samples[i] = replace(pose, legs=legs)
    return poses


def animate(atlas, palette, poses):
    cell = atlas['meta']['frameSize']['w']
    clips = atlas['animations']
    atlas['arenaAnimations'] = {
        'arena-' + name: dict(frames=[], framesByDirection={'e': [], 'w': []}, loop=False, fps=30)
        for name in arena_clips()
    }
    art, stored = {}, {}
    for group in (clips, atlas['arenaAnimations']):
        for name, clip in group.items():
            samples = poses[name]
            if group is clips:
                same(len(samples), len(clip['frames']), name + ' duration')
            for d in clip['framesByDirection']:
                keys = []
                for i, pose in enumerate(samples):
                    key = f'world_{d}_{name}-v1618-{i:02d}'
                    identity = (d, pose, name in AIR)
                    if identity not in stored:
                        stored[identity] = project(d, pose, cell, palette, name in AIR)
                    art[key] = stored[identity]
                    keys.append(key)
                if name.startswith('land-'):
                    keys[-1] = clips[name[5:]]['framesByDirection'][d][0]
                clip['framesByDirection'][d] = keys
            clip['frames'] = clip['framesByDirection']['e']
    for name, clip in atlas['sideViewAnimations'].items():
        for d in clip['framesByDirection']:
            route = clips[name]['framesByDirection'][d]
            keys = route[::2] + [route[-1]] if name == 'crouch' else route
            same(len(keys), len(clip['frames']), name + ' side-view duration')
            clip['framesByDirection'][d] = keys
        clip['frames'] = clip['framesByDirection']['e']
    return art


def upgrade_profile(output, lift, profile):
    path = atlas_path(output, 'helia', 16, profile)
    atlas, previous = read_json(path), read_json(path)
    meta = atlas['meta']
    meta.update(referenceSha256=digest(SHEET), motionSourceRevision='16.9')
    texture = path.with_name(meta['image'])
    with Image.open(texture) as source:
        baseline = unpack(atlas, source.convert('RGBA'))
        source.apply_transparency()
        colors = np.array(source.getpalette('RGBA'), dtype=np.uint8).reshape(-1, 4)
        art = animate(atlas, colors[colors[:, 3] > 32], world_poses(lift))
        repack(atlas, art, source, path, revision=REVISION, profile_limits=LIMITS)
    report = audit_atlas(path, read_json(CONTRACT), 'helia', REVISION, profile)
    if report['issues']:
        raise ValueError((profile, report['issues'][:10]))
    with Image.open(texture) as source:
        decoded = unpack(atlas, source.convert('RGBA'))
    print(REVISION, profile, meta['decodedBytes'], meta['packedPhysicalFrameCount'], flush=True)
    return dict(atlas=path.relative_to(output).as_posix(), cell=meta['frameSize']['w'],
                decodedBytes=meta['decodedBytes'], baselineDecodedBytes=previous['meta']['decodedBytes'],
                imageSha256=meta['imageRevision'],
                **measure(atlas, decoded, previous, baseline, redrawn=set(atlas['animations'])))


def read_lift(output):
    runner = read_json(atlas_path(output, 'helia', 16, 'runner'))
    with Image.open(output / 'dino-run-v16' / runner['meta']['image']) as texture:
        return runner_lift(runner, unpack(runner, texture.convert('RGBA')))


def upgrade(output):
    check_files(output, read_json(TEMPLATE)['pack'])
    profiles = [name for name in PROFILES if name != 'runner']
    lift = read_lift(output)
    with ProcessPoolExecutor(max_workers=3) as pool:
        results = dict(zip(profiles, pool.map(partial(upgrade_profile, output, lift), profiles), strict=True))
    results['runner'] = read_json(output / 'manifests/helia_qa_status_v16.json')['atlases']['runner']
    manifests(output, results)
    for path in (output / 'manifests').glob('*.json'):
        data = read_json(path)
        data['art_revision'] = REVISION
        if path == output / MANIFEST:
            data['display_name'] = f'Helia V{REVISION} / هلیا'
        if path.name == 'helia_animation_manifest_v16.json':
            data['provenance']['generators'][Path(__file__).name] = digest(Path(__file__))
            data['provenance']['refinement'] = 'One eight-way pose sequence per gait with the original 16.9 Runner'
        write(path, data, compact=path.name in ('helia_qa_status_v16.json', 'helia_animation_manifest_v16.json'))


def build(output):
    from check_helia_v1618 import reference, verify_motion

    record = reference()
    cache = os.getenv('DEMIAN_HELIA_169_PACK')
    finished = os.getenv('DEMIAN_HELIA_1618_PACK')
    if finished:
        check_files(Path(finished), record['pack'])
        shutil.copytree(finished, output, dirs_exist_ok=True)
    else:
        if cache:
            shutil.copytree(cache, output, dirs_exist_ok=True)
        else:
            restore(output)
        upgrade(output)
    check_files(output, record['pack'])
    for profile in PROFILES:
        verify_motion(output, profile, record['profiles'][profile])
    subprocess.run(['node', 'tools/qa/helia_motion.mjs', str(output.resolve()), 'helia', '', REVISION],
                   cwd=ROOT, check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path)
    build(parser.parse_args().out)
