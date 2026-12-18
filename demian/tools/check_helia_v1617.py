import argparse
from hashlib import sha256
from pathlib import Path

from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, digest, read_json
from build_helia_v1617 import PET, REVISION, SHEET, TEMPLATE
from check_helia_reference import GOLDEN, MANIFEST, POLICY, PROFILES, check_files, same
from check_helia_v1610 import silhouette
from check_helia_v1616 import SEAL as PRIOR
from check_helia_v169 import verify_motion as verify_original
from helia_v1617_motion import GAITS, SIDES, arena_clips
from build_helia_v164 import unpack, visible_signature

SEAL = GOLDEN.with_name('helia-v1617.json')


def native_hash(atlas, images):
    result = sha256()
    for gait in GAITS:
        for direction in SIDES:
            for name in atlas['animations'][gait]['framesByDirection'][direction]:
                result.update(bytes.fromhex(visible_signature(images[name])))
    return result.hexdigest()


def verify_motion(root, profile, expected, *, revision=REVISION):
    if profile == 'runner':
        same(expected, read_json(TEMPLATE)['profiles']['runner'], '16.9 Runner lock')
        return verify_original(root, profile, expected)
    verify_original(root, profile, expected, revision=revision)
    path = atlas_path(root, 'helia', 16, profile)
    atlas = read_json(path)
    same(atlas['pivot'], {'x': .5, 'y': .94}, profile + ' pivot')
    same(atlas['meta']['referenceSha256'], digest(SHEET), profile + ' reference')
    same(atlas['motion']['phaseAwareGaitTransitions'], True, 'World stride handoff')
    cell = atlas['meta']['frameSize']['w']
    ground = round(.94 * cell)
    with Image.open(path.with_name(atlas['meta']['image'])) as source:
        images = unpack(atlas, source.convert('RGBA'))
    if revision == REVISION:
        same(native_hash(atlas, images), expected['native169Sha256'], profile + ' lateral 16.9 pixels')
    bounds = {}
    for key, frame in images.items():
        x, y, right, bottom = bounds[key] = silhouette(frame, key)
        if not (0 < x < right < cell and 0 < y < bottom <= ground):
            raise ValueError(f'{profile}/{key}: outside the logical cell')
    clips = atlas['animations']
    heads = set()
    for direction, idle in clips['idle']['framesByDirection'].items():
        def route(state):
            return clips[state]['framesByDirection'][direction]

        def match(a, b):
            same(atlas['frames'][a], atlas['frames'][b], f'{profile}/{a} to {b}')

        same(bounds[idle[0]][3], ground, 'idle contact')
        if direction in ('nw', 'n', 'ne'):
            heads.add(images[idle[0]].crop((0, 0, cell, cell // 2)).tobytes())
        for gait in GAITS:
            names = route(gait)
            match(route('land-' + gait)[-1], names[0])
            if direction in SIDES:
                same(atlas['sideViewAnimations'][gait]['framesByDirection'][direction], names, 'lateral view')
            for i, key in enumerate(names):
                if i % 16 == 0:
                    same(bounds[key][3], ground, key + ' contact')
                if revision != REVISION or direction not in SIDES:
                    if abs(bounds[key][1] - bounds[names[i - 1]][1]) > 3:
                        raise ValueError(key + ' vertical discontinuity')
                    lifted = gait != 'walk' and 10 <= i % 16 <= 14 and round(cell / 96) > 0
                    same(bounds[key][3] < ground, lifted, key + ' 16.9 flight phase')
        for pair, name in atlas['motion']['transitionClips'].items():
            before, after = pair.split(':')
            for index, suffix in ((0, ''), (16, '-b')):
                if before == 'idle' and index:
                    continue
                bridge = route(name + suffix)
                match(bridge[0], route(before)[index])
                match(bridge[-1], route(after)[0 if after == 'idle' else index])
        for before, after in (('takeoff', 'jump'), ('jump', 'fall'), ('fall', 'land'), ('fall', 'hard-landing')):
            match(route(before)[-1], route(after)[0])
    same(len(heads), 3, profile + ' rear headings')
    expected_arena = arena_clips()
    same(set(atlas['arenaAnimations']), {'arena-' + name for name in expected_arena}, 'Arena actions')
    for move, samples in expected_arena.items():
        clip = atlas['arenaAnimations']['arena-' + move]
        same(clip['fps'], 30, move + ' timing')
        for d in SIDES:
            frames = clip['framesByDirection'][d]
            same(len(frames), len(samples), move + ' length')
            same(all(key in images for key in frames), True, move + ' poses')


def reference():
    record = read_json(SEAL)
    same(read_json(POLICY)['worldLocomotion']['runnerReference'], '16.9', 'motion benchmark')
    same(read_json(POLICY)['archived1617Reference'], dict(character='helia', revision=REVISION,
         contract=read_json(CONTRACT)['id'], seal=SEAL.relative_to(ROOT).as_posix()), 'Practice policy')
    same(record['character'], 'helia', 'Practice character')
    same(record['revision'], REVISION, 'Practice revision')
    same(record['artRevision'], REVISION, 'Practice art revision')
    same(record['contractSha256'], digest(CONTRACT), 'motion contract')
    same(record['baselineSha256'], digest(GOLDEN), 'historical RC1')
    same(record['previousSha256'], digest(TEMPLATE), '16.9 reference')
    same(record['rollbackSha256'], digest(PRIOR), '16.16 rollback')
    same(record['referenceSha256'], digest(SHEET), 'sheet')
    same(record['rabbitSha256'], digest(PET), 'companion strip')
    same(set(record['profiles']), set(PROFILES), 'profile coverage')
    return record


def verify_site(site):
    verify_export(site, reference(), REVISION, verify_motion)


def verify_export(site, record, revision, verify):
    pack = site / 'assets/characters/helia'
    check_files(pack, record['practice'])
    manifest = read_json(pack / MANIFEST)
    same(manifest['art_revision'], revision, 'Practice manifest')
    same(manifest['runnerArtRevision'], '16.9', 'Runner version')
    same(read_json(site / 'release-version.json')['characterRevisions']['helia'], revision, 'Practice loader')
    for profile in PROFILES:
        if profile != 'desktop':
            verify(pack, profile, record['profiles'][profile])
    for library, files in read_json(GOLDEN.with_name('helia-v167.json'))['combat'].items():
        check_files(site / 'assets/combat' / library / 'helia', files)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--site', required=True, type=Path)
    verify_site(parser.parse_args().site)
