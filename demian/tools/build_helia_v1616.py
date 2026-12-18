import argparse
import os
import shutil
import subprocess
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path

import numpy as np
from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, audit_atlas, digest, read_json
from build_helia_v16 import write
from build_helia_v164 import repack, unpack
from build_helia_v169 import LIMITS, measure
from build_helia_v1613 import build as restore
from check_helia_reference import MANIFEST, PROFILES, check_files, same
from check_helia_v1613 import SEAL as PREVIOUS_SEAL
from helia_v169_motion import assign
from helia_v1616_art import SHEET, TURNAROUND, project
from helia_v1616_motion import REST, SUPPORT, arena, routes

REVISION = '16.16'


def animate(atlas, art, palette):
    runner = atlas['meta']['variant'] == 'runner'
    cell = atlas['meta']['frameSize']['w']
    poses = routes(runner, atlas['motion'].get('slideExitClips', ()))
    if not runner:
        atlas['arenaAnimations'] = {
            'arena-' + name: dict(frames=[''] * len(path), framesByDirection={'e': [], 'w': []},
                                 loop=False, fps=30) for name, path in arena().items()
        }
    atlas['meta']['clipContract'] = 'demian-motion-v1'
    atlas['meta']['turnaroundSha256'] = digest(TURNAROUND)
    stored = {}
    changed = set()
    for group in ('animations', 'sideViewAnimations', 'arenaAnimations'):
        for name, clip in atlas.get(group, {}).items():
            samples = poses[name]
            side = group == 'sideViewAnimations'
            if side and name == 'crouch':
                samples = samples[::2] + [samples[-1]]
            same(len(samples), len(clip['frames']), name + ' timing')
            airborne = name in ('takeoff', 'jump', 'fall', 'hop', 'hover', 'arena-vertical', 'arena-backward', 'arena-aerial')
            if name in SUPPORT:
                end = SUPPORT[name][0]
                clip['contactEvents'] = [
                    dict(frame=i, foot=foot, through=i + end) for i, foot in ((0, 'a'), (16, 'b'))
                ]
            for direction in clip['framesByDirection']:
                keys = []
                for i, pose in enumerate(samples):
                    joy = name in ('win', 'celebrate', 'record-break') and i >= len(samples) // 2
                    identity = direction, pose, airborne, joy
                    if identity not in stored:
                        key = (f'side_{name}_{direction}_v1616_{i:02d}' if runner or (side and name == 'crouch')
                               else f'world_{direction}_{name}-v1616-{i:02d}')
                        art[key] = project(direction, pose, cell, palette, airborne, runner, joy)
                        stored[identity] = key
                    keys.append(stored[identity])
                assign(clip, direction, keys)
            if group == 'arenaAnimations':
                clip['fps'] = 30
            changed.add(name)
    return changed


def motion_clips(output, reference):
    result = {}
    for mode, profile, group in [('world', 'mobile', 'animations'), ('runner', 'runner', 'animations'),
                                 ('sideView', 'mobile', 'sideViewAnimations'), ('arena', 'mobile', 'arenaAnimations')]:
        atlas = read_json(atlas_path(output, 'helia', 16, profile))
        result[mode] = {}
        for state, clip in atlas[group].items():
            gait = state in SUPPORT
            count = len(clip['frames'])
            result[mode][state] = dict(state=state, stance='combat' if mode == 'arena' else 'neutral',
                directionSet=list(clip['framesByDirection']), phaseCurve=[0, count if clip['loop'] else count - 1],
                contactEvents=clip.get('contactEvents', []),
                rootCurve=[0, SUPPORT[state][1] if gait else 0], poseTags=[mode, 'stride' if gait else state],
                gameplayEvents=[], cancelWindows=[], authority='simulation',
                mirrorPolicy='anatomical-side-preserved', pivotProfile=atlas['pivot'], sourceSha256=reference)
    return result


