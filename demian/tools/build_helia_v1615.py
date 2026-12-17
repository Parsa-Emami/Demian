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
from helia_v1614_motion import arena_clips, clips as action_clips
from helia_v1615_art import SHEET, idle, project
from helia_v1615_motion import IDLE, routes, sequence, slides

REVISION = '16.15'
ALIASES = {'breathe': 'idle', 'blink': 'idle', 'hop': 'jump', 'hover': 'jump'}


def animate(atlas, art, palette):
    runner = atlas['meta']['variant'] == 'runner'
    cell = atlas['meta']['frameSize']['w']
    poses = routes()
    changed = set()
    clips = atlas['animations']
    if runner:
        poses['dash'] = poses['dash'][::2]
        for state, peak in (('land', 2), ('hard-landing', 3)):
            frames = poses[state]
            poses[state] = frames[:peak] + list(sequence(frames[peak], poses['run'][0], len(frames) - peak))
        poses['slide'] = list(slides())
        poses['slide-enter'] = poses['slide'][:4]
        recovery = list(sequence(poses['slide'][0], poses['run'][0], 10))[1:]
        for state, first in zip(atlas['motion']['slideExitClips'], poses['slide'], strict=True):
            poses[state] = [first, *recovery]
    actions = action_clips(runner)
    for name in {*poses, *ALIASES, 'idle', 'ready', 'tiptoe'}:
        actions.pop(name, None)
    if not runner:
        arena = arena_clips()
        atlas['arenaAnimations'] = {
            'arena-' + name: dict(frames=[], framesByDirection={'e': [], 'w': []}, loop=False, fps=30)
            for name in arena
        }
        actions.update({'arena-' + name: route for name, route in arena.items()})
    for group in ('animations', 'sideViewAnimations', 'arenaAnimations'):
        for name, clip in atlas.get(group, {}).items():
            if name not in actions:
                continue
            samples = actions[name]
            if group == 'sideViewAnimations' and name == 'crouch':
                samples = samples[::2] + [samples[-1]]
            if group != 'arenaAnimations':
                same(len(samples), len(clip['frames']), name + ' timing')
            airborne = name in ('arena-vertical', 'arena-backward', 'arena-aerial')
            for direction in clip['framesByDirection']:
                keys = []
                for i, pose in enumerate(samples):
                    side = runner or (group == 'sideViewAnimations' and name == 'crouch')
                    key = (f'side_{name}_{direction}_v1615_{i:02d}' if side
                           else f'world_{direction}_{name}-v1615-{i:02d}')
                    if key not in art:
                        art[key] = project(direction, pose, cell, palette, airborne, runner, action=True)
                    keys.append(key)
                clip['framesByDirection'][direction] = keys
            clip['frames'] = clip['framesByDirection']['e']
            changed.add(name)
    for direction in clips['walk']['framesByDirection']:
        view = {'e': 'se', 'w': 'sw'}[direction] if runner else direction
        neutral = clips['idle']['framesByDirection'][direction]
        for i, name in enumerate(neutral):
            art[name] = idle(view, i, cell, palette)
        stored = {(IDLE, False): neutral[0]}
        for state, samples in poses.items():
            if state not in clips:
                continue
            keys = []
            airborne = state in ('takeoff', 'jump', 'fall')
            for i, pose in enumerate(samples):
                identity = pose, airborne
                if identity not in stored:
                    key = (f'side_{state}_{direction}_v1615_{i:02d}' if runner
                           else f'world_{direction}_{state}-v1615-{i:02d}')
                    art[key] = project(direction, pose, cell, palette, airborne, runner)
                    stored[identity] = key
                keys.append(stored[identity])
            same(len(keys), len(clips[state]['frames']), state + ' timing')
            assign(clips[state], direction, keys)
        for target, original in ALIASES.items():
            assign(clips[target], direction, clips[original]['framesByDirection'][direction])
        assign(clips['tiptoe'], direction, clips['walk']['framesByDirection'][direction][::2])
        if runner:
            start = clips['run-start']['framesByDirection'][direction]
            assign(clips['ready'], direction, start[:4])
        else:
            assign(clips['ready'], direction, neutral)
        changed.update({'idle', 'ready', 'tiptoe', *ALIASES, *poses})
        for name, clip in atlas.get('sideViewAnimations', {}).items():
            if name not in actions and name in changed and direction in clip['framesByDirection']:
                route = clips[name]['framesByDirection'][direction]
                same(len(route), len(clip['frames']), 'side ' + name)
                assign(clip, direction, route)
    return changed


def upgrade_profile(output, profile):
    path = atlas_path(output, 'helia', 16, profile)
    atlas, previous = read_json(path), read_json(path)
    meta = atlas['meta']
    meta['referenceSha256'] = digest(SHEET)
    texture = path.with_name(meta['image'])
    with Image.open(texture) as source:
        baseline = unpack(atlas, source.convert('RGBA'))
        art = baseline.copy()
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
            data['display_name'] = 'Helia V16.15 / هلیا'
        if path.name == 'helia_identity_contract_v16.json':
            data.update(heightCm=164, capabilities=[*data['capabilities'], 'arena'],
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
            data['arena'] = {name: len(samples) for name, samples in arena_clips().items()}
            data['provenance'].update(motionSourceRevision='16.13', worldReference=reference,
                runnerReference=reference, runnerMotionSourceRevision='16.13',
                refinement='Sheet crops, planted strides, continuous sleeves and trouser folds',
                generators={name: digest(Path(__file__).with_name(name)) for name in (
                    'stride_cycle.py', 'helia_v1614_motion.py', 'helia_v1615_motion.py', 'helia_v1615_art.py', 'build_helia_v1615.py')})
        write(path, data, compact=path.name in ('helia_qa_status_v16.json', 'helia_animation_manifest_v16.json'))
    idle('s', 0, 224, None).save(output / 'helia-preview-v16.png', optimize=True)


def upgrade(output):
    check_files(output, read_json(PREVIOUS_SEAL)['pack'])
    with ProcessPoolExecutor(max_workers=3) as pool:
        results = dict(zip(PROFILES, pool.map(partial(upgrade_profile, output), PROFILES), strict=True))
    manifests(output, results)


def build(output):
    from check_helia_v1615 import reference, verify_motion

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
