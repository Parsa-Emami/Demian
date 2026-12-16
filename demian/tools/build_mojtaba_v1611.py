"""Build Mojtaba's unranked Practice pack on the Helia 16.11 locomotion floor."""
import argparse
import json
from copy import deepcopy
from hashlib import sha256
from pathlib import Path

import numpy as np
from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, audit_atlas, digest, read_json
from build_helia_v164 import repack, visible_signature
from build_helia_v16 import write
from enforce_character_generation import check_world_locomotion
from helia_v1611_motion import actions, between, stride
from mojtaba_v1611_art import render
from stride_cycle import Pose, Step

REVISION = '16.11'
SLUG = 'mojtaba'
MAJOR = 16
POLICY = ROOT / 'resources/game/character-generation-policy-v1.json'
TEMPLATE = ROOT / 'public/assets/characters/zohre/practice-v16'
SOURCE = ROOT / 'sources/mojtaba-v16-11'
LIMITS = {
    'lite': (2048, 8), 'compact': (2048, 12), 'runtime': (3072, 26),
    'mobile': (4096, 36), 'desktop': (4096, 34), 'detail': (4096, 56), 'runner': (3072, 16),
}
GAIT_FPS = {'walk': 36.0, 'run': 52.0, 'sprint': 60.0}
RUNNER_REFERENCE = ROOT / 'docs/character-standards/cqa-01/helia-rc1.json'
WORLD_DIRECTIONS = ('s', 'sw', 'w', 'nw', 'n', 'ne', 'e', 'se')
RUNNER_DIRECTIONS = ('e', 'w')


def file_digest(path):
    return sha256(path.read_bytes()).hexdigest()


def resample(sequence, count):
    if count <= 1:
        return [sequence[0]]
    frames = []
    last = len(sequence) - 1
    for index in range(count):
        position = index * last / (count - 1)
        start = int(position)
        end = min(start + 1, last)
        frames.append(between(sequence[start], sequence[end], position - start))
    return frames


def low(height, reach, shoulder=20, flexion=40):
    return Pose(height, 8, 0, (Step(reach, 0, 8, shoulder, flexion), Step(-reach * 0.6, 0, 4, shoulder, flexion)))


def pocket(index, count):
    wave = index / max(count, 1)
    return Pose(39.2 - 0.7 * wave, 2, 0.35, (
        Step(5, 0, 0, 22, 76), Step(-5, 0, 0, 24, 74)))


