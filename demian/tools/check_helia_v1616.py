import argparse
from pathlib import Path

from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, digest, logical_frame, read_json
from build_helia_v1616 import PET, REVISION, SHEET, TEMPLATE
from check_helia_reference import GOLDEN, MANIFEST, POLICY, PROFILES, check_files, same
from check_helia_v1610 import silhouette
from check_helia_v1615 import SEAL as PRIOR, verify_motion as verify_rig

SEAL = GOLDEN.with_name('helia-v1616.json')


def verify_motion(root, profile, expected):
    verify_rig(root, profile, expected, revision=REVISION, sheet=SHEET)
    path = atlas_path(root, 'helia', 16, profile)
    atlas = read_json(path)
    same(atlas['pivot'], {'x': .5, 'y': .94}, profile + ' pivot')
    cell = atlas['meta']['frameSize']['w']
    ground = round(.94 * cell)
    with Image.open(path.with_name(atlas['meta']['image'])) as source:
        pixels = source.convert('RGBA')
    for key, rect in atlas['frames'].items():
        frame = logical_frame(pixels, rect, cell)
        x, y, right, bottom = silhouette(frame, key)
        if not (0 < x < right < cell and 0 < y < bottom <= ground):
            raise ValueError(f'{profile}/{key}: outside the logical cell')
    if profile != 'runner':
        names = atlas['animations']['idle']['framesByDirection']
        heads = set()
        for direction in ('nw', 'n', 'ne'):
            frame = logical_frame(pixels, atlas['frames'][names[direction][0]], cell)
            heads.add(frame.crop((0, 0, cell, cell // 2)).tobytes())
        same(len(heads), 3, profile + ' rear headings')


def reference():
    record = read_json(SEAL)
    same(read_json(POLICY)['practiceGoldenReference'], dict(character='helia', revision=REVISION,
         contract=read_json(CONTRACT)['id'], seal=SEAL.relative_to(ROOT).as_posix()), 'Practice policy')
    same(record['character'], 'helia', 'Practice character')
    same(record['revision'], REVISION, 'Practice revision')
    same(record['artRevision'], REVISION, 'Practice art revision')
    same(record['contractSha256'], digest(CONTRACT), 'motion contract')
    same(record['baselineSha256'], digest(GOLDEN), 'historical RC1')
    same(record['previousSha256'], digest(TEMPLATE), '16.13 template')
    same(record['rollbackSha256'], digest(PRIOR), '16.15 rollback')
    same(record['referenceSha256'], digest(SHEET), 'sheet')
    same(record['rabbitSha256'], digest(PET), 'companion strip')
    same(set(record['profiles']), set(PROFILES), 'profile coverage')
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
