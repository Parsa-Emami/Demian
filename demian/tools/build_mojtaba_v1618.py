import argparse
from pathlib import Path

from PIL import Image, ImageDraw

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, audit_atlas, digest, read_json
from build_helia_v16 import write
from build_helia_v164 import repack
from build_helia_v1618 import read_lift, world_poses
from check_helia_reference import PRACTICE
from enforce_character_generation import check_world_locomotion
from helia_v1617_motion import AIR, GAITS, choreography, sequence
from mojtaba_v1618_art import SHEET, SOURCE, project

REVISION = '16.18'
SLUG = 'mojtaba'
MAJOR = 16
POLICY = ROOT / 'resources/game/character-generation-policy-v1.json'
OUTPUT = ROOT / 'public/assets/characters/mojtaba/practice-v16'
LIMITS = {
    'lite': (2048, 8), 'compact': (2048, 12), 'runtime': (3072, 26),
    'mobile': (4096, 36), 'desktop': (4096, 34), 'detail': (4096, 56), 'runner': (3072, 16),
}


def runner_poses(world):
    poses = choreography(True)
    for name in (*GAITS, 'tiptoe', 'run-to-sprint', 'run-to-sprint-b'):
        poses[name] = world[name]
    poses['dash'] = poses['sprint'][::4]
    run = poses['run'][0]
    poses['run-start'] = list(sequence(poses['idle'][0], run, 6))
    for name, peak in [('land', 2), ('hard-landing', 3)]:
        frames = poses[name]
        frames[peak:] = sequence(frames[peak], run, len(frames) - peak)
    for i, first in enumerate(poses['slide']):
        poses['slide-exit' + (f'-{i}' if i < 7 else '')] = list(sequence(first, run, 10))
    return poses


def accent(name, index, length):
    if name in ('win', 'celebrate', 'record-break'):
        if index in (2, length - 2):
            return 'raise'
        if 3 <= index < length - 2:
            return 'peace'
    if name.startswith('arena-') and name not in ('arena-guard', 'arena-recoil') and 2 <= index < length - 2:
        return 'spirit' if name == 'arena-power' else 'fire'
    return ''


def build_profile(output, profile, contract, world):
    runner = profile == 'runner'
    poses = runner_poses(world) if runner else world
    path = atlas_path(output, SLUG, MAJOR, profile)
    path.parent.mkdir(parents=True, exist_ok=True)
    layout = 'runtime' if profile == 'desktop' else profile
    baseline = atlas_path(PRACTICE, 'helia', MAJOR, layout)
    profiles = read_json(ROOT / 'docs/character-standards/cqa-01/helia-v1618.json')['profiles']
    if digest(baseline) != profiles[layout]['atlasSha256']:
        raise ValueError(f'Unsealed Helia motion baseline for {layout}')
    atlas = read_json(baseline)
    cell = contract['geometry']['profileCells'][profile]
    meta = atlas['meta']
    if meta['artRevision'] != ('16.9' if runner else REVISION):
        raise ValueError(f'Unexpected Helia motion baseline for {profile}')
    meta['motionReference'] = {'artRevision': meta['artRevision'], 'atlasSha256': profiles[profile]['atlasSha256']}
    meta.update(slug=SLUG, variant=profile, frameSize={'w': cell, 'h': cell}, name='MOJTABA / مجتبی',
                referenceSha256=digest(SHEET), motionSourceRevision='16.9',
                image='sprites.webp' if runner else f'mojtaba-spritesheet-v16-{profile}.webp')
    meta.pop('sourceKeyPoseCount', None)
    art, cache = {}, {}
    for group in ('animations', 'arenaAnimations'):
        for name, clip in atlas.get(group, {}).items():
            if runner and name == 'ready':
                continue
            for direction, keys in clip['framesByDirection'].items():
                for i, (key, pose) in enumerate(zip(keys, poses[name], strict=True)):
                    identity = (direction, pose, name in AIR, accent(name, i, len(keys)))
                    if identity not in cache:
                        cache[identity] = project(direction, pose, cell, *identity[2:], runner=runner)
                    art.setdefault(key, cache[identity])
    repack(atlas, art, None, path, revision=REVISION, profile_limits=LIMITS)
    return path


