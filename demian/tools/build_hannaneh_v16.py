import argparse
from hashlib import sha256
from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory

from PIL import Image, ImageOps

from build_darya_v16 import VARIANTS, read, require, write

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'sources/hannaneh-v16'
HELIA = ROOT / 'sources/helia-v16-rebuild/runtime'
TARGET = ROOT / 'public/assets/characters/hannaneh'
NAME = 'HANNANEH / حنانه'
REVISION = '16.1'
MOTION_REFERENCE = '16.3'
CELL, FLOOR, BODY = 160, 150, 115
DIRECTIONS = ('s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw')
GAITS = ('walk', 'run', 'sprint')
PIVOT = {'x': .5, 'y': .94}
THRESHOLD = [0] * 144 + [255] * 112
ALIASES = {'breathe': 'idle', 'blink': 'idle', 'tiptoe': 'walk', 'hop': 'jump', 'hover': 'jump',
           'dodge': 'slide', 'salute': 'wave'}
HERO = 'hannaneh-selection-hero-v16-1.webp'


def read_image(spec):
    path = SOURCE / spec['file']
    require(sha256(path.read_bytes()).hexdigest() == spec['sha256'], f'Unsealed sheet: {path.name}')
    with Image.open(path) as raw:
        sheet = raw.convert('RGBA')
    require(sheet.getchannel('A').getextrema() == (0, 255), f'Missing alpha: {path.name}')
    require(list(sheet.size) == spec.get('size', list(sheet.size)), f'Unexpected dimensions: {path.name}')
    return sheet


def subject(image):
    import cv2
    import numpy as np

    pixels = np.array(image)
    mask = (pixels[:, :, 3] >= 128).astype(np.uint8)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    require(count > 1, 'Empty source tile')
    largest = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
    silhouette = cv2.dilate((labels == largest).astype(np.uint8), np.ones((3, 3), dtype=np.uint8))
    pixels[silhouette == 0] = 0
    result = Image.fromarray(pixels)
    return result.crop(result.getchannel('A').getbbox())


