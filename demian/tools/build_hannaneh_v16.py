import argparse
from pathlib import Path
from tempfile import TemporaryDirectory

import cv2
import numpy as np
from PIL import Image

from audit_playable_human_animation import CONTRACT, atlas_path, audit_atlas
from build_helia_v16 import ROOT, digest, read, sheet, write
from build_helia_v164 import repack, visible_signature
from build_helia_v165 import sprint_pose
from build_helia_v166 import WAVE_SIDE, wave_arc
from build_helia_v166_final import REVISION as HELIA_REVISION, bridge_frames, build as build_reference
from build_helia_v166 import build as build_helia_practice
from build_helia_v16_rebuild import ART as HELIA_ART, rows, with_mirrors
from helia_motion_art import (
    PoseSpan, airborne, align_standing, box, breathe, grounded, grounded_bridge, offset,
    runner_motion, sample_keys, world_gaits, world_transitions,
)


DEFINITION = read(ROOT / 'resources/game/hannaneh-practice.json')
SLUG, MAJOR, REVISION = (DEFINITION[key] for key in ('slug', 'packVersion', 'artRevision'))
ART = ROOT / 'sources' / SLUG
PACK = ROOT / 'public/assets/characters' / SLUG
SEAL = ROOT / 'docs/character-standards/acceptance' / f'{SLUG}.json'
POLICY = ROOT / 'resources/game/character-generation-policy-v1.json'
MANIFEST = 'character_manifest_v4-v16.json'
WORLD_GROUPS = ('world-walk', 'world-gait', 'world-air', 'world-low-social', 'world-crawl')
NEAREST = Image.Resampling.NEAREST


def build_world(sheets, layout):
    source = {name: with_mirrors(rows(sheets, layout, name)) for name in WORLD_GROUPS}
    standing = dict(zip(layout['directions'], sheets['turnaround'], strict=True))
    actions = rows(sheets, layout, 'action-keys-v166')
    world = {}
    for direction, neutral in standing.items():
        steps = source['world-walk'][direction]
        idle = align_standing(neutral, steps[1])
        walk, run, sprint = world_gaits(direction, steps, source['world-gait'][direction])
        facing = {'e': 1, 'se': 1, 'ne': 1, 'w': -1, 'sw': -1, 'nw': -1}.get(direction, 0)
        sprint = [sprint_pose(pose, facing * (3 + index % 4), 2 + index % 3, facing)
                  for index, pose in enumerate(sprint)]
        crouch, crawl, slide, wave, win = source['world-low-social'][direction]
        brace, low_slide, dodge, greeting, salute = actions[direction]
        launch, apex, descend, impact = source['world-air'][direction]
        rest = breathe(idle, 8)
        transitions = world_transitions(idle, walk, run, sprint)
        transitions.update({
            'sprint-stop-b': grounded_bridge(sprint[8], idle, 8, run[9]),
            'walk-to-sprint-b': sample_keys([walk[8], run[9], sprint[10], sprint[8]], 6),
            'run-to-sprint-b': sample_keys([run[8], run[9], sprint[10], sprint[8]], 6),
        })
        air = airborne(crouch, launch, apex, descend, impact, brace, idle)
        for state, gait in (('walk', walk), ('run', run), ('sprint', sprint)):
            air['land-' + state] = grounded_bridge(impact, gait[0], 7, gait[2])
        palm_out = wave_arc(wave, WAVE_SIDE[direction], 8)
        palm_in = wave_arc(greeting, WAVE_SIDE[direction], -6)
        raised = sprint_pose(win, -3, 2, 0)
        world[direction] = {
            'idle': rest, 'walk': walk, 'run': run, 'sprint': sprint,
            'turn': sample_keys([walk[0], walk[3], brace, idle], 6),
            'crouch': sample_keys([idle, brace, crouch], 6),
            'crawl': sample_keys(source['world-crawl'][direction], 8, loop=True),
            'crawl-idle': breathe(crawl, 4),
            'slide': sample_keys([crouch, slide, low_slide, crawl], 8),
            'dodge': sample_keys([run[0], brace, dodge, walk[4], rest[1]], 8),
            'wave': sample_keys([idle, greeting, palm_out, palm_in, rest[-1]], 8),
            'salute': sample_keys([idle, greeting, salute, rest[1]], 8),
            'celebrate': sample_keys([idle, brace, wave, raised, win, rest[-2]], 12),
            'win': sample_keys([idle, brace, win, raised, palm_in, rest[-1]], 12),
            'skid': transitions['sprint-stop'], 'dash': sprint,
            **transitions, **air,
        }
    return world


