import argparse
from pathlib import Path

from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, digest, logical_frame, read_json
from check_helia_reference import GOLDEN, MANIFEST, POLICY, PROFILES, check_files, same
from check_helia_v1610 import silhouette
from check_helia_v1615 import SEAL as PREVIOUS_SEAL, verify_motion as verify_profile
from helia_v1616_art import SHEET, TURNAROUND
from helia_v1616_motion import SUPPORT, arena

REVISION = '16.16'
SEAL = GOLDEN.with_name('helia-v1616.json')


def verify_motion(root, profile, expected):
    verify_profile(root, profile, expected, revision=REVISION, arena_factory=arena)
    path = atlas_path(root, 'helia', 16, profile)
    atlas = read_json(path)
    meta = atlas['meta']
    same(meta['turnaroundSha256'], digest(TURNAROUND), 'head source')
    same(meta['clipContract'], 'demian-motion-v1', 'motion adapter')
    clips = atlas['animations']
    for gait, (end, *_) in SUPPORT.items():
        events = [dict(frame=0, foot='a', through=end), dict(frame=16, foot='b', through=16 + end)]
        same(clips[gait]['contactEvents'], events, gait + ' support windows')
    cell = meta['frameSize']['w']
    ground = round(cell * atlas['pivot']['y'])
    with Image.open(path.with_name(meta['image'])) as source:
        pixels = source.convert('RGBA')
    for key, rect in atlas['frames'].items():
        left, top, right, bottom = silhouette(logical_frame(pixels, rect, cell), key)
        if not (0 < left < right < cell and 0 < top < bottom <= ground):
            raise ValueError(f'{profile}/{key} clipping or penetration')
    if profile != 'runner':
        for name in ('idle', *SUPPORT):
            routes = clips[name]['framesByDirection']
            for side in ('ne', 'nw'):
                for first, second in zip(routes['n'], routes[side], strict=True):
                    def pixels_at(key):
                        return logical_frame(pixels, atlas['frames'][key], cell).tobytes()
                    if pixels_at(first) == pixels_at(second):
                        raise ValueError(f'{profile}/{name}/{side} missing rear view')


def reference():
    record = read_json(SEAL)
    same(read_json(POLICY)['practiceGoldenReference'], dict(character='helia', revision=REVISION,
         contract=read_json(CONTRACT)['id'], seal=SEAL.relative_to(ROOT).as_posix()), 'Practice policy')
    same(record['character'], 'helia', 'Practice character')
    same(record['revision'], REVISION, 'Practice revision')
    same(record['artRevision'], REVISION, 'Practice art revision')
    same(record['contractSha256'], digest(CONTRACT), 'motion contract')
    same(record['baselineSha256'], digest(GOLDEN), 'historical RC1')
    same(record['previousSha256'], digest(PREVIOUS_SEAL), '16.15 rollback')
    same(record['referenceSha256'], digest(SHEET), 'sheet')
    same(record['turnaroundSha256'], digest(TURNAROUND), 'turnaround')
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
