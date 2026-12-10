import argparse
from hashlib import sha256
from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory

import cv2
import numpy as np
from PIL import Image, ImageOps

from audit_playable_human_animation import CONTRACT, atlas_path, audit_atlas
from build_helia_v16 import ROOT, digest, read, write
from build_helia_v164 import repack
from build_helia_v166 import SPEC
from enforce_character_generation import POLICY_PATH
from helia_motion_art import (PoseSpan, airborne, box, compress, forward_lean, grounded,
                              grounded_bridge, offset, sample_keys, world_transitions)

SOURCE = ROOT / 'sources/hannaneh-v167'
TARGET = ROOT / 'public/assets/characters/hannaneh'
SEAL = ROOT / 'docs/character-standards/acceptance/hannaneh.json'
NAME = 'HANNANEH / حنانه'
REVISION = '16.7'
HERO = 'hannaneh-selection-hero-v16-7.webp'
PORTRAITS = (HERO, 'hannaneh-selection-v16.png', 'hannaneh-preview-v16.png')
CELL, FLOOR, BODY = 160, 150, 112
TURNAROUND = ('s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw')
CARDINALS = ('s', 'n', 'e', 'w')
DIAGONALS = ('se', 'ne', 'nw', 'sw')
GAITS = ('walk', 'run', 'sprint')
BEARING = dict(zip(TURNAROUND, (0, .7, 1, .7, 0, -.7, -1, -.7), strict=True))
OPAQUE = [0] * 144 + [255] * 112


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def isolate(image):
    pixels = np.array(image)
    _, labels, stats, _ = cv2.connectedComponentsWithStats((pixels[:, :, 3] >= 144).astype(np.uint8))
    require(len(stats) > 1, 'Empty source crop')
    main = 1 + stats[1:, cv2.CC_STAT_AREA].argmax()
    pixels[labels != main] = 0
    pixels[labels == main, 3] = 255
    sprite = Image.fromarray(pixels)
    return sprite.crop(sprite.getbbox())


def read_art(layout):
    tiles = {}
    for name, spec in layout['sheets'].items():
        path = SOURCE / spec['file']
        require(digest(path) == spec['sha256'], f'Source hash mismatch: {name}')
        with Image.open(path) as raw:
            sheet = raw.convert('RGBA')
        require(list(sheet.size) == spec['size'] and sheet.getchannel('A').getextrema() == (0, 255),
                f'Invalid source dimensions or alpha: {name}')
        if 'boxes' in spec:
            tiles[name] = [[isolate(sheet.crop(tuple(bounds))) for bounds in row] for row in spec['boxes']]
        else:
            tiles[name] = isolate(sheet)
    return tiles


def gait_root(sprite):
    alpha = np.asarray(sprite.getchannel('A'))
    hip = alpha[round(sprite.height * .51):round(sprite.height * .66)]
    return float(np.median(np.nonzero(hip)[1])) + .5


def register(sprite, scale, *, lift=0, gait=False):
    size = tuple(round(axis * scale) for axis in sprite.size)
    sprite = sprite.resize(size, Image.Resampling.BOX)
    sprite.putalpha(sprite.getchannel('A').point(OPAQUE))
    frame = Image.new('RGBA', (CELL, CELL))
    x = round(CELL / 2 - (gait_root(sprite) if gait else sprite.width / 2))
    y = FLOOR - sprite.height - lift
    require(x > 0 and x + sprite.width < CELL and y > 0, 'Invalid source registration')
    frame.paste(sprite, (x, y))
    return grounded(frame, lift)


def register_row(samples, standing=None, *, gait=False):
    standing = standing or median(sprite.height for sprite in samples)
    return [register(sprite, BODY / standing, gait=gait) for sprite in samples]


def leg_drive(keys, direction, *, sprint=False, runner=False):
    if runner:
        lean = (1, .7, .5, .8) * 2
        clearance = (0, 0, 1, 4 if sprint else 3) * 2
    else:
        lean = (1, .6, 1, .8)
        clearance = (0, 0, 0, 3)
    reach = (2 if sprint else 1) * BEARING[direction]
    return [grounded(forward_lean(pose, reach * phase), lift)
            for pose, phase, lift in zip(keys, lean, clearance, strict=True)]


