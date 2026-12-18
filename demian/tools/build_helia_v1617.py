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
from build_helia_v169 import build as restore
from check_helia_reference import MANIFEST, PROFILES, check_files, same
from check_helia_v169 import SEAL as TEMPLATE
from helia_v1617_motion import animate, arena_clips
from build_helia_v16_rebuild import ART, LAYOUT

SHEET = ART / 'turnaround-native.webp'

REVISION = '16.17'
PET = ROOT / 'resources/js/game/characters/helia-rabbit.png'


def upgrade_profile(output, profile):
    path = atlas_path(output, 'helia', 16, profile)
    atlas, previous = read_json(path), read_json(path)
    meta = atlas['meta']
    meta.update(referenceSha256=digest(SHEET), motionSourceRevision='16.9')
    runner = read_json(atlas_path(output, 'helia', 16, 'runner'))
    with Image.open(output / 'dino-run-v16' / runner['meta']['image']) as texture:
        frames = unpack(runner, texture.convert('RGBA'))
    texture = path.with_name(meta['image'])
    with Image.open(texture) as source:
        baseline = unpack(atlas, source.convert('RGBA'))
        source.apply_transparency()
        colors = np.array(source.getpalette('RGBA'), dtype=np.uint8).reshape(-1, 4)
        art = animate(atlas, colors[colors[:, 3] > 32], baseline, runner, frames)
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
        same(data['art_revision'], '16.9', path.name + ' template')
        data.update(art_revision=REVISION, baselineArtRevision='16.9', runnerArtRevision='16.9')
        if path == output / MANIFEST:
            data['display_name'] = 'Helia V16.17 / هلیا'
        if path.name == 'helia_identity_contract_v16.json':
            data.update(heightCm=164, capabilities=[*data['capabilities'], 'arena', 'companion', 'moonstep'],
                        baseline_reference_sha256=data['reference_sha256'], reference_sha256=reference['sha256'],
                        source=reference['path'], turnaround_sha256=reference['sha256'],
                        worldReference=reference, runnerReference=reference, layoutSha256=digest(LAYOUT),
                        attachments=[dict(id='watch', socket='wrist.left', mirror='preserve-anatomy'),
                                     dict(id='rabbit', socket='ground', collision=False, sha256=digest(PET))])
        if path.name == 'helia_qa_status_v16.json':
            data.update(atlases=profiles, motionSourceRevision='16.9', reference_sha256=reference['sha256'])
        if path.name == 'helia_animation_manifest_v16.json':
            for mode, profile, group in [('world', 'mobile', 'animations'), ('sideView', 'mobile', 'sideViewAnimations'),
                                         ('runner', 'runner', 'animations')]:
                for state, row in data['clips'][mode].items():
                    stats = profiles[profile]['clips'][group + ':' + state]
                    row.update(exposures=stats['e']['exposures'],
                               decodedPoses={d: item['decodedPoses'] for d, item in stats.items()})
            data['arena'] = {name: len(samples) for name, samples in arena_clips().items()}
            data['provenance'].update(motionSourceRevision='16.9', worldReference=reference,
                runnerReference=reference, runnerMotionSourceRevision='16.9',
                refinement='Original 16.9 Runner, native lateral strides, eight headings and contact-matched flight',
                generators={name: digest(Path(__file__).with_name(name)) for name in (
                    'helia_v169_motion.py', 'helia_v169_slide.py', 'helia_v1610_motion.py', 'stride_cycle.py',
                    'helia_v1614_motion.py', 'helia_v1615_motion.py', 'helia_v1615_art.py',
                    'helia_v1616_art.py', 'helia_v1617_motion.py', 'build_helia_v1617.py')})
        write(path, data, compact=path.name in ('helia_qa_status_v16.json', 'helia_animation_manifest_v16.json'))


def upgrade(output):
    check_files(output, read_json(TEMPLATE)['pack'])
    profiles = [name for name in PROFILES if name != 'runner']
    with ProcessPoolExecutor(max_workers=3) as pool:
        results = dict(zip(profiles, pool.map(partial(upgrade_profile, output), profiles), strict=True))
    results['runner'] = read_json(output / 'manifests/helia_qa_status_v16.json')['atlases']['runner']
    manifests(output, results)


def build(output):
    from check_helia_v1617 import reference, verify_motion

    record = reference()
    cache = os.getenv('DEMIAN_HELIA_169_PACK')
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