def write_masters(output, world):
    preview = project('s', world['idle'][0], 300, gesture='pockets')
    preview.crop((38, 64, 262, 288)).save(output / 'mojtaba-preview-v16.png')
    with Image.open(SHEET) as sheet:
        face = sheet.crop((125, 132, 419, 426)).convert('RGB')
    border = ImageDraw.Draw(face)
    border.polygon([(0, 0), (111, 0), (86, 23), (38, 23), (0, 29)], fill=(12, 14, 33))
    border.polygon([(214, 0), (294, 0), (294, 25), (239, 25)], fill=(12, 14, 33))
    face.save(SOURCE / 'face-native.webp', lossless=True, exact=True)
    face.resize((224, 224), Image.Resampling.LANCZOS).save(output / 'mojtaba-selection-v16.png')
    turn = Image.new('RGBA', (8 * 224, 224))
    for i, view in enumerate(('s', 'sw', 'w', 'nw', 'n', 'ne', 'e', 'se')):
        pose = project(view, world['idle'][0], 224, gesture='pockets')
        turn.paste(pose, (i * 224, 0))
    turn.save(SOURCE / 'turnaround-native.webp', lossless=True, exact=True)
    write(SOURCE / 'layout.json', {
        'character': SLUG, 'artRevision': REVISION, 'reference': SHEET.name, 'referenceSha256': digest(SHEET),
        'motionReference': 'Helia 16.18 world poses and arena, Helia 16.9 runner foot contacts',
        'identity': ['black curls, warm skin, full beard and moustache, black glasses',
                     'black tee and trousers, cream-soled black sneakers, watch on anatomical left wrist',
                     'shoulder-bound flame wings, ember punches, violet Pixel Spirit and victory sign'],
    })
    return {key: {'path': str((SOURCE / name).relative_to(ROOT)), 'sha256': digest(SOURCE / name)}
            for key, name in [('masterFace', 'face-native.webp'), ('turnaround', 'turnaround-native.webp'),
                              ('poseProvenance', 'layout.json')]}


def build(output):
    contract = read_json(CONTRACT)
    policy = read_json(POLICY)
    output.mkdir(parents=True, exist_ok=True)
    world = world_poses(read_lift(PRACTICE))
    identity = write_masters(output, world)
    profiles = {}
    for profile in contract['geometry']['profileCells']:
        path = build_profile(output, profile, contract, world)
        seal = {'atlasSha256': digest(path), 'imageSha256': read_json(path)['meta']['imageRevision']}
        result = audit_atlas(path, contract, SLUG, REVISION, profile, seal)
        if result['status'] != 'PASS':
            raise ValueError(f'{profile}: {result["issues"][:6]}')
        if profile != 'runner':
            check_world_locomotion(read_json(path), result, policy, contract)
        profiles[profile] = seal
        print(profile, result['decodedBytes'], flush=True)
    manifests = output / 'manifests'
    manifests.mkdir(parents=True, exist_ok=True)
    animations = list(read_json(atlas_path(output, SLUG, MAJOR, 'runtime'))['animations'])
    write(manifests / 'character_manifest_v4-v16.json', {
        'character_key': SLUG, 'display_name': 'MOJTABA / مجتبی',
        'production_status': 'practice_candidate', 'pack_version': MAJOR, 'art_revision': REVISION,
        'animation_contract': contract['id'], 'identity_contract': 'mojtaba_identity_contract_v16.json',
        'activation': {'enabled': False, 'scope': 'unranked-static-practice'},
        'animations': animations,
        'runtime': {
            'identity_manifest': 'mojtaba_identity_contract_v16.json',
            'asset_manifest': 'character_manifest_v4-v16.json',
            'atlas_targets': {profile: {'atlas': f'../{SLUG}-atlas-v{MAJOR}-{profile}.json',
                                        'image': f'../{SLUG}-spritesheet-v{MAJOR}-{profile}.webp'}
                              for profile in profiles if profile != 'runner'},
            'runner': {'atlas': f'../dino-run-v{MAJOR}/atlas.json', 'image': f'../dino-run-v{MAJOR}/sprites.webp'},
        },
    })
    write(manifests / 'mojtaba_identity_contract_v16.json', {
        'character_key': SLUG, 'art_revision': REVISION, 'identity': read_json(SOURCE / 'layout.json')['identity'],
        'reference_sha256': digest(SHEET),
        'master_face_sha256': identity['masterFace']['sha256'],
        'turnaround_sha256': identity['turnaround']['sha256'],
        'provenance': 'sources/mojtaba-v1618/layout.json',
    })
    seal = {
        'character': SLUG, 'status': 'practice-candidate', 'artRevision': REVISION,
        'contract': contract['id'], 'reference': policy['reference'], 'identity': identity, 'profiles': profiles,
    }
    seal_path = ROOT / 'docs/character-standards/acceptance' / f'{SLUG}.json'
    seal_path.parent.mkdir(parents=True, exist_ok=True)
    write(seal_path, seal)
    return seal


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, default=OUTPUT)
    build(parser.parse_args().out)
