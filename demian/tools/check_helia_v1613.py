import argparse
import hashlib
from pathlib import Path

from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, digest, read_json
from check_helia_reference import GOLDEN, MANIFEST, POLICY, PROFILES, check_files, same
from check_helia_v168 import motion_hash, pixel_hash
from check_helia_v169 import runner_stride_hash, verify_slide
from check_helia_v1610 import verify_motion as verify_world
from check_helia_v1612 import SEAL as PREVIOUS_SEAL
from helia_v1612_motion import SHEET

REVISION = '16.13'
SEAL = GOLDEN.with_name('helia-v1613.json')


def alpha_hash(sheet):
    return hashlib.sha256(sheet.getchannel('A').tobytes()).hexdigest()


def verify_motion(root, profile, expected, *, revision=REVISION):
    if profile != 'runner':
        return verify_world(root, profile, expected, revision=revision)
    path = atlas_path(root, 'helia', 16, profile)
    atlas = read_json(path)
    meta = atlas['meta']
    same(meta['artRevision'], revision, 'Runner revision')
    same(meta['variant'], profile, 'Runner profile')
    same(meta['animationContract'], read_json(CONTRACT)['id'], 'Runner contract')
    same(atlas['motion']['phaseAwareGaitTransitions'], True, 'Runner stride handoff')
    same(motion_hash(atlas), expected['motionSha256'], f'Runner {revision} poses, trim and timing')
    same(digest(path), expected['atlasSha256'], 'Runner atlas')
    texture = path.with_name(meta['image'])
    same(digest(texture), meta['imageRevision'], 'Runner texture')
    same(meta['imageRevision'], expected['imageSha256'], 'Runner image revision')
    same(pixel_hash(texture), expected['rgbaSha256'], 'Runner RGBA')
    with Image.open(texture) as source:
        sheet = source.convert('RGBA')
    same(alpha_hash(sheet), expected['baselineAlphaSha256'], 'Runner silhouette')
    same(runner_stride_hash(atlas, sheet), expected['strideSha256'], 'Runner foot contacts')
    verify_slide(atlas, sheet)


def reference():
    record = read_json(SEAL)
    same(read_json(POLICY)['archivedWeightedReference'], dict(character='helia', revision=REVISION,
         contract=read_json(CONTRACT)['id'], seal=SEAL.relative_to(ROOT).as_posix()), 'Practice policy')
    same(record['revision'], REVISION, 'Practice revision')
    same(record['artRevision'], REVISION, 'Practice art revision')
    same(record['character'], 'helia', 'Practice character')
    same(record['contractSha256'], digest(CONTRACT), 'motion contract')
    same(record['baselineSha256'], digest(GOLDEN), 'historical RC1')
    same(record['previousSha256'], digest(PREVIOUS_SEAL), '16.12 motion source')
    same(set(record['profiles']), set(PROFILES), 'profile coverage')
    previous = read_json(PREVIOUS_SEAL)['profiles']['runner']
    runner = record['profiles']['runner']
    same(runner['motionSha256'], previous['motionSha256'], 'Runner timing and trim')
    same(runner['rgbaSha256'] != previous['rgbaSha256'], True, 'Runner palette update')
    same(record['referenceSha256'], digest(SHEET), 'Helia character sheet')
    return record


def verify_site(site):
    record = reference()
    pack = site / 'assets/characters/helia'
    check_files(pack, record['practice'])
    manifest = read_json(pack / MANIFEST)
    same(manifest['art_revision'], REVISION, 'Practice manifest')
    same(manifest['runnerArtRevision'], REVISION, 'Runner version')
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