def tile_rows(image, columns, rows):
    return [[subject(image.crop((image.width * x // columns, image.height * y // rows,
                                 image.width * (x + 1) // columns, image.height * (y + 1) // rows)))
             for x in range(columns)] for y in range(rows)]


def read_art(layout):
    poses = {}
    for key, source in layout['sheets'].items():
        if key == 'portrait':
            continue
        sheet = read_image(source)
        poses[key] = [[sheet.crop(bounds) for bounds in row] for row in source['boxes']]
    new = {key: read_image(spec) for key, spec in layout['rebuildSources'].items()}
    poses['turnaround'] = tile_rows(new['turnaround-helia-layout'], 4, 2)
    poses['crawl-east'] = tile_rows(new['crawl-east'], 4, 4)
    poses['crawl-west'] = tile_rows(new['crawl-west'], 4, 4)
    poses['world-social'] = tile_rows(new['world-social'], 4, 4)
    return poses, subject(new['selection-master'])


def normalize(row, reference=None, air=None, *, target_height=BODY):
    reference = reference or median(sprite.height for sprite in row)
    y_offsets = air if air is not None else [0] * len(row)
    result = []
    for sprite, offset in zip(row, y_offsets, strict=True):
        scale = target_height / reference
        sprite = sprite.resize((round(sprite.width * scale), round(sprite.height * scale)), Image.Resampling.LANCZOS)
        sprite.putalpha(sprite.getchannel('A').point(THRESHOLD))
        canvas = Image.new('RGBA', (CELL, CELL))
        x = (CELL - sprite.width) // 2
        y = FLOOR - sprite.height + offset
        require(x > 0 and y > 0 and y + sprite.height < CELL, 'Oversized Hannaneh source crop')
        canvas.paste(sprite, (x, y))
        result.append(canvas)
    return result


def gait(keys, count, lift=0):
    from helia_motion_art import grounded, sample_keys

    frames = sample_keys(keys, count, loop=True)
    return [grounded(frame, round(lift * max(0, 1 - abs((index * 2 / count) % 1 - .75) * 4)))
            for index, frame in enumerate(frames)]


def world_poses(sheets):
    from helia_motion_art import airborne, breathe, grounded_bridge, sample_keys, world_transitions

    cardinal, diagonal, left = (sheets[key] for key in ('world-motion', 'world-diagonals', 'left-motion'))
    rows = {
        's': (cardinal[0], cardinal[3]), 'n': (cardinal[1], cardinal[4]), 'e': (cardinal[2], cardinal[5]),
        'se': (diagonal[0], diagonal[3]), 'ne': (diagonal[1], diagonal[4]), 'sw': (diagonal[2], diagonal[5]),
        'w': (left[0], left[1]), 'nw': (left[2], left[3]),
    }
    neutral = sheets['turnaround'][0] + sheets['turnaround'][1]
    social_keys = sum(sheets['world-social'], [])
    crawl_rows = dict(zip(('se', 'e', 'ne', 's', 'sw', 'w', 'nw', 'n'),
                          sheets['crawl-east'] + sheets['crawl-west'], strict=True))
    for index, direction in enumerate(DIRECTIONS):
        idle = normalize([neutral[index]])[0]
        walk_row, run_row = rows[direction]
        walk = gait(normalize(walk_row), 16)
        run = gait(normalize(run_row, max(sprite.height for sprite in run_row)), 16, 3)
        sprint_row = sheets['world-sprint'][index]
        sprint = gait(normalize(sprint_row, max(sprite.height for sprite in sprint_row)), 16, 5)
        row = sheets['world-air'][index]
        crouch, rise, apex, fall, impact, slide = normalize(row, max(row[1].height, row[3].height),
                                                            (0, 0, -3, 0, 0, 0))
        crawl = normalize(crawl_rows[direction], target_height=round(BODY * .62))
        transitions = world_transitions(idle, walk, run, sprint)
        wave, victory = normalize(social_keys[2 * index:2 * index + 2])
        greeting = sample_keys([idle, wave, breathe(wave, 4)[2], wave, idle], 8)
        social = sample_keys([idle, wave, victory, breathe(victory, 4)[2], victory, idle], 12)
        air = airborne(crouch, rise, apex, fall, impact, crouch, idle)
        yield direction, {
            'idle': breathe(idle), 'walk': walk, 'run': run, 'sprint': sprint,
            'turn': grounded_bridge(walk[0], walk[0], 6, walk[6]), 'ready': breathe(idle),
            'crouch': breathe(crouch, 4), 'slide': [crouch, slide, slide, impact],
            'crawl-idle': [crawl[0]], 'crawl': crawl, 'wave': greeting,
            'win': social, 'celebrate': social, 'dash': sprint, 'skid': transitions['sprint-stop'],
            **transitions, **air,
            **{f'land-{name}': grounded_bridge(impact, frames[0], 7, crouch)
               for name, frames in zip(GAITS, (walk, run, sprint), strict=True)},
        }


def runner_poses(sheets, world):
    from helia_motion_art import airborne, breathe, compress, grounded_bridge, sample_keys

    right = sheets['runner-east']
    left = sheets['left-motion']
    fast = sheets['runner-fast']
    for direction, walk_raw, run_raw, sprint_raw, air_raw, low_raw, recovery_raw in (
        ('e', right[5], right[0] + right[1], fast[0] + fast[1], right[2], sheets['runner-low'][0], right[3][-2:]),
        ('w', left[0], fast[2] + fast[3], fast[4] + fast[5], left[4], sheets['runner-low'][1], left[5][-2:]),
    ):
        idle = world[direction]['idle'][0]
        walk = gait(normalize(walk_raw), 16)
        run = gait(normalize(run_raw, max(sprite.height for sprite in run_raw)), 32, 3)
        sprint = gait(normalize(sprint_raw, max(sprite.height for sprite in sprint_raw)), 32, 3)
        reference = median(sprite.height for sprite in walk_raw)
        crouch, launch, rise, apex, fall, impact = normalize(air_raw, reference, (0, 0, -1, -3, 0, 0))
        _, enter, cruise, extend = normalize(low_raw, low_raw[0].height)
        retract, recover = normalize(recovery_raw, reference)
        slides = sample_keys([cruise, extend, cruise], 8)
        _, _, skid, hit, stumble, win = normalize(right[4], reference) if direction == 'e' else (
            idle, run[0], enter, retract, recover, world['w']['win'][5])
        air = airborne(crouch, launch, apex, fall, impact, crouch, run[0])
        air['takeoff'] = sample_keys([crouch, launch, rise, air['jump'][0]], 6)
        yield direction, {
            'idle': breathe(idle), 'walk': walk, 'run': run, 'sprint': sprint,
            'crouch': breathe(crouch, 4), 'ready': [idle, crouch, crouch, idle],
            'turn': [idle, crouch, walk[0], idle], 'dash': sprint[::4], 'skid': grounded_bridge(run[0], idle, 6, skid),
            'run-start': grounded_bridge(idle, run[0], 6, walk[3]),
            'run-to-sprint': grounded_bridge(run[0], sprint[0], 6),
            'run-to-sprint-b': grounded_bridge(run[16], sprint[16], 6),
            'slide-enter': grounded_bridge(compress(enter, .08), slides[0], 4), 'slide': slides,
            'slide-exit': grounded_bridge(slides[-1], run[0], 6, recover),
            **{f'slide-exit-{index}': grounded_bridge(frame, run[0], 6, retract)
               for index, frame in enumerate(slides[:-1])},
            'obstacle-hit': sample_keys([skid, hit, impact], 6), 'stumble': sample_keys([hit, stumble, run[0]], 4),
            'recover': sample_keys([impact, recover, run[0]], 4), 'defeat': sample_keys([hit, impact, crouch], 4),
            'record-break': sample_keys([idle, win, breathe(win, 4)[2], win, idle], 6), **air,
        }


def compile_atlas(output, variant, poses, cell, side):
    from build_helia_v16_rebuild import save_trimmed

    model = read(HELIA / ('dino-run-v16/atlas.json' if side else f'helia-atlas-v16-{variant}.json'))
    require(model['meta']['artRevision'] == MOTION_REFERENCE, 'Unexpected Helia reference revision')
    animations, originals = {}, {}
    for state, reference in model['animations'].items():
        source = ALIASES.get(state, state)
        routes = {}
        for direction, clips in poses.items():
            stream = clips[source]
            pattern = f'side_{source}_{direction}_' if side else f'world_{direction}_{source}-'
            names = [f'{pattern}{index:02}' for index in range(len(stream))]
            originals.update(zip(names, stream, strict=True))
            routes[direction] = names
        frames = routes['e' if side else 's']
        animations[state] = {'frames': frames, 'framesByDirection': routes, 'loop': reference['loop'],
                             'fps': round(reference['fps'] * len(frames) / len(reference['frames']), 6)}
        if 'cycleCount' in reference:
            animations[state]['cycleCount'] = reference['cycleCount']

    atlas = {
        'meta': {'slug': 'hannaneh', 'name': NAME, 'version': 16, 'artRevision': REVISION,
                 'variant': variant, 'directions': list(poses), 'artIntegrity': 'valid',
                 'animationCount': len(animations)},
        'pivot': PIVOT, 'display': model['display'], 'render': {**model['render'],
            'referenceBodyHeightRatio': BODY / CELL, 'referenceBodyWidthRatio': .46},
        'motion': {**model['motion'], 'timingVersion': f'hannaneh-dcs-v{REVISION}'},
        'movement': model['movement'], 'fallbacks': model.get('fallbacks', {}), 'animations': animations,
    }
    cap = VARIANTS[variant][1]
    budget = (model['meta']['decodedBytes'] + 256 * 1024) / 1024 ** 2
    save_trimmed(atlas, originals, output, cell, budget, cap, art_revision=REVISION)
    return atlas


def portraits(output, source):
    hero = ImageOps.contain(source, (360, 640), Image.Resampling.LANCZOS)
    hero.save(output / HERO, lossless=True, method=6)
    full = ImageOps.contain(source, (204, 204), Image.Resampling.LANCZOS)
    preview = Image.new('RGBA', (224, 224))
    preview.alpha_composite(full, ((224 - full.width) // 2, (224 - full.height) // 2))
    preview.save(output / 'hannaneh-preview-v16.png', optimize=True)
    square = round(source.height * .32)
    center = round(source.width * .49)
    top = -round(source.height * .024)
    framed = source.crop((center - square // 2, top, center - square // 2 + square, top + square))
    framed.resize((224, 224), Image.Resampling.LANCZOS).save(output / 'hannaneh-selection-v16.png', optimize=True)


def runner_slide_clearance(atlas):
    rules = read(ROOT / 'resources/game/runner-rules.json')
    ceiling = min(row['y'] for row in rules['obstacleCatalog'] if row['y'] > 0)
    cell = atlas['meta']['frameSize']['h']
    heights = {}
    for state in ('slide-enter', 'slide'):
        heights[state] = {}
        for direction, frames in atlas['animations'][state]['framesByDirection'].items():
            top = min(atlas['frames'][frame]['trim']['y'] for frame in frames) / cell
            height = round((PIVOT['y'] - top) * rules['bodyHeight'] / (BODY / CELL), 2)
            heights[state][direction] = height
            require(height < ceiling, f'Hannaneh {direction} {state} exceeds {ceiling}px clearance.')
    return {'silhouetteHeightInGame': heights, 'lowestObstacleHeightInGame': ceiling}


def motion_coverage(atlas, runner, path):
    with Image.open(path.with_name(atlas['meta']['image'])) as raster:
        raster = raster.convert('RGBA')
    sprites, signatures = {}, {}
    cell = atlas['meta']['frameSize']['w']
    for name, region in atlas['frames'].items():
        rect = tuple(region[key] for key in ('x', 'y', 'w', 'h'))
        trim = region['trim']['x'], region['trim']['y']
        if (rect, trim) not in sprites:
            x, y, w, h = rect
            frame = Image.new('RGBA', (cell, cell))
            frame.paste(raster.crop((x, y, x + w, y + h)), trim)
            sprites[rect, trim] = sha256(frame.tobytes()).digest()
        signatures[name] = sprites[rect, trim]
    report = {}
    for state, clip in atlas['animations'].items():
        distinct = {direction: len({signatures[frame] for frame in route})
                    for direction, route in clip['framesByDirection'].items()}
        if state in GAITS:
            floor = 12 if runner and state != 'walk' else 6
            require(min(distinct.values()) >= floor, f'{state} lost distinct Hannaneh poses: {distinct}')
        report[state] = {'frames': len(clip['frames']), 'fps': clip['fps'], 'loop': clip['loop'],
                         'directions': list(distinct), 'distinctFramesByDirection': distinct}
    return report


def source_hashes(layout):
    return {name: spec['sha256']
            for name, spec in (layout['sheets'] | layout['rebuildSources']).items()
            if name != 'portrait'}


def build(output):
    layout = read(SOURCE / 'layout.json')
    sheets, master = read_art(layout)
    world = dict(world_poses(sheets))
    side = dict(runner_poses(sheets, world))
    manifests = output / 'manifests'
    manifests.mkdir(parents=True, exist_ok=True)
    variants, coverage = {}, {}
    for variant, (cell, _) in VARIANTS.items():
        is_runner = variant == 'runner'
        path = output / ('dino-run-v16/atlas.json' if is_runner else f'hannaneh-atlas-v16-{variant}.json')
        path.parent.mkdir(parents=True, exist_ok=True)
        atlas = compile_atlas(path, variant, side if is_runner else world, cell, is_runner)
        if is_runner:
            clearance = runner_slide_clearance(atlas)
        else:
            variants[variant] = {'atlas': '../' + path.name, 'image': '../' + atlas['meta']['image'],
                                 'width': atlas['meta']['size']['w'], 'height': atlas['meta']['size']['h']}
        recorded = motion_coverage(atlas, is_runner, path)
        if variant in ('mobile', 'runner'):
            coverage[variant] = recorded
    portraits(output, master)
    portrait_files = (HERO, 'hannaneh-selection-v16.png', 'hannaneh-preview-v16.png')
    write(manifests / 'hannaneh_identity_contract_v16.json', {
        'character_key': 'hannaneh', 'pack_version': 16, 'art_revision': REVISION,
        'referenceSha256': layout['rebuildReferenceSha256'],
        'turnaroundSha256': layout['rebuildSources']['turnaround-helia-layout']['sha256'],
        'masterPortraitSha256': layout['rebuildSources']['selection-master']['sha256'],
        'portraitOutputs': {name: sha256((output / name).read_bytes()).hexdigest() for name in portrait_files},
        'sourceSheets': source_hashes(layout),
        'invariants': ['short wavy dark brown bob', 'single blonde lock on anatomical left temple',
                       'dark eyes', 'charcoal turtleneck', 'dark trousers', 'black lace-up boots'],
        'directions': list(DIRECTIONS), 'mirroredDirections': [], 'companions': [],
    })
    write(manifests / 'hannaneh_animation_manifest_v16.json', {
        'character_key': 'hannaneh', 'pack_version': 16, 'art_revision': REVISION,
        'source': 'Hannaneh illustrated key poses with Helia optical-flow in-betweens',
        'motionReference': {'character': 'helia', 'artRevision': MOTION_REFERENCE},
        'physics': 'shared-ground-v2', 'groundPivot': PIVOT, 'coverage': coverage, 'runnerSlideClearance': clearance,
        'sourceGaitKeys': {'world': {name: 6 for name in GAITS},
                           'runner': {'walk': 6, 'run': 12, 'sprint': 12}},
        'reuse': {'world': ['idle used in grounded transitions', 'wave and win keys used in celebration'],
                  'runner': ['west recovery and impact reuse left-facing gait and low poses']},
    })
    write(manifests / 'character_manifest_v4-v16.json', {
        'character_key': 'hannaneh', 'display_name': NAME, 'pack_version': 16, 'art_revision': REVISION,
        'production_status': 'candidate', 'activation': {'enabled': False, 'scope': 'unranked-static-art-preview'},
        'identity_contract': 'hannaneh_identity_contract_v16.json', 'animations': coverage['mobile'],
        'runtime': {'identity_manifest': 'hannaneh_identity_contract_v16.json',
                    'animation_manifest': 'hannaneh_animation_manifest_v16.json', 'atlas_targets': variants,
                    'runner': {'atlas': '../dino-run-v16/atlas.json', 'image': '../dino-run-v16/sprites.webp'},
                    'preview': '../hannaneh-preview-v16.png', 'selection_portrait': '../hannaneh-selection-v16.png',
                    'selection_hero': '../' + HERO},
    })


def verify_shipped():
    layout = read(SOURCE / 'layout.json')
    for spec in (*layout['sheets'].values(), *layout['rebuildSources'].values()):
        read_image(spec)
    identity = read(TARGET / 'manifests/hannaneh_identity_contract_v16.json')
    require(identity['art_revision'] == REVISION
            and identity['referenceSha256'] == layout['rebuildReferenceSha256']
            and identity['turnaroundSha256'] == layout['rebuildSources']['turnaround-helia-layout']['sha256']
            and identity['masterPortraitSha256'] == layout['rebuildSources']['selection-master']['sha256']
            and identity['sourceSheets'] == source_hashes(layout),
            'Hannaneh portrait source revision mismatch')
    coverage = read(TARGET / 'manifests/hannaneh_animation_manifest_v16.json')
    for variant, (_, cap) in VARIANTS.items():
        side = variant == 'runner'
        filename = 'dino-run-v16/atlas.json' if side else f'hannaneh-atlas-v16-{variant}.json'
        reference = read(HELIA / filename.replace('hannaneh-', 'helia-'))
        path = TARGET / filename
        atlas = read(path)
        meta = atlas['meta']
        require(meta['slug'] == 'hannaneh' and meta['artRevision'] == REVISION
                and atlas['pivot'] == PIVOT and atlas['movement'] == reference['movement'],
                f'Invalid atlas identity or movement: {variant}')
        image = path.with_name(meta['image'])
        require(sha256(image.read_bytes()).hexdigest() == meta['imageRevision'], f'Bad image hash: {variant}')
        with Image.open(image) as raster:
            width, height = raster.size
            require((width, height) == (meta['size']['w'], meta['size']['h']) and max(raster.size) <= cap
                    and width * height * 4 == meta['decodedBytes']
                    and meta['decodedBytes'] <= reference['meta']['decodedBytes'] + 256 * 1024
                    and raster.convert('RGBA').getchannel('A').getextrema() == (0, 255),
                    f'Invalid dimensions, budget or alpha: {variant}')
        require(atlas['animations'].keys() == reference['animations'].keys(), f'Missing animation: {variant}')
        directions = set(('e', 'w') if side else DIRECTIONS)
        for state, clip in atlas['animations'].items():
            active = reference['animations'][state]
            duration = len(clip['frames']) / clip['fps']
            require(abs(duration - len(active['frames']) / active['fps']) < .00001
                    and clip['loop'] == active['loop'] and set(clip['framesByDirection']) == directions,
                    f'Motion standard mismatch: {variant}/{state}')
            for names in clip['framesByDirection'].values():
                require(len(names) == len(clip['frames']), f'Directional length mismatch: {variant}/{state}')
                for name in names:
                    frame = atlas['frames'][name]
                    require(0 <= frame['x'] < frame['x'] + frame['w'] <= width
                            and 0 <= frame['y'] < frame['y'] + frame['h'] <= height,
                            f'Out of bounds: {variant}/{name}')
        measured = motion_coverage(atlas, side, path)
        if variant in ('mobile', 'runner'):
            require(measured == coverage['coverage'][variant], f'Stale coverage: {variant}')
        if side:
            require(runner_slide_clearance(atlas) == coverage['runnerSlideClearance'], 'Stale slide clearance')
    for name in (HERO, 'hannaneh-selection-v16.png', 'hannaneh-preview-v16.png'):
        path = TARGET / name
        require(sha256(path.read_bytes()).hexdigest() == identity['portraitOutputs'][name], f'Bad portrait hash: {name}')
        with Image.open(path) as image:
            require(image.convert('RGBA').getchannel('A').getextrema() == (0, 255),
                    f'Portrait transparency missing: {name}')


def main():
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--verify', action='store_true')
    mode.add_argument('--rebuild-verify', action='store_true')
    options = parser.parse_args()
    if options.verify:
        verify_shipped()
        print(f'Hannaneh {REVISION} shipped art, Helia motion contract, and asset integrity verified')
        return
    if not options.rebuild_verify:
        build(TARGET)
        return
    with TemporaryDirectory() as work:
        candidate = Path(work)
        build(candidate)
        for file in candidate.rglob('*'):
            if file.is_file():
                relative = file.relative_to(candidate)
                require(file.read_bytes() == (TARGET / relative).read_bytes(), f'Stale Hannaneh asset: {relative}')
    print(f'Hannaneh {REVISION} atlas, portrait, provenance and directional clips verified')


if __name__ == '__main__':
    main()