def grounded_loop(frame, count):
    keys = [(0, 0), (.045, -3), (.08, -2), (.055, 1), (.03, 3), (.012, 2)]
    return [grounded(forward_lean(compress(frame, amount), lean)) for amount, lean in keys[:count]]


def jump_exposures(air, direction):
    arc = air['jump']
    direction = BEARING[direction] or 1
    arc[2:6] = [grounded(forward_lean(frame, direction * lean), lift)
                for frame, lean, lift in zip(arc[2:6], (-2, -1, 2, 3), (3, 5, 6, 4), strict=True)]
    arc[6] = grounded(PoseSpan(arc[5], arc[7]).sample(.55), 2)
    return air


def action_views(rows, southeast):
    south, north, east, northeast = rows
    return {'s': south, 'se': southeast, 'e': east, 'ne': northeast, 'n': north,
            'nw': [ImageOps.mirror(key) for key in northeast],
            'w': [ImageOps.mirror(key) for key in east],
            'sw': [ImageOps.mirror(key) for key in southeast]}


def world_poses(art):
    neutral = dict(zip(TURNAROUND, sum(art['turnaround'], []), strict=True))
    walk = dict(zip(CARDINALS + DIAGONALS, art['walk'] + art['diagonal-walk'], strict=True))
    diagonal_run = dict(zip(DIAGONALS, art['diagonal'], strict=True))
    diagonal_sprint = dict(zip(DIAGONALS, art['diagonal-sprint'], strict=True))
    utility = dict(zip(CARDINALS + DIAGONALS, art['utility'] + art['diagonal-utility'], strict=True))
    air_sources = dict(zip(('s', 'n', 'se', 'ne'), art['world-air'], strict=True))
    runner_actions = dict(zip(('e', 'w'), (art['runner-actions'][:2], art['runner-actions'][2:]), strict=True))
    slide_right, dodge_left, wave_front, celebration = art['actions']
    slides = action_views(art['slides'], slide_right)
    dodges = action_views(art['dodges'], [ImageOps.mirror(key) for key in dodge_left])
    dodges['sw'] = dodge_left
    salutes = dict(zip(TURNAROUND, art['salute-east'] + art['salute-west'], strict=True))

    for direction in TURNAROUND:
        idle = register_row([neutral[direction]])[0]
        walk_keys = register_row(walk[direction], gait=True)
        if direction in ('s', 'n'):
            row = 0 if direction == 's' else 1
            run_keys = leg_drive(register_row(art['cardinal-gaits'][row], gait=True), direction)
            sprint_row = art['cardinal-gaits'][row + 2]
            sprint_keys = leg_drive(register_row(sprint_row, max(key.height for key in sprint_row), gait=True),
                                    direction, sprint=True)
        elif direction in ('e', 'w'):
            run_art, sprint_art = side_gaits(art, direction)
            run_keys = leg_drive(run_art, direction, runner=True)
            sprint_keys = leg_drive(sprint_art, direction, sprint=True, runner=True)
        else:
            run_keys = leg_drive(register_row(diagonal_run[direction], gait=True), direction)
            sprint_keys = leg_drive(register_row(diagonal_sprint[direction], gait=True), direction, sprint=True)
        sprint_keys[0] = grounded(forward_lean(compress(sprint_keys[0], .035), 2 * BEARING[direction]))
        opposite = len(sprint_keys) // 2
        sprint_keys[opposite] = grounded(forward_lean(compress(sprint_keys[opposite], .035), 2 * BEARING[direction]))
        walks, runs, sprints = (sample_keys(keys, 16, loop=True) for keys in (walk_keys, run_keys, sprint_keys))

        utility_row = utility[direction]
        crouch, crawl, hand, fist = register_row(utility_row, median(key.height for key in utility_row[2:]))
        right = BEARING[direction] >= 0
        slide_raw, dodge_raw = slides[direction], dodges[direction]
        slide = register_row(slide_raw, max(key.height for key in (slide_raw[0], slide_raw[3])))
        dodge = register_row(dodge_raw, max(key.height for key in (dodge_raw[0], dodge_raw[3])))
        if direction == 's':
            _, raise_hand, hand, lower_hand = register_row(wave_front)
            prepare_win, fist, both_arms, settle_win = register_row(celebration)
        else:
            raise_hand = PoseSpan(idle, hand).sample(.64)
            lower_hand = grounded(forward_lean(hand, -3 if right else 3))
            prepare_win, both_arms, settle_win = walk_keys[1], forward_lean(fist, 4 if right else -4), dodge[3]

        if direction in ('e', 'w'):
            air_row = runner_actions[direction][0]
            _, launch, apex, impact = register_row(air_row, max(key.height for key in air_row))
            descend = PoseSpan(apex, impact).sample(.65)
        else:
            facing = {'sw': 'se', 'nw': 'ne'}.get(direction, direction)
            air_row = air_sources[facing]
            if facing != direction:
                air_row = [ImageOps.mirror(pose) for pose in air_row]
            impact, launch, apex, descend = register_row(air_row, max(key.height for key in air_row))
        air = jump_exposures(
            airborne(crouch, grounded(launch, 1), grounded(apex, 4), grounded(descend, 2), impact, crouch, idle),
            direction,
        )
        transitions = world_transitions(idle, walks, runs, sprints)
        for suffix, contact in (('', 0), ('-b', 8)):
            transitions['sprint-stop' + suffix] = grounded_bridge(sprints[contact], idle, 8, dodge[0])
            transitions['run-to-sprint' + suffix] = grounded_bridge(runs[contact], sprints[contact], 6, compress(runs[contact + 1], .09))
        rest = [.018, .035, .055, .036, .02, .008, .028]
        idle_frames = [idle, *[grounded(forward_lean(compress(idle, amount), lean))
                               for amount, lean in zip(rest, (0, -2, -2, 1, 3, 2, 1), strict=True)]]
        low_idle = grounded_loop(crawl, 4)
        crawl_steps = [low_idle[0], forward_lean(compress(crawl, .04), 3 * BEARING[direction]),
                       offset(compress(crawl, .08), 1 + 3 * BEARING[direction], 0), low_idle[2]]
        wave = sample_keys([idle, raise_hand, hand, lower_hand, offset(idle, 1, 0)], 8)
        salute = sample_keys([idle, *register_row(salutes[direction])], 8)
        victory = sample_keys([idle, prepare_win, fist, settle_win, offset(idle, -1, 0)], 12)
        celebrate = sample_keys([idle, prepare_win, both_arms, fist, settle_win], 12)
        yield direction, {
            'idle': idle_frames, 'breathe': idle_frames, 'blink': idle_frames, 'ready': idle_frames,
            'walk': walks, 'tiptoe': walks, 'run': runs, 'sprint': sprints, 'dash': sprints,
            'turn': grounded_bridge(idle, walks[0], 6, walk_keys[1]), 'skid': transitions['sprint-stop'],
            'crouch': grounded_loop(crouch, 6), 'crawl-idle': low_idle,
            'crawl': sample_keys(crawl_steps, 8, loop=True),
            'slide': sample_keys([slide[0], slide[1], slide[2], compress(slide[2], .08), slide[3]], 8),
            'dodge': sample_keys(dodge, 8), 'wave': wave, 'salute': salute, 'win': victory, 'celebrate': celebrate,
            **transitions, **air, 'hop': air['jump'], 'hover': air['jump'],
            **{f'land-{gait}': grounded_bridge(impact, frames[0], 7, crouch)
               for gait, frames in zip(GAITS, (walks, runs, sprints), strict=True)},
        }