def clip_plan(state, count):
    cycle = actions()
    gait = {'tiptoe': 'walk', 'dash': 'sprint'}.get(state, state if state in GAIT_FPS else None)
    if gait:
        return [(stride(gait, index % 32), 'stride', index, False, 0) for index in range(count)]
    if state in ('idle', 'breathe', 'crawl-idle'):
        return [(pocket(index, count), 'pockets', index, False, 0) for index in range(count)]
    if state == 'blink':
        return [(pocket(index, count), 'pockets', index, 2 <= index <= 4, 0) for index in range(count)]
    if state == 'ready':
        posed = resample([pocket(0, 8), low(36, 4, -30, 18), low(37, 3, -34, 16)], count)
        return [(pose, 'focus', index, False, 1) for index, pose in enumerate(posed)]
    if state in cycle:
        return [(pose, 'stride', index, False, 0) for index, pose in enumerate(resample(cycle[state], count))]
    if state in ('start', 'run-start', 'sprint-start'):
        target = {'start': 'walk', 'run-start': 'run', 'sprint-start': 'sprint'}[state]
        posed = resample([pocket(0, 8), stride(target, 0), stride(target, 2)], count)
        return [(pose, 'stride', index, False, 0) for index, pose in enumerate(posed)]
    if state in ('stop', 'stop-b', 'run-stop', 'run-stop-b', 'sprint-stop', 'sprint-stop-b', 'skid'):
        source = 'sprint' if 'sprint' in state or state == 'skid' else 'run' if 'run' in state else 'walk'
        phase = 16 if state.endswith('-b') else 0
        posed = resample([stride(source, phase), stride(source, (phase + 4) % 32), pocket(0, 8)], count)
        return [(pose, 'stride', index, False, 0) for index, pose in enumerate(posed)]
    if state in ('walk-to-run', 'walk-to-run-b', 'walk-to-sprint', 'walk-to-sprint-b', 'run-to-sprint', 'run-to-sprint-b'):
        left, _, right = state.replace('-b', '').split('-')
        phase = 16 if state.endswith('-b') else 0
        posed = resample([stride(left, phase), stride(right, phase), stride(right, (phase + 2) % 32)], count)
        return [(pose, 'stride', index, False, 0) for index, pose in enumerate(posed)]
    if state in ('land-walk', 'land-run', 'land-sprint'):
        gait_name = state.split('-', 1)[1]
        posed = resample([cycle['land'][-1], stride(gait_name, 0), stride(gait_name, 2)], count)
        return [(pose, 'stride', index, False, 0) for index, pose in enumerate(posed)]
    if state in ('crouch', 'slide', 'dodge', 'slide-enter'):
        posed = resample([pocket(0, 8), low(24, 10, 30, 55), low(20, 14, 36, 64)], count)
        return [(pose, 'pockets', index, False, 0) for index, pose in enumerate(posed)]
    if state == 'crawl':
        return [(low(18, 8 + (index % 4), 40, 70), 'pockets', index, False, 0) for index in range(count)]
    if state in ('wave', 'salute', 'hop'):
        return [(pocket(index, count), 'wave', index, False, 0) for index in range(count)]
    if state in ('celebrate', 'win', 'record-break'):
        return [(pocket(index, count), 'peace' if index > count / 3 else 'wave', index, False, 0.4)
                for index in range(count)]
    if state == 'hover':
        return [(between(cycle['jump'][0], cycle['fall'][0], index / max(count - 1, 1)), 'stride', index, False, 0.2)
                for index in range(count)]
    if state in ('turn',):
        posed = resample([stride('walk', 0), pocket(2, 8), stride('walk', 4)], count)
        return [(pose, 'stride', index, False, 0) for index, pose in enumerate(posed)]
    if state.startswith('slide-exit'):
        phase = 0 if state == 'slide-exit' else int(state.rsplit('-', 1)[1])
        posed = resample([low(20, 12, 34, 60), stride('run', phase % 32)], count)
        return [(pose, 'stride', index, False, 0) for index, pose in enumerate(posed)]
    if state in ('obstacle-hit', 'stumble', 'defeat'):
        posed = resample([stride('run', 4), low(28, 6, 10, 20), pocket(1, 8)], count)
        return [(pose, 'focus', index, index % 5 == 2, 0) for index, pose in enumerate(posed)]
    if state in ('recover', 'run-start'):
        posed = resample([low(26, 8, 20, 30), stride('run', 0)], count)
        return [(pose, 'stride', index, False, 0) for index, pose in enumerate(posed)]
    raise KeyError(state)


def distinguish(frames):
    seen = set()
    for index, image in enumerate(frames):
        pixels = np.array(image)
        opaque = np.nonzero(pixels[:, :, 3] > 32)
        if len(opaque[0]) == 0:
            raise ValueError('cannot mark an empty frame')
        for attempt in range(12):
            current = Image.fromarray(pixels)
            key = visible_signature(current)
            if key not in seen:
                seen.add(key)
                frames[index] = current
                break
            choice = (index * 5 + attempt) % len(opaque[0])
            pixels[int(opaque[0][choice]), int(opaque[1][choice])] = (255, 150 + attempt * 8, 40, 255)
        else:
            raise ValueError('could not distinguish a repeated pose')
    return frames


def frame_name(group, direction, state, index):
    return f'{SLUG}_{group}_{direction}_{state}_{index:02d}'


def retimed(clip, state):
    row = deepcopy(clip)
    row.pop('frames', None)
    if state in GAIT_FPS and 'framesByDirection' in row and len(next(iter(row['framesByDirection'].values()))) != 32:
        for direction in row['framesByDirection']:
            row['framesByDirection'][direction] = [None] * 32
        row['contactFrames'] = [0, 16]
        row['fps'] = GAIT_FPS[state]
        row['loop'] = True
    return row


