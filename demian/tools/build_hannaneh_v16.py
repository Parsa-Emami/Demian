import argparse
import json
from hashlib import sha256
from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory

from PIL import Image

from build_darya_v16 import VARIANTS, bake, read, require, write

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'sources/hannaneh-v16'
CHARACTERS = ROOT / 'public/assets/characters'
TARGET = CHARACTERS / 'hannaneh'
NAME = 'HANNANEH / حنانه'
REVISION = '16.0'
CELL, FLOOR, BODY = 200, 188, 144
DIRECTIONS = ('s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw')
GAITS = {'walk': .88, 'run': .64, 'sprint': .54}
PIVOT = {'x': .5, 'y': FLOOR / CELL}
THRESHOLD = [0] * 144 + [255] * 112


def read_art(layout):
    sheets = {}
    for key, source in layout['sheets'].items():
        path = SOURCE / source['file']
        require(sha256(path.read_bytes()).hexdigest() == source['sha256'], f'Unsealed sheet: {key}')
        with Image.open(path) as raw:
            sheet = raw.convert('RGBA')
        require(sheet.getchannel('A').getextrema() == (0, 255), f'Missing alpha: {key}')
        sheets[key] = [[sheet.crop(box) for box in row] for row in source['boxes']]
    return sheets


def normalize(row, reference=None, air=None):
    if reference is None:
        reference = median(sprite.height for sprite in row)
    y_offsets = air if air is not None else [0] * len(row)
    result = []
    for sprite, offset in zip(row, y_offsets, strict=True):
        scale = BODY / reference
        sprite = sprite.resize((round(sprite.width * scale), round(sprite.height * scale)), Image.Resampling.LANCZOS)
        sprite.putalpha(sprite.getchannel('A').point(THRESHOLD))
        canvas = Image.new('RGBA', (CELL, CELL))
        x = (CELL - sprite.width) // 2
        y = FLOOR - sprite.height + offset
        require(x > 0 and y > 0 and y + sprite.height < CELL, 'Oversized Hannaneh source crop')
        canvas.paste(sprite, (x, y))
        result.append(canvas)
    return result


def world_poses(sheets):
    cardinal, diagonal, left = (sheets[key] for key in ('world-motion', 'world-diagonals', 'left-motion'))
    rows = {
        's': (cardinal[0], cardinal[3]), 'n': (cardinal[1], cardinal[4]), 'e': (cardinal[2], cardinal[5]),
        'se': (diagonal[0], diagonal[3]), 'ne': (diagonal[1], diagonal[4]), 'sw': (diagonal[2], diagonal[5]),
        'w': (left[0], left[1]), 'nw': (left[2], left[3]),
    }
    neutral = sheets['turnaround'][0] + sheets['turnaround'][1]
    neutral = dict(zip(DIRECTIONS, (neutral[i] for i in (0, 1, 6, 3, 4, 5, 2, 7)), strict=True))
    neutral['se'] = diagonal[0][2]
    for index, direction in enumerate(DIRECTIONS):
        idle = normalize([neutral[direction]])
        walk_row, run_row = rows[direction]
        walk = normalize(walk_row)
        run = normalize(run_row, max(sprite.height for sprite in run_row))
        sprint_row = sheets['world-sprint'][index]
        sprint = normalize(sprint_row, max(sprite.height for sprite in sprint_row))
        row = sheets['world-air'][index]
        crouch, rise, apex, fall, compress, slide = normalize(row, max(row[1].height, row[3].height),
                                                              (0, 0, -3, 0, 0, 0))
        yield direction, {
            'idle': idle, 'walk': walk, 'run': run, 'sprint': sprint,
            'takeoff': [crouch, rise], 'jump': [rise, apex], 'fall': [apex, fall],
            'land': [compress, *idle], 'hard-landing': [fall, compress, *idle],
            'crouch': [crouch], 'slide': [crouch, slide, compress], 'crawl-idle': [slide],
            'start': [*idle, walk[1]], 'run-start': [*idle, run[0]],
            'stop': [walk[-1], *idle], 'run-stop': [run[-1], *idle],
            'run-to-sprint': [run[-1], sprint[0]],
            'land-walk': [compress, walk[0]], 'land-run': [compress, run[0]],
            'land-sprint': [compress, sprint[0]], 'win': normalize([sheets['runner-east'][4][-1]]),
        }


