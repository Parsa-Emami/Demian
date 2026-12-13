import argparse
import subprocess
from pathlib import Path

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, digest, read_json
from build_helia_v16 import write
from build_helia_v166 import build as build_original
from check_helia_reference import MANIFEST, PROFILES, check_files, same
from check_helia_v168 import REVISION, reference, verify_motion


def register_motion(output):
    contract = read_json(CONTRACT)['id']
    for profile in PROFILES:
        path = atlas_path(output, 'helia', 16, profile)
        atlas = read_json(path)
        same(atlas['meta']['artRevision'], '16.6', profile + ' source')
        atlas['meta'].update(artRevision=REVISION, animationContract=contract)
        if profile == 'runner':
            atlas['motion']['phaseAwareGaitTransitions'] = True
        write(path, atlas, compact=True)
    for path in (output / 'manifests').glob('*.json'):
        manifest = read_json(path)
        same(manifest['art_revision'], '16.6', path.name + ' source')
        manifest.update(art_revision=REVISION, baselineArtRevision='16.6')
        if path == output / MANIFEST:
            manifest.update(display_name='Helia V16.8 / هلیا', animation_contract=contract)
        if path.name == 'helia_qa_status_v16.json':
            manifest['games']['boss-arena'] = 'world'
            manifest['status'] = 'technical-reference'
            manifest['motionSourceRevision'] = '16.6'
        write(path, manifest, compact=path.name in ('helia_qa_status_v16.json', 'helia_animation_manifest_v16.json'))


def build(output):
    record = reference()
    build_original(output)
    check_files(output, record['source166'])
    register_motion(output)
    check_files(output, record['pack'])
    for profile in PROFILES:
        verify_motion(output, profile, record['profiles'][profile])
    subprocess.run(['node', 'tools/qa/helia_motion.mjs', str(output.resolve()), 'helia', '', REVISION],
                   cwd=ROOT, check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path)
    build(parser.parse_args().out)
