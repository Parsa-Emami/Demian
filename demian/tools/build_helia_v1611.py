import argparse
import subprocess
from dataclasses import replace
from pathlib import Path

import numpy as np
from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, audit_atlas, digest, read_json
from build_helia_v16 import write
from build_helia_v164 import repack, unpack
from build_helia_v169 import LIMITS, measure
from build_helia_v1610 import build as restore, project
from check_helia_reference import MANIFEST, PROFILES, check_files, same
from check_helia_v1610 import reference as previous_reference
from helia_motion_art import grounded
from helia_v169_motion import SIDES, assign
from helia_v1611_motion import ABSORB, IDLE, PATHS, actions, sequence, stride

REVISION = '16.11'


def choreograph(atlas, artwork, source):
    source.apply_transparency()
    colors = np.asarray(source.getpalette('RGBA'), dtype=np.uint8).reshape(-1, 4)
    palette = colors[colors[:, 3] != 0]
    cell = atlas['meta']['frameSize']['w']
    clips = atlas['animations']
    for direction in clips['walk']['framesByDirection']:
        def bake(name, poses):
            keys = []
            for i, pose in enumerate(poses):
                key = f'world_{direction}_{name}-v1611-{i:02d}'
                frame = project(direction, pose, cell, palette)
                artwork[key] = grounded(frame) if name in ('takeoff', 'jump', 'fall') else frame
                keys.append(key)
            return keys

        def route(name, keys):
            same(len(keys), len(clips[name]['frames']), name + ' timing')
            assign(clips[name], direction, keys)

        def alias(name, keys):
            result = keys.copy()
            for i in range(1, len(keys) - 1):
                key = f'world_{direction}_{name}-v1611-{i:02d}'
                artwork[key] = artwork[keys[i]]
                result[i] = key
            route(name, result)

        for name, poses in actions().items():
            route(name, bake(name, poses))
        cycles = {}
        for gait in PATHS:
            keys = bake(gait, (stride(gait, i) for i in range(32)))
            cycles[gait] = keys
            route(gait, keys)
            if direction in SIDES:
                assign(atlas['sideViewAnimations'][gait], direction, keys)
            recovery = list(sequence(ABSORB, stride(gait, 0), 5))
            route('land-' + gait, [*clips['land']['framesByDirection'][direction][:3],
                                   *bake('land-' + gait, recovery[1:-1]), keys[0]])

        drive = [replace(stride('sprint', i * 2), lean=lean) for i, lean in enumerate((26, 29, 28, 25))]
        route('dash', [*bake('dash', drive), *cycles['sprint'][8::2]])
        neutral = clips['idle']['framesByDirection'][direction][0]
        for phase, suffix in ((0, ''), (16, '-b')):
            def blend(first, last):
                name = first + '-to-' + last + suffix
                start = IDLE if first == 'idle' else stride(first, phase)
                poses = list(sequence(start, stride(last, phase), 6))
                lead = neutral if first == 'idle' else cycles[first][phase]
                return [lead, *bake(name, poses[1:-1]), cycles[last][phase]]

            walk = blend('idle', 'walk')
            run = blend('walk', 'run')
            sprint = blend('run', 'sprint')
            drive = [*walk[:3], walk[4], run[2], run[5]]
            burst = [*drive, sprint[3], sprint[5]]
            if not suffix:
                alias('start', walk)
                route('run-start', drive)
                route('sprint-start', [burst[i] for i in (0, 2, 3, 4, 5, 7)])
            alias('stop' + suffix, walk[::-1])
            route('run-stop' + suffix, drive[::-1])
            route('sprint-stop' + suffix, burst[::-1])
            route('walk-to-run' + suffix, run)
            route('run-to-sprint' + suffix, sprint)
            route('walk-to-sprint' + suffix, [run[0], run[2], run[4], sprint[1], sprint[3], sprint[5]])


def upgrade_profile(output, profile):
    path = atlas_path(output, 'helia', 16, profile)
    atlas, previous = read_json(path), read_json(path)
    meta = atlas['meta']
    texture = path.with_name(meta['image'])
    with Image.open(texture) as source:
        baseline = unpack(atlas, source.convert('RGBA'))
        artwork = baseline.copy()
        choreograph(atlas, artwork, source)
        repack(atlas, artwork, source, path, revision=REVISION, profile_limits=LIMITS)
    report = audit_atlas(path, read_json(CONTRACT), 'helia', REVISION, profile)
    same(report['issues'], [], profile + ' animation contract')
    with Image.open(texture) as source:
        decoded = unpack(atlas, source.convert('RGBA'))
    print(REVISION, profile, meta['decodedBytes'], meta['packedPhysicalFrameCount'], flush=True)
    return dict(atlas=path.relative_to(output).as_posix(), cell=meta['frameSize']['w'],
                decodedBytes=meta['decodedBytes'], baselineDecodedBytes=previous['meta']['decodedBytes'],
                imageSha256=meta['imageRevision'], **measure(atlas, decoded, previous, baseline))


def upgrade(output):
    check_files(output, previous_reference()['pack'])
    profiles = {p: upgrade_profile(output, p) for p in PROFILES if p != 'runner'}
    for path in (output / 'manifests').glob('*.json'):
        data = read_json(path)
        same(data['art_revision'], '16.10', path.name + ' source')
        data.update(art_revision=REVISION, baselineArtRevision='16.10', runnerArtRevision='16.9')
        if path == output / MANIFEST:
            data['display_name'] = 'Helia V16.11 / هلیا'
        if path.name == 'helia_qa_status_v16.json':
            data['atlases'].update(profiles)
            data['motionSourceRevision'] = '16.10'
        if path.name == 'helia_animation_manifest_v16.json':
            for mode, group in [('world', 'animations'), ('sideView', 'sideViewAnimations')]:
                for state, row in data['clips'][mode].items():
                    stats = profiles['mobile']['clips'][group + ':' + state]
                    row.update(exposures=stats['e']['exposures'],
                               decodedPoses={d: item['decodedPoses'] for d, item in stats.items()})
            data['provenance'].update(motionSourceRevision='16.10', refinement='Eight-way support, pivot, dash, flight and recovery',
                generators={name: digest(Path(__file__).with_name(name)) for name in (
                    'stride_cycle.py', 'helia_v1610_motion.py', 'helia_v1611_motion.py', 'build_helia_v1611.py')})
        write(path, data, compact=path.name in ('helia_qa_status_v16.json', 'helia_animation_manifest_v16.json'))


def build(output):
    from check_helia_v1611 import reference, verify_motion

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
