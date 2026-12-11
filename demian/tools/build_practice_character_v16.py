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


POLICY = ROOT / 'resources/game/character-generation-policy-v1.json'
MANIFEST = 'character_manifest_v4-v16.json'
WORLD_GROUPS = ('world-walk', 'world-gait', 'world-air', 'world-low-social', 'world-crawl')
NEAREST = Image.Resampling.NEAREST


def build_world(sheets, layout):
    source = {name: rows(sheets, layout, name) for name in WORLD_GROUPS}
    if layout.get('requireDirectionalKeys'):
        directions = set(layout['directions'])
        for name, keys in source.items():
            if keys.keys() != directions:
                raise ValueError(f'{name}: explicit keys required for every direction')
    else:
        source = {name: with_mirrors(keys) for name, keys in source.items()}
    standing = dict(zip(layout['directions'], sheets['turnaround'], strict=True))
    actions = with_mirrors(rows(sheets, layout, 'action-keys-v166'))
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


def register_dense_route(keys, frames, count, cell):
    first, last = frames[0], frames[-1]
    seen = {visible_signature(first), visible_signature(last)}
    candidates = []
    for index, (start, end) in enumerate(zip(keys, keys[1:])):
        span = PoseSpan(start, end)
        for exposure in range(24):
            phase = exposure / 24
            frame = register_frame(span.sample(phase), cell)
            signature = visible_signature(frame)
            if signature not in seen:
                seen.add(signature)
                candidates.append((index + phase, frame))
    if len(candidates) < count - 2:
        raise ValueError(f'Only {len(candidates)} distinct intermediate poses for {count} exposures')
    route = [first]
    cursor = 0
    for exposure in range(1, count - 1):
        ideal = exposure * (len(keys) - 1) / (count - 1)
        end = len(candidates) - (count - 2 - exposure)
        match = min(range(cursor, end), key=lambda index: abs(candidates[index][0] - ideal))
        route.append(candidates[match][1])
        cursor = match + 1
    return [*route, last]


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
                try:
                    frames = bridge_frames(alternatives, count)
                except ValueError:
                    try:
                        frames = register_dense_route(keys, frames, count, cell)
                    except ValueError as error:
                        raise ValueError(f'{group}/{state}/{direction}/{cell}px: {error}') from error
            names = [frame_name(group, source, direction, index) for index in range(count)]
            for name, frame in zip(names, frames, strict=True):
                if name in artwork and artwork[name].tobytes() != frame.tobytes():
                    raise ValueError(f'{group}/{state}/{direction}: conflicting shared art {name}')
                artwork[name] = frame
            routes[direction] = names
        clip.update(framesByDirection=routes, frames=routes['e'])
    return artwork