def side_gaits(art, direction):
    sheet = art['runner-east' if direction == 'e' else 'runner-west']
    run, sprint = sheet[0] + sheet[1], sheet[2] + sheet[3]
    standing = median(key.height for key in run)
    return tuple(register_row(keys, standing, gait=True) for keys in (run, sprint))


def runner_poses(art, world):
    for direction, actions in (('e', art['runner-actions'][:2]), ('w', art['runner-actions'][2:])):
        idle = world[direction]['idle'][0]
        basic, sprint_art = side_gaits(art, direction)
        run_keys = leg_drive(basic, direction, runner=True)
        sprint_keys = leg_drive(sprint_art, direction, sprint=True, runner=True)
        for index in (0, 4):
            sprint_keys[index] = grounded(compress(sprint_keys[index], .05))
        run, sprint = (sample_keys(keys, 32, loop=True) for keys in (run_keys, sprint_keys))
        sign = BEARING[direction]
        normal = max(key.height for key in actions[0])
        prepare, launch, apex, impact = register_row(actions[0], normal)
        duck, skid, hit, recover = register_row(actions[1], normal)
        crouch = compress(duck, .23)
        low_slide = compress(skid, .26)
        slides = sample_keys([low_slide, forward_lean(compress(low_slide, .08), sign * 7),
                              offset(low_slide, sign * 3, 0), compress(low_slide, .045)], 8)
        descend = PoseSpan(apex, impact).sample(.63)
        air = jump_exposures(airborne(prepare, grounded(launch, 1), grounded(apex, 4), descend,
                                     impact, crouch, run[0]), direction)
        exits = {f'slide-exit-{index}': grounded_bridge(frame, run[0], 6, recover)
                 for index, frame in enumerate(slides[:-1])}
        dodge = sample_keys([run[0], compress(duck, .12), hit, recover], 8)
        record = sample_keys([idle, world[direction]['win'][5], world[direction]['celebrate'][4],
                              world[direction]['win'][8], offset(idle, -3 * sign, 0)], 16)
        yield direction, {
            **air, **exits, 'idle': world[direction]['idle'], 'breathe': world[direction]['idle'],
            'blink': world[direction]['idle'], 'walk': world[direction]['walk'], 'tiptoe': world[direction]['walk'],
            'run': run, 'sprint': sprint, 'dash': sprint[::4], 'hop': air['jump'], 'hover': air['jump'],
            'ready': [idle, prepare, crouch, basic[1]], 'turn': grounded_bridge(idle, basic[0], 6, basic[1]),
            'crouch': grounded_loop(crouch, 4), 'dodge': dodge, 'skid': dodge,
            'run-start': grounded_bridge(idle, run[0], 6, basic[1]),
            'run-to-sprint': grounded_bridge(run[0], sprint[0], 6, compress(run[1], .08)),
            'run-to-sprint-b': grounded_bridge(run[16], sprint[16], 6, compress(run[17], .08)),
            'slide-enter': grounded_bridge(crouch, slides[0], 4, compress(skid, .3)),
            'slide': slides, 'slide-exit': grounded_bridge(slides[-1], run[0], 6, recover),
            'obstacle-hit': sample_keys([basic[0], hit, recover, impact], 8),
            'stumble': sample_keys([hit, impact, recover, run[0]], 8),
            'recover': sample_keys([impact, duck, recover, run[0]], 8),
            'defeat': sample_keys([hit, recover, impact, duck, crouch], 12), 'record-break': record,
        }