def runner_poses(sheets):
    right = sheets['runner-east']
    left = sheets['left-motion']
    fast = sheets['runner-fast']
    for direction, walk_raw, run_raw, sprint_raw, air_raw, low_raw, recovery_raw, extra_raw in (
        ('e', right[5], right[0] + right[1], fast[0] + fast[1], right[2], sheets['runner-low'][0],
         right[3][-2:], right[4]),
        ('w', left[0], fast[2] + fast[3], fast[4] + fast[5], left[4], sheets['runner-low'][1],
         left[5][-2:], None),
    ):
        walk = normalize(walk_raw)
        run = normalize(run_raw, max(sprite.height for sprite in run_raw))
        sprint = normalize(sprint_raw, max(sprite.height for sprite in sprint_raw))
        reference = median(sprite.height for sprite in walk_raw)
        crouch, rise, up, apex, fall, compress = normalize(air_raw, reference, (0, 0, -1, -3, 0, 0))
        _, enter, cruise, extend = normalize(low_raw, low_raw[0].height)
        retract, recover = normalize(recovery_raw, reference)
        if extra_raw:
            idle, first, skid, hit, stumble, win = normalize(extra_raw, reference)
        else:
            idle, first, skid, hit, stumble, win = walk[0], run[0], enter, retract, recover, walk[0]
        yield direction, {
            'idle': [idle], 'walk': walk, 'run': run, 'sprint': sprint,
            'takeoff': [crouch, rise], 'jump': [up, apex], 'fall': [apex, fall],
            'land': [compress, first], 'hard-landing': [fall, compress, first],
            'crouch': [crouch], 'slide-enter': [enter, cruise], 'slide': [cruise, extend],
            'slide-exit-0': [cruise, retract, recover, run[0]], 'slide-exit': [extend, retract, recover, run[0]],
            'run-start': [idle, first], 'run-to-sprint': [run[-1], sprint[0]],
            'obstacle-hit': [skid, hit], 'stumble': [hit, stumble], 'recover': [retract, recover, first],
            'defeat': [hit, crouch], 'record-break': [win],
        }


def compile_atlas(output, variant, poses, cell, side):
    base = CHARACTERS / 'darya' / ('dino-run-v16/atlas.json' if side else f'darya-atlas-v16-{variant}.json')
    model = read(base)
    animations, originals = {}, {}
    durations = {'takeoff': .14, 'jump': .23, 'fall': .22, 'land': .16, 'hard-landing': .23,
                 'slide': .25, 'slide-enter': .12, 'slide-exit-0': .15, 'slide-exit': .15, 'idle': .9, **GAITS}
    for state, first in poses['e'].items():
        routes = {}
        for direction, clips in poses.items():
            pattern = f'side_{state}_{direction}_' if side else f'world_{direction}_{state}-'
            names = [f'{pattern}{i:02}' for i in range(len(first))]
            originals.update(zip(names, clips[state], strict=True))
            routes[direction] = names
        loop = state in ('idle', 'walk', 'run', 'sprint') or side and state == 'slide'
        clip = {'frames': routes['e' if side else 's'], 'framesByDirection': routes,
                'fps': round(len(first) / durations.get(state, .18), 4), 'loop': loop}
        if state in GAITS:
            clip['cycleCount'] = 1
        animations[state] = clip

    motion = {k: model['motion'][k] for k in ('directionDepthScale', 'northSouthScale', 'diagonalScale',
                                               'jumpProgressDriver', 'locomotionProfile')}
    motion['timingVersion'] = 'hannaneh-dcs-v16.0'
    motion['transitionClips'] = {'run:sprint': 'run-to-sprint'}
    if side:
        motion.update(slideExitClips=['slide-exit-0', 'slide-exit'],
                      runHandoffClips=['run-start', 'land', 'hard-landing', 'slide-exit'])
    else:
        motion['transitionClips'].update({'idle:walk': 'start', 'idle:run': 'run-start',
                                          'walk:idle': 'stop', 'run:idle': 'run-stop'})
        motion['movingLandingClips'] = {name: f'land-{name}' for name in GAITS}

    atlas = {
        'meta': {'slug': 'hannaneh', 'name': NAME, 'version': 16, 'artRevision': REVISION,
                 'variant': variant, 'directions': list(poses), 'artIntegrity': 'valid'},
        'pivot': PIVOT, 'display': model['display'],
        'render': {**model['render'], 'referenceBodyHeightRatio': BODY / CELL,
                   'referenceBodyWidthRatio': .46, 'smoothSampling': False},
        'motion': motion, 'movement': model['movement'],
        'fallbacks': {'tiptoe': 'walk', 'hop': 'jump', 'hover': 'jump', 'dash': 'sprint',
                      'dodge': 'slide', **({} if side else {'crawl': 'crawl-idle', 'wave': 'win'})},
        'animations': animations,
    }
    image = 'sprites.webp' if side else f'hannaneh-spritesheet-v16-{variant}.png'
    _, cap = VARIANTS[variant]
    bake(output, image, atlas, originals, cell, cap, model['meta']['decodedBytes'])
    return image, atlas


