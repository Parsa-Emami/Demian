import argparse
import hashlib
from pathlib import Path

from PIL import Image, ImageOps

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, digest, frame_fingerprint, logical_frame, read_json
from check_helia_reference import GOLDEN, MANIFEST, POLICY, PROFILES, check_files, same
from check_helia_v168 import SEAL as PREVIOUS_SEAL, motion_hash, pixel_hash

REVISION = '16.9'
SEAL = GOLDEN.with_name('helia-v169.json')


def runner_stride_hash(atlas, sheet):
    result = hashlib.sha256()
    for state in ('run', 'sprint'):
        for direction in ('e', 'w'):
            for name in atlas['animations'][state]['framesByDirection'][direction]:
                result.update(bytes.fromhex(frame_fingerprint(logical_frame(sheet, atlas['frames'][name], 96))))
    return result.hexdigest()


def verify_slide(atlas, sheet):
    for facing in ('e', 'w'):
        def frames(name):
            route = atlas['animations'][name]['framesByDirection'][facing]
            for key in route:
                image = logical_frame(sheet, atlas['frames'][key], 96)
                yield ImageOps.mirror(image) if facing == 'w' else image

        contact = next(frames('run'))
        head = contact.crop((41, 27, 63, 43))
        slides = list(frames('slide'))
        same(list(frames('slide-enter')) == slides[:4], True, facing + ' entry')
        for index, route in enumerate(atlas['motion']['slideExitClips']):
            poses = list(frames(route))
            same(len(poses), 10, route + ' samples')
            same(poses[0] == slides[index], True, route + ' departure')
            same(poses[-1] == contact, True, route + ' run contact')
            if poses[0].getbbox()[1] < 43:
                raise ValueError(route + ' duck clearance')
            for pose in poses:
                same(pose.getbbox()[3], 90, route + ' ground')
                origin = pose.tobytes().find(head.crop((0, 0, 22, 1)).tobytes())
                y, x = divmod(origin // 4, 96)
                if origin < 0 or pose.crop((x, y, x + 22, y + 16)) != head:
                    raise ValueError(f'{route}/{facing} run face changed scale or pixels')


def verify_motion(root, profile, expected, *, revision=REVISION):
    path = atlas_path(root, 'helia', 16, profile)
    atlas = read_json(path)
    meta = atlas['meta']
    same(meta['artRevision'], revision, profile + ' revision')
    same(meta['variant'], profile, profile + ' variant')
    same(meta['animationContract'], read_json(CONTRACT)['id'], profile + ' contract')
    if profile == 'runner':
        same(atlas['motion'].get('phaseAwareGaitTransitions'), True, 'Runner stride handoff')
    same(motion_hash(atlas), expected['motionSha256'], f'{profile} {revision} poses, trim and timing')
    same(digest(path), expected['atlasSha256'], profile + ' atlas')
    same(meta['imageRevision'], expected['imageSha256'], profile + ' texture revision')
    texture = path.with_name(meta['image'])
    same(digest(texture), meta['imageRevision'], profile + ' texture')
    same(pixel_hash(texture), expected['rgbaSha256'], f'{profile} {revision} RGBA')
    with Image.open(texture) as source:
        sheet = source.convert('RGBA')
    for gait in ('walk', 'run', 'sprint'):
        clip = atlas['animations'][gait]
        same(clip['contactFrames'], [0, 16], gait + ' contacts')
        for d, route in clip['framesByDirection'].items():
            same(len(route), 32, gait + '/' + d)
            pixels = {frame_fingerprint(logical_frame(sheet, atlas['frames'][name], meta['frameSize']['w']))
                      for name in route}
            same(len(pixels), 32, gait + '/' + d + ' distinct poses')
    if profile == 'runner':
        same(runner_stride_hash(atlas, sheet), expected['stride168Sha256'], 'original Runner pixels')
        verify_slide(atlas, sheet)


def reference():
    record = read_json(SEAL)
    same(read_json(POLICY)['archivedDirectionalReference'], dict(character='helia', revision=REVISION,
         contract=read_json(CONTRACT)['id'], seal=SEAL.relative_to(ROOT).as_posix()), 'Practice policy')
    same(record['revision'], REVISION, 'Practice revision')
    same(record['character'], 'helia', 'Practice character')
    same(record['contractSha256'], digest(CONTRACT), 'motion contract')
    same(record['baselineSha256'], digest(GOLDEN), 'historical RC1')
    same(record['previousSha256'], digest(PREVIOUS_SEAL), '16.8 motion source')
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
