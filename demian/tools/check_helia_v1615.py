import argparse
from pathlib import Path

from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, digest, logical_frame, read_json
from check_helia_reference import GOLDEN, MANIFEST, POLICY, PROFILES, check_files, same
from check_helia_v1610 import silhouette
from check_helia_v1613 import SEAL as PREVIOUS_SEAL, verify_motion as verify_profile
from helia_v1615_art import SHEET

REVISION = '16.15'
SEAL = GOLDEN.with_name('helia-v1615.json')


def verify_motion(root, profile, expected, *, revision=REVISION, arena_factory=None):
    verify_profile(root, profile, expected, revision=revision)
    path = atlas_path(root, 'helia', 16, profile)
    atlas = read_json(path)
    same(atlas['meta']['referenceSha256'], digest(SHEET), profile + ' sheet')
    cell = atlas['meta']['frameSize']['w']
    ground = round(cell * atlas['pivot']['y'])
    clips = atlas['animations']
    with Image.open(path.with_name(atlas['meta']['image'])) as source:
        pixels = source.convert('RGBA')
    if profile != 'runner':
        from helia_v1614_motion import arena_clips
        actions = (arena_factory or arena_clips)()
        arena = atlas['arenaAnimations']
        same(set(arena), {'arena-' + name for name in actions}, profile + ' Arena actions')
        for state, poses in actions.items():
            clip = arena['arena-' + state]
            same(clip['fps'], 30, state + ' timing')
            for facing in ('e', 'w'):
                keys = clip['framesByDirection'][facing]
                same(len(keys), len(poses), state + ' count')
                for key in keys:
                    image = logical_frame(pixels, atlas['frames'][key], cell)
                    x, y, right, bottom = silhouette(image, key)
                    if not (0 < x < right < cell and 0 < y < bottom <= ground):
                        raise ValueError(key + ' clipped Arena pose')
    for direction in clips['walk']['framesByDirection']:
        def frames(state):
            return [logical_frame(pixels, atlas['frames'][name], cell)
                    for name in clips[state]['framesByDirection'][direction]]

        label = profile + '/' + direction
        idle = frames('idle')[0]
        _, y, _, bottom = silhouette(idle, label + ' idle')
        same(bottom, ground, label + ' neutral contact')
        if abs(bottom - y - .7 * cell) > .045 * cell + 1:
            raise ValueError(label + ' neutral scale')
        for gait in ('walk', 'run', 'sprint'):
            cycle = frames(gait)
            same(clips[gait]['contactFrames'], [0, 16], gait + ' contacts')
            same(len(cycle), 32, label + ' cycle')
            same(len({image.tobytes() for image in cycle}), 32, label + ' distinct poses')
            if profile == 'runner':
                bounds = [silhouette(image, label + ' ' + gait) for image in cycle]
                for index, (left, top, right, foot) in enumerate(bounds):
                    if not 0 < left < right < cell or not 0 < top < foot <= ground:
                        raise ValueError(label + ' clipped pose')
                    if gait == 'walk' or index % 16 == 0:
                        same(foot, ground, label + ' Runner contact')
                    if abs(top - bounds[index - 1][1]) > 3:
                        raise ValueError(label + ' Runner vertical discontinuity')
                if gait == 'run':
                    for bridge in atlas['motion']['runHandoffClips']:
                        same(frames(bridge)[-1].tobytes(), cycle[0].tobytes(), label + ' ' + bridge)


def reference():
    record = read_json(SEAL)
    same(read_json(POLICY)['archivedPortraitReference'], dict(character='helia', revision=REVISION,
         contract=read_json(CONTRACT)['id'], seal=SEAL.relative_to(ROOT).as_posix()), 'Practice policy')
    same(record['character'], 'helia', 'Practice character')
    same(record['revision'], REVISION, 'Practice revision')
    same(record['artRevision'], REVISION, 'Practice art revision')
    same(record['contractSha256'], digest(CONTRACT), 'motion contract')
    same(record['baselineSha256'], digest(GOLDEN), 'historical RC1')
    same(record['previousSha256'], digest(PREVIOUS_SEAL), '16.13 baseline')
    same(record['referenceSha256'], digest(SHEET), 'sheet')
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