def palette_for(art):
    samples = [pose for name, rows in art.items() if name not in ('portrait', 'salute-east', 'salute-west')
               for row in rows for pose in row]
    strip = Image.new('RGB', (64, 64 * len(samples)))
    for index, sample in enumerate(samples):
        strip.paste(ImageOps.pad(sample, (64, 64)), (0, 64 * index))
    colors = strip.quantize(colors=128, method=Image.Quantize.MEDIANCUT)
    rgb = colors.getpalette()[:384]
    palette = [channel for index in range(0, len(rgb), 3) for channel in (*rgb[index:index + 3], 255)]
    indexed = Image.new('P', (1, 1))
    indexed.putpalette(palette + [0] * (1024 - len(palette)), rawmode='RGBA')
    return colors, indexed


def frame_for_cell(frame, cell, colors):
    lift = FLOOR - box(frame)[3]
    frame = frame.resize((cell, cell), Image.Resampling.BOX)
    frame.putalpha(frame.getchannel('A').point(OPAQUE))
    frame = offset(frame, 0, round(cell * .94 - lift * cell / CELL) - box(frame)[3])
    alpha = np.asarray(frame.getchannel('A'))
    count, labels, stats, _ = cv2.connectedComponentsWithStats((alpha > 0).astype(np.uint8))
    if count > 2:
        largest = 1 + stats[1:, cv2.CC_STAT_AREA].argmax()
        alpha = np.where(labels == largest, alpha, 0).astype(np.uint8)
    mask = Image.fromarray(alpha)
    frame = frame.convert('RGB').quantize(palette=colors, dither=Image.Dither.NONE).convert('RGBA')
    frame.putalpha(mask)
    return Image.composite(frame, Image.new('RGBA', frame.size), mask)


