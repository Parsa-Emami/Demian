import argparse
import subprocess
from pathlib import Path
from statistics import median

import numpy as np
from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, audit_atlas, digest, read_json
from build_helia_v16 import write
from build_helia_v164 import repack
from build_helia_v169 import LIMITS
from build_helia_v1613 import build as restore
from check_helia_reference import MANIFEST, PROFILES, check_files, same
from check_helia_v1613 import reference as previous_reference
from helia_v1614_motion import arena_clips, clips, projector

REVISION = '16.14'


def upgrade_profile(output, profile):
    path = atlas_path(output, 'helia', 16, profile)
    atlas = read_json(path)
    meta = atlas['meta']
    cell = meta['frameSize']['w']
    baseline = meta['decodedBytes']
    runner = profile == 'runner'
    poses = clips(runner)
    artwork = {}
    if not runner:
        arena = arena_clips()
        atlas['arenaAnimations'] = {
            'arena-' + name: dict(frames=[], framesByDirection={'e': [], 'w': []}, loop=False, fps=30)
            for name in arena
        }
        poses.update({'arena-' + name: route for name, route in arena.items()})
    with Image.open(path.with_name(meta['image'])) as source:
        palette = None
        if not runner:
            source.apply_transparency()
            colors = np.array(source.getpalette('RGBA'), dtype=np.uint8).reshape(-1, 4)
            palette = colors[colors[:, 3] != 0]
        render = projector(cell, palette)
        for group in ('animations', 'sideViewAnimations', 'arenaAnimations'):
            for name, clip in atlas.get(group, {}).items():
                samples = poses[name]
                if group == 'sideViewAnimations' and name == 'crouch':
                    samples = samples[::2] + [samples[-1]]
                if group != 'arenaAnimations':
                    same(len(samples), len(clip['frames']), name + ' timing')
                air = name in ('takeoff', 'jump', 'fall', 'hop', 'hover', 'arena-vertical',
                               'arena-backward', 'arena-aerial')
                for d in clip['framesByDirection']:
                    keys = []
                    for i, pose in enumerate(samples):
                        if runner:
                            key = f'side_{name}_{d}_{i:03d}'
                        elif group == 'sideViewAnimations' and name == 'crouch':
                            key = f'side_{name}_{d}_{i:03d}'
                        elif name == 'idle' and not i:
                            key = f'world_{d}_idle'
                        else:
                            key = f'world_{d}_{name}-v1614-{i:02d}'
                        artwork[key] = render(d, pose, air)
                        keys.append(key)
                    clip['framesByDirection'][d] = keys
                clip['frames'] = clip['framesByDirection']['e']
        repack(atlas, artwork, source, path, revision=REVISION, profile_limits=LIMITS)
        render.cache_clear()
    report = audit_atlas(path, read_json(CONTRACT), 'helia', REVISION, profile)
    same(report['issues'], [], profile + ' animation contract')
    results = {}
    for group in ('animations', 'sideViewAnimations', 'arenaAnimations'):
        for name, clip in atlas.get(group, {}).items():
            stats = results[group + ':' + name] = {}
            for d, route in clip['framesByDirection'].items():
                frames = [atlas['frames'][key] for key in route]
                stats[d] = dict(exposures=len(frames), decodedPoses=len({(f['x'], f['y']) for f in frames}),
                                medianBodyHeightPx=median(f['h'] for f in frames))
    print(REVISION, profile, meta['decodedBytes'], meta['packedPhysicalFrameCount'], flush=True)
    return dict(atlas=path.relative_to(output).as_posix(), cell=cell, clips=results,
                decodedBytes=meta['decodedBytes'], baselineDecodedBytes=baseline, imageSha256=meta['imageRevision'])


def upgrade(output):
    check_files(output, previous_reference()['pack'])
    profiles = {p: upgrade_profile(output, p) for p in PROFILES}
    for path in (output / 'manifests').glob('*.json'):
        data = read_json(path)
        same(data['art_revision'], '16.13', path.name + ' source')
        data.update(art_revision=REVISION, baselineArtRevision='16.13', runnerArtRevision=REVISION)
        if path == output / MANIFEST:
            data['display_name'] = 'Helia V16.14 / هلیا'
        if path.name == 'helia_identity_contract_v16.json':
            data.update(heightCm=164, capabilities=[*data['capabilities'], 'arena'])
        if path.name == 'helia_qa_status_v16.json':
            data.update(atlases=profiles, motionSourceRevision='16.13')
        if path.name == 'helia_animation_manifest_v16.json':
            for mode, profile, group in [('world', 'mobile', 'animations'), ('sideView', 'mobile', 'sideViewAnimations'),
                                         ('runner', 'runner', 'animations')]:
                for state, row in data['clips'][mode].items():
                    stats = profiles[profile]['clips'][group + ':' + state]
                    row.update(exposures=stats['e']['exposures'],
                               decodedPoses={d: item['decodedPoses'] for d, item in stats.items()})
            data['arena'] = {name: len(samples) for name, samples in arena_clips().items()}
            data['provenance'].update(motionSourceRevision='16.13', runnerMotionSourceRevision='16.13',
                refinement='Shared articulated body, stable directional heads, sleeves and dedicated Arena poses',
                generators={name: digest(Path(__file__).with_name(name)) for name in (
                    'stride_cycle.py', 'helia_v1610_motion.py', 'helia_v1611_motion.py', 'helia_v1612_motion.py',
                    'helia_v1613_motion.py', 'helia_v1614_motion.py', 'build_helia_v1614.py')})
        write(path, data, compact=path.name in ('helia_qa_status_v16.json', 'helia_animation_manifest_v16.json'))


def build(output):
    from check_helia_v1614 import reference, verify_motion

    restore(output)
    upgrade(output)
    record = reference()
    check_files(output, record['pack'])
    for profile in PROFILES:
        verify_motion(output, profile, record['profiles'][profile])
    subprocess.run(['node', 'tools/qa/helia_motion.mjs', str(output.resolve()), 'helia', '', REVISION],
                   cwd=ROOT, check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path)
    build(parser.parse_args().out)