def build_runner(sheets, world):
    east, west = (sheets['runner-' + facing] for facing in ('east', 'west'))
    slides = sheets['runner-slide']
    left_prepare, left_launch, left_apex, left_impact = west[24:28]
    left_rise = PoseSpan(left_launch, left_apex).sample(.45)
    left_descent = PoseSpan(left_apex, left_impact).sample(.56)
    plans = {
        'e': (east[:12], sheets['runner-east-sprint'], slides[:8], east[12:18], east[22], east[23]),
        'w': (west[:12], west[12:24], slides[8:],
              [left_prepare, left_launch, left_rise, left_apex, left_descent, left_impact],
              west[28], world['w']['win'][7]),
    }
    runner = {}
    for direction, (run, sprint, slides, keys, hit, victory) in plans.items():
        idle = world[direction]['idle'][0]
        walk = world[direction]['walk']
        prepare, _, _, _, _, impact = keys
        # The reference's east-sheet route reads authored air keys without mirroring them.
        authored_runner_sheet = {'runner-east': [*run, *keys]}
        gait = runner_motion(authored_runner_sheet, 'e', idle, walk, run, sprint, slides)
        contact = gait['run'][0]
        lean = -1 if direction == 'w' else 1
        brace = sprint_pose(impact, -5 * lean, 6, 0)
        recoil = sprint_pose(hit, -6 * lean, 4, 2)
        runner[direction] = {
            **gait, 'crouch': sample_keys([prepare, brace, impact], 4),
            'ready': [idle, gait['run-start'][1], prepare, gait['run-start'][2]],
            'skid': sample_keys([contact, recoil, brace, idle], 8),
            'dash': gait['sprint'][::4], 'turn': sample_keys([idle, prepare, contact], 6),
            'obstacle-hit': sample_keys([hit, recoil, brace, impact], 8),
            'stumble': sample_keys([hit, recoil, brace, contact], 8),
            'recover': sample_keys([impact, brace, prepare, contact], 8),
            'defeat': sample_keys([hit, recoil, prepare, brace, impact], 12),
            'record-break': sample_keys([idle, prepare, victory, sprint_pose(victory, 3 * lean, 2, 0),
                                         gait['idle'][3]], 16),
        }
    return runner


def register_frame(image, cell):
    frame = image.resize((cell, cell), NEAREST)
    pixels = np.asarray(frame).copy()
    _, labels, stats, _ = cv2.connectedComponentsWithStats(
        (pixels[:, :, 3] > 0).astype(np.uint8), connectivity=8)
    pixels[labels != 1 + stats[1:, cv2.CC_STAT_AREA].argmax()] = 0
    frame = Image.fromarray(pixels)
    ground = round(box(image)[3] * cell / image.height)
    if box(image)[3] == round(image.height * .94):
        ground = round(cell * .94)
    return offset(frame, 0, ground - box(frame)[3])


def fit_route(poses, count):
    return poses if len(poses) == count else sample_keys(poses, count)


def frame_name(group, state, direction, index):
    if group == 'side':
        return f'side_{state}_{direction}_{index:03d}'
    if state == 'idle' and index == 0:
        return f'world_{direction}_idle'
    return f'world_{direction}_{state}-{index:02d}'