def portraits(output, source):
    src = source[0][0]
    full = src.copy()
    full.thumbnail((204, 204), Image.Resampling.LANCZOS)
    preview = Image.new('RGBA', (224, 224))
    preview.alpha_composite(full, ((224 - full.width) // 2, (224 - full.height) // 2))
    preview.save(output / 'hannaneh-preview-v16.png', optimize=True)
    square = round(src.height * .45)
    center = round(src.width * .54)
    top = -round(src.height * .018)
    framed = src.crop((center - square // 2, top, center - square // 2 + square, top + square))
    framed.resize((224, 224), Image.Resampling.LANCZOS).save(output / 'hannaneh-selection-v16.png', optimize=True)


def runner_slide_clearance(atlas):
    rules = read(ROOT / 'resources/game/runner-rules.json')
    ceiling = min(row['y'] for row in rules['obstacleCatalog'] if row['y'] > 0)
    cell = atlas['meta']['frameSize']['h']
    heights = {}
    for direction, frames in atlas['animations']['slide']['framesByDirection'].items():
        top = min(atlas['frames'][frame]['trim']['y'] for frame in frames) / cell
        heights[direction] = round((PIVOT['y'] - top) * rules['bodyHeight'] / (BODY / CELL), 2)
        require(heights[direction] < ceiling, f'Hannaneh {direction} slide exceeds {ceiling}px clearance.')
    return {'silhouetteHeightInGame': heights, 'lowestObstacleHeightInGame': ceiling}


def build(output):
    layout = read(SOURCE / 'layout.json')
    sheets = read_art(layout)
    world, side = dict(world_poses(sheets)), dict(runner_poses(sheets))
    manifests = output / 'manifests'
    variants, coverage, clearance = {}, {}, None
    for variant, (cell, _) in VARIANTS.items():
        is_runner = variant == 'runner'
        path = output / ('dino-run-v16/atlas.json' if is_runner else f'hannaneh-atlas-v16-{variant}.json')
        image, atlas = compile_atlas(path, variant, side if is_runner else world, cell, is_runner)
        if is_runner:
            clearance = runner_slide_clearance(atlas)
        if not is_runner:
            variants[variant] = {'atlas': '../' + path.name, 'image': '../' + image,
                                 'width': atlas['meta']['size']['w'], 'height': atlas['meta']['size']['h']}
        if is_runner or variant == 'mobile':
            coverage[variant] = {state: {'frames': len(clip['frames']), 'fps': clip['fps'], 'loop': clip['loop'],
                                          'directions': list(clip['framesByDirection']),
                                          'distinctFramesByDirection': {
                                              direction: len({json.dumps(atlas['frames'][frame], sort_keys=True) for frame in frames})
                                              for direction, frames in clip['framesByDirection'].items()
                                          }}
                                 for state, clip in atlas['animations'].items()}
    portraits(output, sheets['portrait'])
    write(manifests / 'hannaneh_identity_contract_v16.json', {
        'character_key': 'hannaneh', 'pack_version': 16, 'art_revision': REVISION,
        'referenceSha256': layout['referenceSha256'], 'turnaroundSha256': layout['sheets']['turnaround']['sha256'],
        'masterPortraitSha256': layout['sheets']['portrait']['sha256'],
        'invariants': ['short wavy dark brown bob', 'single blonde lock on anatomical left temple',
                       'dark eyes', 'charcoal turtleneck', 'dark trousers', 'black lace-up boots'],
        'directions': list(DIRECTIONS), 'mirroredDirections': [], 'companions': [],
    })
    write(manifests / 'hannaneh_animation_manifest_v16.json', {
        'character_key': 'hannaneh', 'pack_version': 16, 'art_revision': REVISION,
        'source': 'AI-illustrated complete poses; selected and anchored at build time',
        'physics': 'shared-ground-v2', 'groundPivot': PIVOT, 'coverage': coverage, 'runnerSlideClearance': clearance,
        'reuse': {'world': ['idle used in grounded transitions', 'slide pose used for crawl-idle',
                           'one front-facing celebration is shared across directions'],
                  'runner': ['west recovery and impact reuse left-facing gait and low poses']},
    })
    write(manifests / 'character_manifest_v4-v16.json', {
        'character_key': 'hannaneh', 'display_name': NAME, 'pack_version': 16, 'art_revision': REVISION,
        'production_status': 'candidate', 'activation': {'enabled': False, 'scope': 'unranked-static-art-preview'},
        'identity_contract': 'hannaneh_identity_contract_v16.json',
        'animations': coverage['mobile'],
        'runtime': {'identity_manifest': 'hannaneh_identity_contract_v16.json',
                    'animation_manifest': 'hannaneh_animation_manifest_v16.json', 'atlas_targets': variants,
                    'runner': {'atlas': '../dino-run-v16/atlas.json', 'image': '../dino-run-v16/sprites.webp'},
                    'preview': '../hannaneh-preview-v16.png', 'selection_portrait': '../hannaneh-selection-v16.png'},
    })


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--verify', action='store_true')
    if not parser.parse_args().verify:
        build(TARGET)
        return
    with TemporaryDirectory() as work:
        candidate = Path(work)
        build(candidate)
        for file in candidate.rglob('*'):
            if file.is_file():
                relative = file.relative_to(candidate)
                require(file.read_bytes() == (TARGET / relative).read_bytes(), f'Stale Hannaneh asset: {relative}')
    print('Hannaneh V16 atlas, portrait, provenance and directional clips verified')


if __name__ == '__main__':
    main()