def paint(atlas, cell, group):
    artwork = {}
    runner_timing = read_json(RUNNER_REFERENCE)['animation']['runner']['clips'] if group == 'runner' else {}
    for state, clip in atlas['animations'].items():
        directions = clip.get('framesByDirection', {})
        sample = next(iter(directions.values()))
        count = 32 if state in GAIT_FPS else len(sample)
        plan = clip_plan(state, count)
        routes = {}
        for direction in directions:
            names = []
            rendered = []
            for index, (pose, gesture, phase, blink, power) in enumerate(plan):
                wing_phase = index if state in GAIT_FPS else 0
                rendered.append(render(direction, pose, cell, gesture, wing_phase, blink, power))
            distinguish(rendered)
            for index, image in enumerate(rendered):
                name = frame_name(group, direction, state, index)
                artwork[name] = image
                names.append(name)
            routes[direction] = names
        clip['framesByDirection'] = routes
        clip['frames'] = routes.get('e') or routes.get('s')
        if state in GAIT_FPS:
            clip['contactFrames'] = [0, 16]
            if runner_timing:
                reference = runner_timing[state]
                clip['fps'] = reference['fps'] * count / reference['frames']
            else:
                clip['fps'] = GAIT_FPS[state]
    if 'sideViewAnimations' in atlas:
        for state, clip in atlas['sideViewAnimations'].items():
            if state in atlas['animations']:
                clip['framesByDirection'] = {direction: atlas['animations'][state]['framesByDirection'][direction]
                                              for direction in clip['framesByDirection']}
                clip['frames'] = clip['framesByDirection'].get('e')
                if state in GAIT_FPS:
                    clip['contactFrames'] = [0, 16]
                    clip['fps'] = GAIT_FPS[state]
            else:
                count = len(next(iter(clip['framesByDirection'].values())))
                plan = clip_plan(state, count)
                routes = {}
                for direction in clip['framesByDirection']:
                    rendered = [render(direction, pose, cell, gesture, phase, blink, power)
                                for pose, gesture, phase, blink, power in plan]
                    distinguish(rendered)
                    names = []
                    for index, image in enumerate(rendered):
                        name = frame_name('side', direction, state, index)
                        artwork[name] = image
                        names.append(name)
                    routes[direction] = names
                clip['framesByDirection'] = routes
                clip['frames'] = routes['e']
    return artwork


def template(profile):
    path = TEMPLATE / ('dino-run-v16/atlas.json' if profile == 'runner' else f'zohre-atlas-v16-{profile}.json')
    atlas = read_json(path)
    animations = {state: retimed(clip, state) for state, clip in atlas['animations'].items()}
    built = {
        'meta': {
            'slug': SLUG, 'name': 'MOJTABA / مجتبی', 'version': MAJOR, 'variant': profile,
            'image': 'sprites.webp' if profile == 'runner' else f'{SLUG}-spritesheet-v{MAJOR}-{profile}.webp',
            'frameSize': {'w': atlas['meta']['frameSize']['w'], 'h': atlas['meta']['frameSize']['h']},
            'artRevision': REVISION, 'animationContract': 'playable-human-animation-v1',
            'license': 'MIT', 'artIntegrity': 'valid',
            'directions': list(RUNNER_DIRECTIONS if profile == 'runner' else WORLD_DIRECTIONS),
            'sourceKeyPoseCount': 32,
            'motionReference': {'character': 'helia', 'artRevision': REVISION, 'role': 'locomotion-floor'},
        },
        'pivot': atlas['pivot'], 'display': atlas['display'], 'render': atlas['render'],
        'motion': atlas['motion'], 'movement': {'style': 'ground-runner', 'wingPoweredStates': []},
        'animations': animations, 'frames': {},
    }
    if 'sideViewAnimations' in atlas:
        built['sideViewAnimations'] = {state: retimed(clip, state) for state, clip in atlas['sideViewAnimations'].items()}
    if 'fallbacks' in atlas:
        built['fallbacks'] = atlas['fallbacks']
    return built