def assemble(model, contract, profile, poses, colors, palette, path):
    is_runner = profile == 'runner'
    mode = contract['runner' if is_runner else 'world']
    default = 'e' if is_runner else 's'
    cell = contract['geometry']['profileCells'][profile]
    frames, animations = {}, {}
    seen = {}
    for state, timing in model['animations'].items():
        routes = {}
        for direction in mode['directions']:
            names = []
            sequence = poses[direction][state]
            require(len(sequence) == timing['exposures'], f'{state}/{direction}: incorrect exposure count')
            for index, frame in enumerate(sequence):
                signature = sha256(frame.tobytes()).digest()
                prefix = f'side_{state}_{direction}_' if is_runner else f'world_{direction}_{state}-'
                frame_id = f'{prefix}{index:02}'
                if signature not in seen:
                    seen[signature] = frame_for_cell(frame, cell, colors)
                frames[frame_id] = seen[signature]
                names.append(frame_id)
            routes[direction] = names
        clip = {key: value for key, value in timing.items() if key != 'exposures'}
        animations[state] = {**clip, 'frames': routes[default], 'framesByDirection': routes}
    geometry = contract['geometry']
    image_extension = 'webp' if profile == 'lite' else 'png'
    image = 'sprites.webp' if is_runner else f'hannaneh-spritesheet-v16-{profile}.{image_extension}'
    atlas = {
        'meta': {'slug': 'hannaneh', 'name': NAME, 'version': 16, 'artRevision': REVISION,
                 'animationContract': contract['id'], 'variant': profile, 'directions': mode['directions'],
                 'frameSize': {'w': cell, 'h': cell}, 'animationCount': len(animations), 'artIntegrity': 'valid',
                 'image': image},
        'pivot': geometry['pivot'], 'display': geometry['display'], 'render': geometry['render'],
        'motion': {**model['motion'], **geometry['motion'], **geometry['sharedLocomotion']},
        'movement': model['movement'], 'fallbacks': model['fallbacks'], 'animations': animations,
    }
    if not is_runner:
        atlas['sideViewAnimations'] = {
            state: {**animations[state], 'frames': animations[state]['framesByDirection']['e'],
                    'framesByDirection': {direction: animations[state]['framesByDirection'][direction]
                                          for direction in ('e', 'w')}}
            for state in model['sideViewStates']
        }
    path.parent.mkdir(parents=True, exist_ok=True)
    repack(atlas, frames, palette, path, revision=REVISION, profile_limits=read(SPEC)['profileLimits'])
    return atlas


