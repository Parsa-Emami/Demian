import argparse
import subprocess
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, audit_atlas, digest, read_json
from build_helia_v16 import write
from build_helia_v164 import repack, unpack
from build_helia_v169 import LIMITS, build as restore, measure
from check_helia_reference import MANIFEST, PROFILES, check_files, same
from check_helia_v169 import reference as previous_reference
from helia_motion_art import grounded
from helia_v169_motion import SIDES, assign, indexed_pose
from helia_v1610_motion import render
from stride_cycle import GAITS, between, cycle

REVISION = '16.10'


@lru_cache(maxsize=1400)
def native(direction, pose):
    return render(direction, pose)


def project(direction, pose, cell, palette):
    image = indexed_pose(native(direction, pose), cell, palette)
    pixels = np.array(image)
    _, labels, components, _ = cv2.connectedComponentsWithStats((pixels[:, :, 3] > 0).astype(np.uint8))
    pixels[labels != 1 + components[1:, cv2.CC_STAT_AREA].argmax()] = 0
    lift = min(step.clearance for step in pose.legs)
    return grounded(Image.fromarray(pixels), round(lift * cell / 160))


def routes(atlas, artwork, source):
    source.apply_transparency()
    colors = np.asarray(source.getpalette('RGBA'), dtype=np.uint8).reshape(-1, 4)
    palette = colors[colors[:, 3] != 0]
    cell = atlas['meta']['frameSize']['w']
    clips = atlas['animations']
    for direction in clips['walk']['framesByDirection']:
        def route(name):
            return clips[name]['framesByDirection'][direction]

        def connect(name, keys):
            same(len(keys), len(route(name)), name + ' timing')
            if name in ('start', 'stop', 'stop-b'):
                keys = keys.copy()
                for i in range(1, len(keys) - 1):
                    alias = f'world_{direction}_{name}-v1610-{i:02d}'
                    artwork[alias] = artwork[keys[i]]
                    keys[i] = alias
            assign(clips[name], direction, keys)

        def store(name, index, pose):
            key = f'world_{direction}_{name}-v1610-{index:02d}'
            artwork[key] = project(direction, pose, cell, palette)
            return key

        for gait in GAITS:
            keys = [store(gait, i, cycle(gait, i)) for i in range(32)]
            connect(gait, keys)
            if direction in SIDES:
                assign(atlas['sideViewAnimations'][gait], direction, keys)

        for phase, suffix in ((0, ''), (16, '-b')):
            def bridge(first, last, count):
                a, b = cycle(first, phase), cycle(last, phase)
                name = first + '-' + last + suffix
                middle = [store(name, i, between(a, b, i / (count - 1))) for i in range(1, count - 1)]
                return [route(first)[0 if first == 'idle' else phase], *middle, route(last)[phase]]

            walk = bridge('idle', 'walk', 6)
            run = bridge('walk', 'run', 6)
            sprint = bridge('run', 'sprint', 6)
            acceleration = [*walk[:3], walk[4], run[2], run[5]]
            burst = [*acceleration[:5], run[5], sprint[3], sprint[5]]
            if not suffix:
                connect('start', walk)
                connect('run-start', acceleration)
                connect('sprint-start', [burst[i] for i in (0, 2, 3, 4, 5, 7)])
                for gait, poses in zip(GAITS, (walk, acceleration, burst), strict=True):
                    landing = 'land-' + gait
                    connect(landing, [*route(landing)[:3], *poses[-4:]])
            connect('stop' + suffix, walk[::-1])
            connect('run-stop' + suffix, acceleration[::-1])
            connect('sprint-stop' + suffix, burst[::-1])
            connect('walk-to-run' + suffix, run)
            connect('run-to-sprint' + suffix, sprint)
            connect('walk-to-sprint' + suffix, [run[0], run[2], run[4], sprint[1], sprint[3], sprint[5]])


def upgrade_profile(output, profile):
    path = atlas_path(output, 'helia', 16, profile)
    atlas = read_json(path)
    previous = read_json(path)
    texture = path.with_name(atlas['meta']['image'])
    with Image.open(texture) as source:
        baseline = unpack(atlas, source.convert('RGBA'))
        artwork = baseline.copy()
        routes(atlas, artwork, source)
        repack(atlas, artwork, source, path, revision=REVISION, profile_limits=LIMITS)
    meta = atlas['meta']
    print(profile, meta['decodedBytes'], meta['packedPhysicalFrameCount'], flush=True)
    report = audit_atlas(path, read_json(CONTRACT), 'helia', REVISION, profile)
    same(report['issues'], [], profile + ' animation contract')
    with Image.open(texture) as source:
        decoded = unpack(atlas, source.convert('RGBA'))
    return dict(atlas=path.relative_to(output).as_posix(), cell=meta['frameSize']['w'],
                decodedBytes=meta['decodedBytes'], baselineDecodedBytes=previous['meta']['decodedBytes'],
                imageSha256=meta['imageRevision'], **measure(atlas, decoded, previous, baseline))


def upgrade(output):
    check_files(output, previous_reference()['pack'])
    results = {profile: upgrade_profile(output, profile) for profile in PROFILES if profile != 'runner'}
    for path in (output / 'manifests').glob('*.json'):
        data = read_json(path)
        same(data['art_revision'], '16.9', path.name + ' source')
        data.update(art_revision=REVISION, baselineArtRevision='16.9', runnerArtRevision='16.9')
        if path == output / MANIFEST:
            data['display_name'] = 'Helia V16.10 / هلیا'
        if path.name == 'helia_qa_status_v16.json':
            data['atlases'].update(results)
            data['motionSourceRevision'] = '16.9'
        if path.name == 'helia_animation_manifest_v16.json':
            for mode, group in [('world', 'animations'), ('sideView', 'sideViewAnimations')]:
                for state, row in data['clips'][mode].items():
                    stats = results['mobile']['clips'][group + ':' + state]
                    row.update(exposures=stats['e']['exposures'],
                               decodedPoses={d: item['decodedPoses'] for d, item in stats.items()})
            data['provenance'].update(motionSourceRevision='16.9', refinement='Articulated world strides with alternating support',
                generators={name: digest(Path(__file__).with_name(name))
                            for name in ('stride_cycle.py', 'helia_v1610_motion.py', 'build_helia_v1610.py')})
        write(path, data, compact=path.name in ('helia_qa_status_v16.json', 'helia_animation_manifest_v16.json'))


def build(output):
    from check_helia_v1610 import reference, verify_motion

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
