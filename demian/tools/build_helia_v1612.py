import argparse
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, audit_atlas, digest, read_json
from build_helia_v16 import write
from build_helia_v164 import repack, unpack
from build_helia_v169 import LIMITS, measure
from build_helia_v1611 import build as restore
from check_helia_reference import MANIFEST, PROFILES, check_files, same
from check_helia_v1611 import reference as previous_reference
from helia_v169_motion import SIDES, assign
from helia_v1612_motion import IDLE, SHEET, SUPPORT, project, routes

REVISION = '16.12'


def choreograph(atlas, artwork, source):
    source.apply_transparency()
    colors = np.array(source.getpalette('RGBA'), dtype=np.uint8).reshape(-1, 4)
    palette = colors[colors[:, 3] != 0]
    cell = atlas['meta']['frameSize']['w']
    clips = atlas['animations']
    poses = routes()
    for direction in clips['walk']['framesByDirection']:
        idle = clips['idle']['framesByDirection'][direction][0]
        stored = {(IDLE, False): idle}
        for name, samples in poses.items():
            keys = []
            for i, pose in enumerate(samples):
                airborne = name in ('takeoff', 'jump', 'fall')
                identifier = pose, airborne
                key = f'world_{direction}_{name}-v1612-{i:02d}'
                if identifier not in stored:
                    artwork[key] = project(direction, pose, cell, palette, airborne)
                    stored[identifier] = key
                elif 0 < i < len(samples) - 1 and name in ('start', 'stop', 'stop-b'):
                    artwork[key] = artwork[stored[identifier]]
                else:
                    key = stored[identifier]
                keys.append(key)
            same(len(keys), len(clips[name]['frames']), name + ' timing')
            assign(clips[name], direction, keys)
            if direction in SIDES and name in SUPPORT:
                assign(atlas['sideViewAnimations'][name], direction, keys)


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
    sheet = dict(path='demian/' + SHEET.relative_to(ROOT).as_posix(), sha256=digest(SHEET))
    for path in (output / 'manifests').glob('*.json'):
        data = read_json(path)
        same(data['art_revision'], '16.11', path.name + ' source')
        data.update(art_revision=REVISION, baselineArtRevision='16.11', runnerArtRevision='16.9')
        if path == output / MANIFEST:
            data['display_name'] = 'Helia V16.12 / هلیا'
        if path.name == 'helia_identity_contract_v16.json':
            data.update(baseline_reference_sha256=data['reference_sha256'], reference_sha256=sheet['sha256'],
                        worldReference=sheet)
        if path.name == 'helia_qa_status_v16.json':
            data['atlases'].update(profiles)
            data['motionSourceRevision'] = '16.11'
        if path.name == 'helia_animation_manifest_v16.json':
            for mode, group in [('world', 'animations'), ('sideView', 'sideViewAnimations')]:
                for state, row in data['clips'][mode].items():
                    stats = profiles['mobile']['clips'][group + ':' + state]
                    row.update(exposures=stats['e']['exposures'],
                               decodedPoses={d: item['decodedPoses'] for d, item in stats.items()})
            data['provenance'].update(motionSourceRevision='16.11', worldReference=sheet,
                refinement='Sheet-matched views, constrained support and opposing arm drive',
                generators={name: digest(Path(__file__).with_name(name)) for name in (
                    'stride_cycle.py', 'helia_v1610_motion.py', 'helia_v1611_motion.py',
                    'helia_v1612_motion.py', 'build_helia_v1612.py')})
        write(path, data, compact=path.name in ('helia_qa_status_v16.json', 'helia_animation_manifest_v16.json'))


def build(output):
    from check_helia_v1612 import reference, verify_motion

    record = reference()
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