def add_ability(atlas, artwork, world, sheets, layout, cell):
    if 'smile-bloom' not in sheets:
        return
    ability = layout['ability']
    state = ability['animation']
    count = 16
    gestures = rows(sheets, layout, 'smile-bloom')
    if gestures.keys() != {'s', 'se', 'sw'}:
        raise ValueError('Smile Bloom requires explicit S, SE and SW keys')
    routes = {}
    for direction, wave in atlas['animations']['wave']['framesByDirection'].items():
        if direction not in gestures:
            routes[direction] = [wave[index * len(wave) // count] for index in range(count)]
            continue
        idle = world[direction]['idle'][0]
        poses = sample_keys([idle, *gestures[direction], idle], count)
        names = [frame_name('world', state, direction, index) for index in range(count)]
        artwork.update(zip(names, (register_frame(pose, cell) for pose in poses), strict=True))
        routes[direction] = names
    atlas['animations'][state] = {'framesByDirection': routes, 'frames': routes['e'],
                                  'fps': count / ability['duration'], 'loop': False}
    atlas['abilities'] = [ability]


def compact_profile_palette(path, colors):
    with Image.open(path) as image:
        pixels = np.array(image.convert('RGBA'))
    visible = pixels[:, :, 3] != 0
    sample = Image.fromarray(pixels[visible][:, :3][::4][None, :, :])
    palette = sample.quantize(colors=colors, method=Image.Quantize.MEDIANCUT)
    indexed = Image.fromarray(pixels[:, :, :3]).quantize(palette=palette, dither=Image.Dither.NONE)
    pixels[visible, :3] = np.asarray(indexed.convert('RGB'))[visible]
    Image.fromarray(pixels).save(path, lossless=True, exact=True, method=6, quality=100)


def write_art(definition, art, layout, contract, references, output, load_sheets):
    slug, major, revision = (definition[key] for key in ('slug', 'packVersion', 'artRevision'))
    for filename, expected in layout['master'].items():
        if digest(art / filename) != expected:
            raise ValueError(f'Master file changed: {filename}')
    sheets = load_sheets(art, layout)
    world = build_world(sheets, layout)
    runner = build_runner(sheets, world)
    side = {direction: {**world[direction], **{name: runner[direction][name] for name in ('slide', 'crouch')},
                        'dodge': runner[direction]['slide']} for direction in ('e', 'w')}
    limits = read(HELIA_ART / 'v16.6.json')['profileLimits']
    profiles = {}
    for profile, cell in contract['geometry']['profileCells'].items():
        mode = 'runner' if profile == 'runner' else 'world'
        reference_path = atlas_path(references, 'helia', major, profile)
        atlas = read(reference_path)
        if atlas['meta']['artRevision'] != HELIA_REVISION or atlas['meta']['frameSize']['w'] != cell:
            raise ValueError(f'{profile}: expected the exact Helia {HELIA_REVISION} timing template')
        reference_hash = digest(reference_path)
        pinned = layout.get('motionReferenceAtlases')
        if pinned is not None and pinned.get(profile) != reference_hash:
            raise ValueError(f'{profile}: Helia RC1 reference hash mismatch')
        path = atlas_path(output, slug, major, profile)
        path.parent.mkdir(parents=True, exist_ok=True)
        image = 'sprites.webp' if mode == 'runner' else f'{slug}-spritesheet-v{major}-{profile}.webp'
        atlas['meta'].update(
            slug=slug, name=definition['displayName'], image=image,
            animationContract=contract['id'], referenceSha256=layout['referenceSha256'],
            motionReference={'artRevision': HELIA_REVISION, 'atlasSha256': reference_hash},
            sourceKeyPoseCount=sum(source['sourcePoseCount'] for source in layout['sheets'].values()),
        )
        artwork = registered_routes(atlas['animations'], runner if mode == 'runner' else world, cell,
                                    'side' if mode == 'runner' else 'world', contract[mode]['minimumDistinctFrames'])
        if mode == 'world':
            artwork.update(registered_routes(atlas['sideViewAnimations'], side, cell, 'side', {}))
            add_ability(atlas, artwork, world, sheets, layout, cell)
        if mode == 'runner':
            for names in atlas['animations']['slide']['framesByDirection'].values():
                for name in names:
                    _, top, _, ground = box(artwork[name])
                    if ground - top > round(cell * .49):
                        raise ValueError(f'{name}: exceeds Runner slide clearance')
        repack(atlas, artwork, None, path, revision=revision, profile_limits=limits)
        colors = layout.get('profilePaletteColors', {}).get(profile)
        if colors is not None:
            image_path = path.with_name(image)
            compact_profile_palette(image_path, colors)
            atlas['meta']['imageRevision'] = digest(image_path)
            write(path, atlas, compact=True)
        seal = {'atlasSha256': digest(path), 'imageSha256': atlas['meta']['imageRevision']}
        result = audit_atlas(path, contract, slug, revision, profile, seal)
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
    canvas.save(output / filename, optimize=True)


def load_registered_sheets(art, layout):
    return {name: sheet(spec, art) for name, spec in layout['sheets'].items()}


def build(definition, output, references, *, layout_path=None, load_sheets=load_registered_sheets):
    slug, major, revision = (definition[key] for key in ('slug', 'packVersion', 'artRevision'))
    layout_path = layout_path or ROOT / 'sources' / slug / 'layout.json'
    art = layout_path.parent
    layout, contract = read(layout_path), read(CONTRACT)
    profiles = write_art(definition, art, layout, contract, references, output, load_sheets)
    face_path = layout.get('masterFace', 'face-native.webp')
    turnaround_path = layout.get('masterTurnaround', 'turnaround-native.webp')
    manifests = output / 'manifests'
    manifests.mkdir(exist_ok=True)
    identity = f'{slug}_identity_contract_v16.json'
    active = read(ROOT / 'resources/game/character-art-registrations.json').get(slug, {}).get('artRevision') == revision
    activation = ({'enabled': True, 'scope': 'all-modes', 'basis': 'owner-authorized-art-release'} if active
                  else {'enabled': False, 'scope': 'unranked-static-practice'})
    write(manifests / MANIFEST, {
        'character_key': slug, 'display_name': definition['displayName'],
        'production_status': 'gold_standard_production' if active else 'practice_candidate',
        'pack_version': major, 'art_revision': revision, 'animation_contract': contract['id'],
        'identity_contract': identity, 'activation': activation,
        'animations': list(read(atlas_path(output, slug, major, 'mobile'))['animations']),
        'runtime': {
            'identity_manifest': identity, 'asset_manifest': MANIFEST,
            'atlas_targets': {profile: {'atlas': f'../{slug}-atlas-v{major}-{profile}.json',
                                        'image': f'../{slug}-spritesheet-v{major}-{profile}.webp'}
                              for profile in profiles if profile != 'runner'},
            'runner': {'atlas': f'../dino-run-v{major}/atlas.json', 'image': f'../dino-run-v{major}/sprites.webp'},
        },
    })
    write(manifests / identity, {
        'character_key': slug, 'art_revision': revision, 'identity': layout['identity'],
        'reference_sha256': layout['referenceSha256'], 'master_face_sha256': layout['master'][face_path],
        'turnaround_sha256': layout['master'][turnaround_path],
        'provenance': layout_path.relative_to(ROOT).as_posix(),
    })
    with Image.open(art / turnaround_path) as turnaround:
        front = turnaround.convert('RGBA').crop((0, 0, turnaround.width // 4, turnaround.height // 2))
        write_preview(output, f'{slug}-preview-v{major}.png', front, 208)
    with Image.open(art / face_path) as face:
        write_preview(output, f'{slug}-selection-v{major}.png', face.convert('RGBA'), 208)
    return {
        'character': slug, 'status': 'practice-candidate', 'artRevision': revision, 'contract': contract['id'],
        'reference': read(POLICY)['reference'],
        'identity': {key: {'path': (art / name).relative_to(ROOT).as_posix(), 'sha256': digest(art / name)}
                     for key, name in (('masterFace', face_path), ('turnaround', turnaround_path),
                                       ('poseProvenance', layout_path.name))},
        'profiles': profiles,
    }


def cli(slug, **build_options):
    definition = read(ROOT / 'resources/game' / f'{slug}-practice.json')
    pack = ROOT / 'public/assets/characters' / slug / definition.get('packDirectory', '')
    seal_path = ROOT / 'docs/character-standards/acceptance' / f'{slug}.json'
    parser = argparse.ArgumentParser()
    parser.add_argument('--verify', action='store_true')
    parser.add_argument('--helia-reference', type=Path)
    args = parser.parse_args()
    with TemporaryDirectory(prefix=f'demian-{slug}-') as scratch:
        scratch = Path(scratch)
        reference = args.helia_reference or scratch / 'helia-reference'
        if not args.helia_reference:
            practice = scratch / 'helia-practice'
            build_helia_practice(practice)
            build_reference(reference, practice)
        output = scratch / 'verify' if args.verify else pack
        seal = build(definition, output, reference, **build_options)
        if args.verify:
            files = [file.relative_to(output) for file in output.rglob('*') if file.is_file()]
            if any(not (pack / file).is_file() or digest(output / file) != digest(pack / file)
                   for file in files) or seal != read(seal_path):
                raise ValueError('Runtime pack or seal differs from regenerated art')
        else:
            seal_path.parent.mkdir(parents=True, exist_ok=True)
            write(seal_path, seal)