def portraits(output, source):
    hero = ImageOps.contain(source, (360, 640), Image.Resampling.LANCZOS)
    hero.save(output / HERO, lossless=True, method=6)
    full = ImageOps.contain(source, (204, 204), Image.Resampling.LANCZOS)
    preview = Image.new('RGBA', (224, 224))
    preview.alpha_composite(full, ((224 - full.width) // 2, (224 - full.height) // 2))
    preview.save(output / PORTRAITS[2], optimize=True)
    face_size = min(source.width, round(source.height * .38))
    x = (source.width - face_size) // 2
    top = -round(source.height * .018)
    face = source.crop((x, top, x + face_size, top + face_size))
    face.resize((224, 224), Image.Resampling.LANCZOS).save(output / PORTRAITS[1], optimize=True)


def slide_clearance(atlas):
    rules = read(ROOT / 'resources/game/runner-rules.json')
    ceiling = min(row['y'] for row in rules['obstacleCatalog'] if row['y'] > 0)
    cell = atlas['meta']['frameSize']['h']
    heights = {}
    for state in ('slide-enter', 'slide'):
        heights[state] = {}
        for direction, names in atlas['animations'][state]['framesByDirection'].items():
            top = min(atlas['frames'][name]['trim']['y'] for name in names) / cell
            height = round((atlas['pivot']['y'] - top) * rules['bodyHeight'] / (BODY / CELL), 2)
            require(height < ceiling, f'Runner {direction} {state} exceeds {ceiling}px clearance: {height}px')
            heights[state][direction] = height
    return {'silhouetteHeightInGame': heights, 'lowestObstacleHeightInGame': ceiling}


def audit(output, layout):
    contract = read(CONTRACT)
    manifests = output / 'manifests'
    identity = read(manifests / 'hannaneh_identity_contract_v16.json')
    require(identity['art_revision'] == REVISION and identity['sourceSheets'] == layout['sheets']
            and identity['referenceSha256'] == layout['referenceSha256'], 'Stale Hannaneh sources')
    report = read(manifests / 'hannaneh_animation_manifest_v16.json')
    require(report['motionReference'] == layout['motionReference'], 'Stale motion reference')
    for profile in contract['geometry']['profileCells']:
        path = atlas_path(output, 'hannaneh', 16, profile)
        sealed = report['profiles'][profile]
        result = audit_atlas(path, contract, 'hannaneh', REVISION, profile, sealed)
        require(result['status'] == 'PASS', f'{profile}: {result["issues"]}')
        require(all(pose['groundDeltaPx'] == 0 for pose in result['neutralSilhouettes'].values()),
                f'{profile}: neutral foot pivot drift')
        require(result['decodedBytes'] == sealed['decodedBytes'], f'{profile}: decoded byte count changed')
        atlas = read(path)
        require(atlas['meta']['size'] == sealed['textureSize'], f'{profile}: texture size changed')
        if profile != 'runner':
            for direction in TURNAROUND:
                frames = [atlas['animations'][state]['framesByDirection'][direction] for state in ('wave', 'salute')]
                wave, salute = ([atlas['frames'][frame] for frame in clip] for clip in frames)
                require(wave != salute, f'{profile}/{direction}: salute must have its own art')
    require(slide_clearance(read(atlas_path(output, 'hannaneh', 16, 'runner'))) == report['runnerSlideClearance'],
            'Stale runner clearance')
    for filename, expected in identity['portraitOutputs'].items():
        path = output / filename
        with Image.open(path) as image:
            require(image.convert('RGBA').getchannel('A').getextrema() == (0, 255), f'Invalid alpha: {filename}')
        require(digest(path) == expected, f'Invalid portrait hash: {filename}')


def practice_seal(output):
    report = read(output / 'manifests/hannaneh_animation_manifest_v16.json')
    provenance = SOURCE / 'layout.json'
    layout = read(provenance)
    master_face = SOURCE / 'master-face.webp'
    require(digest(master_face) == layout['masterFaceSha256'], 'Master Face differs from source provenance')
    identity = {'masterFace': master_face, 'turnaround': SOURCE / layout['sheets']['turnaround']['file'],
                'poseProvenance': provenance}
    return {'character': 'hannaneh', 'artRevision': REVISION, 'contract': report['contract'],
            'reference': read(POLICY_PATH)['reference'], 'status': 'practice-candidate',
            'identity': {key: {'path': path.relative_to(ROOT).as_posix(), 'sha256': digest(path)}
                         for key, path in identity.items()},
            'profiles': {profile: {key: entry[key] for key in ('atlasSha256', 'imageSha256')}
                         for profile, entry in report['profiles'].items()}}


def build(output, layout, art):
    contract = read(CONTRACT)
    timing_path = SOURCE / 'timing.json'
    model = read(timing_path)
    world = dict(world_poses(art))
    side = dict(runner_poses(art, world))
    colors, palette = palette_for(art)
    manifests = output / 'manifests'
    manifests.mkdir(parents=True, exist_ok=True)
    profiles, targets, coverage = {}, {}, {}
    for profile in contract['geometry']['profileCells']:
        is_runner = profile == 'runner'
        path = atlas_path(output, 'hannaneh', 16, profile)
        atlas = assemble(model['runner' if is_runner else 'world'], contract, profile,
                         side if is_runner else world, colors, palette, path)
        meta = atlas['meta']
        seal = {'atlasSha256': digest(path), 'imageSha256': meta['imageRevision']}
        result = audit_atlas(path, contract, 'hannaneh', REVISION, profile, seal)
        require(result['status'] == 'PASS', f'{profile}: {result["issues"]}')
        profiles[profile] = {**seal, 'decodedBytes': result['decodedBytes'], 'textureSize': meta['size'],
                             'neutralSilhouettes': result['neutralSilhouettes']}
        if profile in ('runtime', 'runner'):
            coverage[profile] = result['frames']
        if is_runner:
            clearance = slide_clearance(atlas)
        else:
            targets[profile] = {'atlas': '../' + path.name, 'image': '../' + meta['image'],
                                'width': meta['size']['w'], 'height': meta['size']['h']}
    portraits(output, art['portrait'])
    write(manifests / 'hannaneh_identity_contract_v16.json', {
        'character_key': 'hannaneh', 'pack_version': 16, 'art_revision': REVISION,
        'referenceSha256': layout['referenceSha256'], 'sourceSheets': layout['sheets'],
        'portraitOutputs': {name: digest(output / name) for name in PORTRAITS},
        'invariants': ['wavy brown-black bob', 'two blonde face-framing locks', 'dark eyes',
                       'ribbed charcoal turtleneck', 'dark trousers', 'black lace-up boots'],
        'directions': list(TURNAROUND),
        'mirroredDirections': ['sw and nw airborne source keys', 'w, nw and sw slide source keys',
                               'w, nw and se dodge source keys'],
    })
    write(manifests / 'hannaneh_animation_manifest_v16.json', {
        'character_key': 'hannaneh', 'pack_version': 16, 'art_revision': REVISION,
        'contract': contract['id'], 'motionReference': layout['motionReference'],
        'physics': 'shared-ground-v2', 'groundPivot': contract['geometry']['pivot'],
        'sourcePoses': {name: sum(map(len, rows)) for name, rows in art.items() if name != 'portrait'},
        'coverage': coverage, 'profiles': profiles, 'runnerSlideClearance': clearance,
        'independentArtReview': 'pending', 'physicalDeviceAcceptance': 'pending',
    }, compact=True)
    write(manifests / 'character_manifest_v4-v16.json', {
        'character_key': 'hannaneh', 'display_name': NAME, 'pack_version': 16, 'art_revision': REVISION,
        'animation_contract': contract['id'], 'production_status': 'candidate',
        'activation': {'enabled': False, 'scope': 'unranked-static-art-preview'},
        'identity_contract': 'hannaneh_identity_contract_v16.json',
        'runtime': {'identity_manifest': 'hannaneh_identity_contract_v16.json',
                    'animation_manifest': 'hannaneh_animation_manifest_v16.json', 'atlas_targets': targets,
                    'runner': {'atlas': '../dino-run-v16/atlas.json', 'image': '../dino-run-v16/sprites.webp'},
                    'preview': '../' + PORTRAITS[2], 'selection_portrait': '../' + PORTRAITS[1],
                    'selection_hero': '../' + HERO},
    })
    audit(output, layout)


def main():
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--verify', action='store_true')
    mode.add_argument('--rebuild-verify', action='store_true')
    options = parser.parse_args()
    layout = read(SOURCE / 'layout.json')
    require(digest(SOURCE / 'timing.json') == layout['motionReference']['timingSha256'],
            'Unsealed Helia timing reference')
    art = read_art(layout)
    if options.verify:
        audit(TARGET, layout)
    elif options.rebuild_verify:
        with TemporaryDirectory() as folder:
            candidate = Path(folder)
            build(candidate, layout, art)
            for path in candidate.rglob('*'):
                if path.is_file():
                    require(digest(path) == digest(TARGET / path.relative_to(candidate)),
                            f'Stale Hannaneh asset: {path.relative_to(candidate)}')
    else:
        build(TARGET, layout, art)
        SEAL.parent.mkdir(parents=True, exist_ok=True)
        write(SEAL, practice_seal(TARGET))
    require(read(SEAL) == practice_seal(TARGET), 'Stale Hannaneh Practice seal')
    print(f'Hannaneh {REVISION}: all seven decoded sprite profiles, hashes and foot pivots verified')


if __name__ == '__main__':
    main()