def upgrade_profile(output, profile):
    path = atlas_path(output, 'helia', 16, profile)
    atlas, previous = read_json(path), read_json(path)
    meta = atlas['meta']
    meta['referenceSha256'] = digest(SHEET)
    texture = path.with_name(meta['image'])
    with Image.open(texture) as source:
        baseline = unpack(atlas, source.convert('RGBA'))
        art = {}
        palette = None
        if profile != 'runner':
            source.apply_transparency()
            colors = np.array(source.getpalette('RGBA'), dtype=np.uint8).reshape(-1, 4)
            palette = colors[colors[:, 3] > 32]
        changed = animate(atlas, art, palette)
        repack(atlas, art, source, path, revision=REVISION, profile_limits=LIMITS)
    report = audit_atlas(path, read_json(CONTRACT), 'helia', REVISION, profile)
    if report['issues']:
        raise ValueError((profile, report['issues'][:10]))
    with Image.open(texture) as source:
        decoded = unpack(atlas, source.convert('RGBA'))
    print(REVISION, profile, meta['decodedBytes'], meta['packedPhysicalFrameCount'], flush=True)
    return dict(atlas=path.relative_to(output).as_posix(), cell=meta['frameSize']['w'],
                decodedBytes=meta['decodedBytes'], baselineDecodedBytes=previous['meta']['decodedBytes'],
                imageSha256=meta['imageRevision'], **measure(atlas, decoded, previous, baseline, redrawn=changed))


def manifests(output, profiles):
    reference = dict(path='demian/' + SHEET.relative_to(ROOT).as_posix(), sha256=digest(SHEET))
    for path in (output / 'manifests').glob('*.json'):
        data = read_json(path)
        same(data['art_revision'], '16.13', path.name + ' source')
        data.update(art_revision=REVISION, baselineArtRevision='16.13', runnerArtRevision=REVISION)
        if path == output / MANIFEST:
            data['display_name'] = 'Helia V16.16 / هلیا'
        if path.name == 'helia_identity_contract_v16.json':
            data.update(turnaround_sha256=digest(TURNAROUND),
                        turnaround='demian/' + TURNAROUND.relative_to(ROOT).as_posix(),
                        role='all-rounder', traits=['focus', 'agility', 'strategy'], special='momentum-boost',
                        attachments=[], heightCm=164, capabilities=[*data['capabilities'], 'arena'],
                        baseline_reference_sha256=data['reference_sha256'], reference_sha256=reference['sha256'],
                        worldReference=reference, runnerReference=reference)
        if path.name == 'helia_qa_status_v16.json':
            data.update(atlases=profiles, motionSourceRevision='16.13', reference_sha256=reference['sha256'])
        if path.name == 'helia_animation_manifest_v16.json':
            for mode, profile, group in [('world', 'mobile', 'animations'), ('sideView', 'mobile', 'sideViewAnimations'),
                                         ('runner', 'runner', 'animations')]:
                for state, row in data['clips'][mode].items():
                    stats = profiles[profile]['clips'][group + ':' + state]
                    row.update(exposures=stats['e']['exposures'],
                               decodedPoses={d: item['decodedPoses'] for d, item in stats.items()})
            data['arena'] = {name: len(samples) for name, samples in arena().items()}
            data['motionClips'] = motion_clips(output, digest(TURNAROUND))
            data['provenance'].update(motionSourceRevision='16.13', worldReference=reference,
                runnerReference=reference, runnerMotionSourceRevision='16.13',
                refinement='Unified two-link rig, five head angles, victory face, distance-locked contacts',
                generators={name: digest(Path(__file__).with_name(name)) for name in (
                    'stride_cycle.py', 'helia_v1610_motion.py', 'helia_v1615_art.py', 'helia_v1616_motion.py',
                    'helia_v1616_art.py', 'build_helia_v1616.py')})
        write(path, data, compact=path.name in ('helia_qa_status_v16.json', 'helia_animation_manifest_v16.json'))
    project('se', REST, 224, None).save(output / 'helia-preview-v16.png', optimize=True)


def upgrade(output):
    check_files(output, read_json(PREVIOUS_SEAL)['pack'])
    with ProcessPoolExecutor(max_workers=3) as pool:
        results = dict(zip(PROFILES, pool.map(partial(upgrade_profile, output), PROFILES), strict=True))
    manifests(output, results)


def build(output):
    from check_helia_v1616 import reference, verify_motion

    record = reference()
    cache = os.getenv('DEMIAN_HELIA_1613_PACK')
    if cache:
        check_files(Path(cache), read_json(PREVIOUS_SEAL)['pack'])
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