def registered_routes(clips, poses, cell, group, minima):
    artwork = {}
    registered = {}

    def at_scale(frames):
        for frame in frames:
            key = id(frame)
            if key not in registered:
                registered[key] = (frame, register_frame(frame, cell))
            yield registered[key][1]

    for state, clip in clips.items():
        source = clip.get('sharedFrameSource', state)
        if state in ('salute', 'dodge') and state in poses['e']:
            source = state
            clip.pop('sharedFrameSource', None)
        routes = {}
        for direction, original in clip['framesByDirection'].items():
            canvas = poses[direction]
            keys = canvas[source]
            count = len(original)
            frames = list(at_scale(fit_route(keys, count)))
            minimum = minima.get(state, 0)
            if len(set(map(visible_signature, frames))) < minimum:
                first, last = frames[0], frames[-1]
                distinct = list({visible_signature(frame): frame for frame in frames[1:-1]}.values())
                passing = list(at_scale(canvas['walk'][2:4]))
                alternatives = [first, *distinct, last] if distinct else [first, *passing, last]
                if first.tobytes() == last.tobytes():
                    raise ValueError(f'{group}/{state}/{direction}: coincident route endpoints')
                frames = bridge_frames(alternatives, count)
            names = [frame_name(group, source, direction, index) for index in range(count)]
            for name, frame in zip(names, frames, strict=True):
                if name in artwork and artwork[name].tobytes() != frame.tobytes():
                    raise ValueError(f'{group}/{state}/{direction}: conflicting shared art {name}')
                artwork[name] = frame
            routes[direction] = names
        clip.update(framesByDirection=routes, frames=routes['e'])
    return artwork


def write_art(layout, contract, references, output):
    for filename, expected in layout['master'].items():
        if digest(ART / filename) != expected:
            raise ValueError(f'Master file changed: {filename}')
    sheets = {name: sheet(spec, ART) for name, spec in layout['sheets'].items()}
    world = build_world(sheets, layout)
    runner = build_runner(sheets, world)
    side = {direction: {**world[direction], **{name: runner[direction][name] for name in ('slide', 'crouch')},
                        'dodge': runner[direction]['slide']} for direction in ('e', 'w')}
    limits = read(HELIA_ART / 'v16.6.json')['profileLimits']
    profiles = {}
    for profile, cell in contract['geometry']['profileCells'].items():
        mode = 'runner' if profile == 'runner' else 'world'
        reference_path = atlas_path(references, 'helia', MAJOR, profile)
        atlas = read(reference_path)
        if atlas['meta']['artRevision'] != HELIA_REVISION or atlas['meta']['frameSize']['w'] != cell:
            raise ValueError(f'{profile}: expected the exact Helia {HELIA_REVISION} timing template')
        reference_hash = digest(reference_path)
        path = atlas_path(output, SLUG, MAJOR, profile)
        path.parent.mkdir(parents=True, exist_ok=True)
        image = 'sprites.webp' if mode == 'runner' else f'{SLUG}-spritesheet-v{MAJOR}-{profile}.webp'
        atlas['meta'].update(
            slug=SLUG, name=DEFINITION['displayName'], image=image,
            animationContract=contract['id'], referenceSha256=layout['referenceSha256'],
            motionReference={'artRevision': HELIA_REVISION, 'atlasSha256': reference_hash},
            sourceKeyPoseCount=sum(source['sourcePoseCount'] for source in layout['sheets'].values()),
        )
        artwork = registered_routes(atlas['animations'], runner if mode == 'runner' else world, cell,
                                    'side' if mode == 'runner' else 'world', contract[mode]['minimumDistinctFrames'])
        if mode == 'world':
            artwork.update(registered_routes(atlas['sideViewAnimations'], side, cell, 'side', {}))
        if mode == 'runner':
            for names in atlas['animations']['slide']['framesByDirection'].values():
                for name in names:
                    _, top, _, ground = box(artwork[name])
                    if ground - top > round(cell * .49):
                        raise ValueError(f'{name}: exceeds Runner slide clearance')
        repack(atlas, artwork, None, path, revision=REVISION, profile_limits=limits)
        seal = {'atlasSha256': digest(path), 'imageSha256': atlas['meta']['imageRevision']}
        result = audit_atlas(path, contract, SLUG, REVISION, profile, seal)
        if result['issues']:
            raise ValueError(f'{profile}: {result["issues"]}')
        profiles[profile] = seal
        print(f'{profile}: {len(atlas["frames"])} frames, {atlas["meta"]["decodedBytes"]} decoded bytes', flush=True)
    return profiles


