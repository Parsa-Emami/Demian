import argparse
import hashlib
import json
from pathlib import Path

from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, digest, read_json
from check_helia_reference import GOLDEN, MANIFEST, POLICY, PROFILES, check_files, same

REVISION = '16.8'
SEAL = GOLDEN.with_name('helia-v168.json')


def motion_hash(atlas):
    motion = {key: value for key, value in atlas.items() if key != 'meta'}
    motion['frameSize'] = atlas['meta']['frameSize']
    content = json.dumps(motion, sort_keys=True, separators=(',', ':'), allow_nan=False)
    return hashlib.sha256(content.encode()).hexdigest()


def pixel_hash(path):
    with Image.open(path) as image:
        pixels = image.convert('RGBA')
        return hashlib.sha256(f'{image.width}x{image.height}:'.encode() + pixels.tobytes()).hexdigest()


def verify_motion(root, profile, expected):
    path = atlas_path(root, 'helia', 16, profile)
    atlas = read_json(path)
    meta = atlas['meta']
    same(meta['artRevision'], REVISION, profile + ' revision')
    same(meta['variant'], profile, profile + ' variant')
    same(meta['animationContract'], read_json(CONTRACT)['id'], profile + ' contract')
    if profile == 'runner':
        same(atlas['motion'].pop('phaseAwareGaitTransitions', None), True, 'Runner stride handoff')
    same(motion_hash(atlas), expected['motion166Sha256'], profile + ' 16.6 poses, trim and timing')
    texture = path.with_name(meta['image'])
    same(digest(texture), meta['imageRevision'], profile + ' texture')
    same(pixel_hash(texture), expected['rgba166Sha256'], profile + ' 16.6 RGBA')


def reference():
    record = read_json(SEAL)
    same(read_json(POLICY)['archivedRestoredReference'], dict(character='helia', revision=REVISION,
         contract=read_json(CONTRACT)['id'], seal=SEAL.relative_to(ROOT).as_posix()), 'Practice policy')
    same(record['revision'], REVISION, 'Practice revision')
    same(record['character'], 'helia', 'Practice character')
    same(record['contractSha256'], digest(CONTRACT), 'motion contract')
    same(record['baselineSha256'], digest(GOLDEN), 'historical RC1')
    same(set(record['profiles']), set(PROFILES), 'profile coverage')
    return record


def verify_site(site):
    record = reference()
    pack = site / 'assets/characters/helia'
    check_files(pack, record['practice'])
    same(read_json(pack / MANIFEST)['art_revision'], REVISION, 'Practice manifest')
    same(read_json(site / 'release-version.json')['characterRevisions']['helia'], REVISION, 'Practice loader')
    for profile in PROFILES:
        if profile != 'desktop':
            verify_motion(pack, profile, record['profiles'][profile])
    for library, files in read_json(GOLDEN.with_name('helia-v167.json'))['combat'].items():
        check_files(site / 'assets/combat' / library / 'helia', files)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--site', required=True, type=Path)
    verify_site(parser.parse_args().site)