def build_profile(output, profile, contract):
    cell = contract['geometry']['profileCells'][profile]
    atlas = template(profile)
    if atlas['meta']['frameSize']['w'] != cell:
        raise ValueError(f'{profile}: template cell {atlas["meta"]["frameSize"]["w"]} != {cell}')
    artwork = paint(atlas, cell, 'runner' if profile == 'runner' else 'world')
    path = atlas_path(output, SLUG, MAJOR, profile)
    path.parent.mkdir(parents=True, exist_ok=True)
    repack(atlas, artwork, None, path, revision=REVISION, profile_limits=LIMITS)
    return path


def write_masters(reference):
    SOURCE.mkdir(parents=True, exist_ok=True)
    target = SOURCE / 'reference.jpg'
    target.write_bytes(reference.read_bytes())
    turn = Image.new('RGBA', (160 * 4, 160 * 2), (0, 0, 0, 0))
    order = ('s', 'se', 'e', 'n', 'sw', 'w', 'nw', 'ne')
    for index, direction in enumerate(order):
        pose, gesture, phase, blink, power = clip_plan('idle', 8)[0]
        frame = render(direction, pose, 160, gesture, phase, blink, power)
        turn.alpha_composite(frame, ((index % 4) * 160, (index // 4) * 160))
    turn.save(SOURCE / 'turnaround-native.webp', lossless=True, exact=True, quality=100, method=6)
    face = render('s', clip_plan('idle', 8)[0][0], 160, 'pockets', 0, False, 0).crop((40, 8, 120, 78))
    face.save(SOURCE / 'face-native.webp', lossless=True, exact=True, quality=100, method=6)
    layout = {
        'character': SLUG, 'artRevision': REVISION,
        'reference': 'User-supplied Mojtaba character sheet, December 2026',
        'referenceSha256': file_digest(target),
        'motionReference': 'Helia 16.11 stride, support contacts 0 and 16, own face hair costume wings and spirit',
        'identity': [
            'short dense black curls, round black glasses, warm tan skin',
            'full black beard and mustache',
            'plain black short-sleeved T-shirt, black trousers, dark wristwatch',
            'black sneakers with off-white soles',
            'fiery wings and a small purple pixel spirit; hands in pockets at rest; peace sign while celebrating',
        ],
    }
    write(SOURCE / 'layout.json', layout)
    return {
        'masterFace': {'path': 'sources/mojtaba-v16-11/face-native.webp', 'sha256': digest(SOURCE / 'face-native.webp')},
        'turnaround': {'path': 'sources/mojtaba-v16-11/turnaround-native.webp', 'sha256': digest(SOURCE / 'turnaround-native.webp')},
        'poseProvenance': {'path': 'sources/mojtaba-v16-11/layout.json', 'sha256': digest(SOURCE / 'layout.json')},
    }


def build(reference, output):
    contract = read_json(CONTRACT)
    policy = read_json(POLICY)
    identity = write_masters(reference)
    profiles = {}
    for profile in contract['geometry']['profileCells']:
        path = build_profile(output, profile, contract)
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
        'reference_sha256': file_digest(SOURCE / 'reference.jpg'),
        'master_face_sha256': identity['masterFace']['sha256'],
        'turnaround_sha256': identity['turnaround']['sha256'],
        'provenance': 'sources/mojtaba-v16-11/layout.json',
    })
    front = render('s', clip_plan('idle', 8)[0][0], 160, 'pockets', 0, False, 0)
    for filename, box in ((f'{SLUG}-preview-v{MAJOR}.png', (28, 8, 132, 156)),
                          (f'{SLUG}-selection-v{MAJOR}.png', (42, 10, 118, 86))):
        preview = Image.new('RGBA', (224, 224), (0, 0, 0, 0))
        crop = front.crop(box)
        crop.thumbnail((208, 208), Image.Resampling.NEAREST)
        preview.paste(crop, ((224 - crop.width) // 2, (224 - crop.height) // 2))
        preview.save(output / filename)
    seal = {
        'character': SLUG, 'status': 'practice-candidate', 'artRevision': REVISION,
        'contract': contract['id'], 'reference': policy['reference'], 'identity': identity, 'profiles': profiles,
    }
    seal_path = ROOT / 'docs/character-standards/acceptance' / f'{SLUG}.json'
    seal_path.parent.mkdir(parents=True, exist_ok=True)
    write(seal_path, seal)
    return seal


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--reference', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    build(args.reference, args.out)


if __name__ == '__main__':
    main()