def write_preview(output, filename, image, target):
    preview = image.crop(image.getbbox())
    preview.thumbnail((target, target), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (224, 224))
    canvas.paste(preview, ((224 - preview.width) // 2, (224 - preview.height) // 2))
    canvas.save(output / f'{SLUG}-{filename}-v{MAJOR}.png', optimize=True)


def build(output, references):
    layout, contract = read(ART / 'layout.json'), read(CONTRACT)
    profiles = write_art(layout, contract, references, output)
    manifests = output / 'manifests'
    manifests.mkdir(exist_ok=True)
    identity = f'{SLUG}_identity_contract_v16.json'
    write(manifests / MANIFEST, {
        'character_key': SLUG, 'display_name': DEFINITION['displayName'], 'production_status': 'practice_candidate',
        'pack_version': MAJOR, 'art_revision': REVISION, 'animation_contract': contract['id'],
        'identity_contract': identity, 'activation': {'enabled': False, 'scope': 'unranked-static-practice'},
        'animations': list(read(atlas_path(output, SLUG, MAJOR, 'mobile'))['animations']),
        'runtime': {
            'identity_manifest': identity, 'asset_manifest': MANIFEST,
            'atlas_targets': {profile: {'atlas': f'../{SLUG}-atlas-v{MAJOR}-{profile}.json',
                                        'image': f'../{SLUG}-spritesheet-v{MAJOR}-{profile}.webp'}
                              for profile in profiles if profile != 'runner'},
            'runner': {'atlas': f'../dino-run-v{MAJOR}/atlas.json', 'image': f'../dino-run-v{MAJOR}/sprites.webp'},
        },
    })
    write(manifests / identity, {
        'character_key': SLUG, 'art_revision': REVISION, 'identity': layout['identity'],
        'reference_sha256': layout['referenceSha256'], 'master_face_sha256': layout['master']['face-native.webp'],
        'turnaround_sha256': layout['master']['turnaround-native.webp'],
        'provenance': (ART / 'layout.json').relative_to(ROOT).as_posix(),
    })
    with Image.open(ART / 'turnaround-native.webp') as art:
        write_preview(output, 'preview', art.convert('RGBA').crop((0, 0, art.width // 4, art.height // 2)), 208)
    with Image.open(ART / 'face-native.webp') as art:
        write_preview(output, 'selection', art.convert('RGBA'), 208)
    return {
        'character': SLUG, 'status': 'practice-candidate', 'artRevision': REVISION, 'contract': contract['id'],
        'reference': read(POLICY)['reference'],
        'identity': {key: {'path': (ART / name).relative_to(ROOT).as_posix(), 'sha256': digest(ART / name)}
                     for key, name in (('masterFace', 'face-native.webp'), ('turnaround', 'turnaround-native.webp'),
                                       ('poseProvenance', 'layout.json'))},
        'profiles': profiles,
    }


def cli():
    parser = argparse.ArgumentParser()
    parser.add_argument('--verify', action='store_true')
    parser.add_argument('--helia-reference', type=Path)
    args = parser.parse_args()
    with TemporaryDirectory(prefix='demian-hannaneh-') as scratch:
        scratch = Path(scratch)
        reference = args.helia_reference or scratch / 'helia-reference'
        if not args.helia_reference:
            practice = scratch / 'helia-practice'
            build_helia_practice(practice)
            build_reference(reference, practice)
        output = scratch / 'verify' if args.verify else PACK
        seal = build(output, reference)
        if args.verify:
            def inventory(root):
                return {file.relative_to(root): digest(file) for file in root.rglob('*') if file.is_file()}

            if inventory(output) != inventory(PACK) or seal != read(SEAL):
                raise ValueError('Runtime pack or seal differs from regenerated art')
        else:
            SEAL.parent.mkdir(parents=True, exist_ok=True)
            write(SEAL, seal)


if __name__ == '__main__':
    cli()
