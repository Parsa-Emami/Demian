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
from check_helia_v1613 import SEAL as TEMPLATE
from helia_v1616_art import AIR, IDLE, SHEET, arena_clips, choreography, project

REVISION = '16.16'
PET = ROOT / 'resources/js/game/characters/helia-rabbit.png'


def animate(atlas, palette):
    runner = atlas['meta']['variant'] == 'runner'
    cell = atlas['meta']['frameSize']['w']
    poses = choreography(runner)
    if not runner:
        atlas['arenaAnimations'] = {
            'arena-' + name: dict(frames=[], framesByDirection={'e': [], 'w': []}, loop=False, fps=30)
            for name in arena_clips()
        }
    art, stored = {}, {}
    for group in ('animations', 'sideViewAnimations', 'arenaAnimations'):
        for name, clip in atlas.get(group, {}).items():
            samples = poses[name]
            if group == 'sideViewAnimations' and name == 'crouch':
                samples = samples[::2] + [samples[-1]]
            if group != 'arenaAnimations':
                same(len(samples), len(clip['frames']), name + ' timing')
            for direction in clip['framesByDirection']:
                keys = []
                for i, pose in enumerate(samples):
                    identity = (direction, pose, name in AIR)
                    if identity not in stored:
                        key = (f'side_{name}_{direction}_v1616_{i:02d}' if runner
                               else f'world_{direction}_{name}-v1616-{i:02d}')
                        stored[identity] = key
                        art[key] = project(direction, pose, cell, palette, name in AIR, runner)
                    keys.append(stored[identity])
                clip['framesByDirection'][direction] = keys
            clip['frames'] = clip['framesByDirection']['e']
    return art


def upgrade_profile(output, profile):
    path = atlas_path(output, 'helia', 16, profile)
    atlas, previous = read_json(path), read_json(path)
    meta = atlas['meta']
    meta.update(referenceSha256=digest(SHEET), sourceKeyPoseCount=5)
    texture = path.with_name(meta['image'])
    with Image.open(texture) as source:
        baseline = unpack(atlas, source.convert('RGBA'))
        palette = None
        if profile != 'runner':
            source.apply_transparency()
            colors = np.array(source.getpalette('RGBA'), dtype=np.uint8).reshape(-1, 4)
            palette = colors[colors[:, 3] > 32]
        art = animate(atlas, palette)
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


def manifests(output, profiles):
    reference = dict(path='demian/' + SHEET.relative_to(ROOT).as_posix(), sha256=digest(SHEET))
    for path in (output / 'manifests').glob('*.json'):
        data = read_json(path)
        same(data['art_revision'], '16.13', path.name + ' template')
        data.update(art_revision=REVISION, baselineArtRevision='16.13', runnerArtRevision=REVISION)
        if path == output / MANIFEST:
            data['display_name'] = 'Helia V16.16 / هلیا'
        if path.name == 'helia_identity_contract_v16.json':
            data.update(heightCm=164, capabilities=[*data['capabilities'], 'arena', 'companion', 'moonstep'],
                        baseline_reference_sha256=data['reference_sha256'], reference_sha256=reference['sha256'],
                        source=reference['path'], turnaround_sha256=reference['sha256'],
                        worldReference=reference, runnerReference=reference,
                        attachments=[dict(id='watch', socket='wrist.left', mirror='preserve-anatomy'),
                                     dict(id='rabbit', socket='ground', collision=False, sha256=digest(PET))])
        if path.name == 'helia_qa_status_v16.json':
            data.update(atlases=profiles, motionSourceRevision=REVISION, reference_sha256=reference['sha256'])
        if path.name == 'helia_animation_manifest_v16.json':
            for mode, profile, group in [('world', 'mobile', 'animations'), ('sideView', 'mobile', 'sideViewAnimations'),
                                         ('runner', 'runner', 'animations')]:
                for state, row in data['clips'][mode].items():
                    stats = profiles[profile]['clips'][group + ':' + state]
                    row.update(exposures=stats['e']['exposures'],
                               decodedPoses={d: item['decodedPoses'] for d, item in stats.items()})
            data['arena'] = {name: len(samples) for name, samples in arena_clips().items()}
            data['provenance'].update(motionSourceRevision=REVISION, worldReference=reference,
                runnerReference=reference, runnerMotionSourceRevision=REVISION,
                refinement='Five-view rig, anatomical watch, contact-preserving gait and independent slide exits',
                generators={name: digest(Path(__file__).with_name(name)) for name in (
                    'stride_cycle.py', 'helia_v1614_motion.py', 'helia_v1615_motion.py', 'helia_v1615_art.py',
                    'helia_v1616_art.py', 'build_helia_v1616.py')})
        write(path, data, compact=path.name in ('helia_qa_status_v16.json', 'helia_animation_manifest_v16.json'))
    project('s', IDLE, 224, None).save(output / 'helia-preview-v16.png', optimize=True)


def upgrade(output):
    check_files(output, read_json(TEMPLATE)['pack'])
    with ProcessPoolExecutor(max_workers=3) as pool:
        results = dict(zip(PROFILES, pool.map(partial(upgrade_profile, output), PROFILES), strict=True))
    manifests(output, results)


def build(output):
    from check_helia_v1616 import reference, verify_motion

    record = reference()
    cache = os.getenv('DEMIAN_HELIA_1613_PACK')
    if cache:
        check_files(Path(cache), read_json(TEMPLATE)['pack'])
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
