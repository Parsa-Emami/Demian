import argparse
import hashlib
import json
from math import ceil, sqrt
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
CHARACTER = ROOT / 'public/assets/characters/zohre'
SOURCE = CHARACTER / 'source-v16'
CANDIDATE = CHARACTER / 'candidate-v16'
BASE_SHA = '17c03ad7cfa59873a192d6fe59afbd41cc4f37ee'
REFERENCE_SHA = '4b97ddc66fae59a56c1ec485d236288b1ce443549249027c85503115b80caf03'
DIRECTIONS = ('s', 'sw', 'w', 'nw', 'n', 'ne', 'e', 'se')
VARIANTS = {'desktop': 144, 'mobile': 112, 'compact': 80, 'runtime': 96, 'lite': 64, 'detail': 128}
CELL = 160
PIVOT = {'x': .5, 'y': .94}
HEIGHT = .70139
FLOOR = round(CELL * PIVOT['y'])


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_json(path, value, compact=False):
    options = {'separators': (',', ':')} if compact else {'indent': 2}
    path.write_text(json.dumps(value, ensure_ascii=False, **options) + '\n', encoding='utf-8')


def frame_ids(clip):
    for key in ('frames', 'framesLeft', 'framesRight'):
        yield from clip.get(key, ())
    for names in clip.get('framesByDirection', {}).values():
        yield from names


def alpha_box(frame):
    return frame.getchannel('A').point(lambda value: 255 if value >= 32 else 0).getbbox()


def board_cells(name):
    import numpy as np
    from scipy import ndimage

    with Image.open(SOURCE / (name + '.webp')) as sheet:
        if sheet.mode != 'RGBA':
            raise ValueError(f'{name} requires source alpha')
        rgba = np.array(sheet)
    alpha = rgba[:, :, 3]
    labels, _ = ndimage.label(alpha >= 96)
    sizes = np.bincount(labels.ravel())
    subjects = [
        (index, box) for index, box in enumerate(ndimage.find_objects(labels), 1)
        if sizes[index] > 800
    ]
    if len(subjects) != 16:
        raise ValueError(f'{name}: expected 16 isolated sprites, found {len(subjects)}')
    subjects.sort(key=lambda subject: subject[1][0].start + subject[1][0].stop)
    for row in range(0, 16, 4):
        for label, (y, x) in sorted(subjects[row:row + 4], key=lambda subject: subject[1][1].start):
            crop = np.s_[max(0, y.start - 2):y.stop + 2, max(0, x.start - 2):x.stop + 2]
            silhouette = ndimage.binary_dilation(labels[crop] == label, iterations=2)
            pixels = np.where((silhouette & (alpha[crop] >= 32))[:, :, None], rgba[crop], 0)
            frame = Image.fromarray(pixels)
            yield frame.crop(alpha_box(frame))


class Artwork:
    def __init__(self):
        self.frames = {}
        self.origins = {}
        self.boards = {}

    def pose(self, name, board, index, standing_px, *, mirror=False, lift=0):
        if board not in self.boards:
            self.boards[board] = list(board_cells(board))
        frame = self.boards[board][index]
        if mirror:
            frame = ImageOps.mirror(frame)
        scale = CELL * HEIGHT / standing_px
        size = tuple(round(length * scale) for length in frame.size)
        sprite = frame.resize(size, Image.Resampling.LANCZOS)
        cell = Image.new('RGBA', (CELL, CELL))
        cell.paste(sprite, ((CELL - size[0]) // 2, FLOOR - size[1] - lift))
        self.frames[name] = cell
        self.origins[name] = {'board': board, 'cell': index, 'mirrored': mirror, 'scale': round(scale, 6)}
        return name

    def from_legacy(self, filename, atlas, clips):
        source_image = CHARACTER / atlas['meta']['image']
        with Image.open(source_image) as image:
            for name in dict.fromkeys(name for clip in clips.values() for name in frame_ids(clip)):
                if name in self.frames:
                    continue
                f = atlas['frames'][name]
                box = f['x'], f['y'], f['x'] + f['w'], f['y'] + f['h']
                self.frames[name] = image.crop(box).convert('RGBA').resize((CELL, CELL), Image.Resampling.LANCZOS)
                self.origins[name] = {'legacyAtlas': filename, 'legacyFrame': name}


def clip_with_frames(template, frames, directional=None):
    timing = {key: value for key, value in template.items()
              if key not in ('frames', 'framesByDirection', 'framesLeft', 'framesRight')}
    duration = len(template['frames']) / template['fps']
    clip = {**timing, 'fps': max(1, round(len(frames) / duration, 8)), 'frames': frames}
    if directional is not None:
        clip['framesByDirection'] = directional
    return clip


def sample_legacy(legacy, state, poses):
    clip = legacy['animations'][state]

    def sample(names):
        count = min(len(names), poses)
        return [names[round(i * (len(names) - int(not clip['loop'])) / (count - int(not clip['loop'])))]
                for i in range(count)] if count > 1 else names[:1]

    directions = clip.get('framesByDirection')
    return clip_with_frames(clip, sample(clip['frames']),
                            {direction: sample(names) for direction, names in directions.items()}
                            if directions else None)


def world_clips(art, legacy):
    clips = dict(legacy['animations'])
    for state, count in {'breathe': 6, 'blink': 6, 'ready': 1, 'sprint': 8,
                         'takeoff': 4, 'jump': 4, 'fall': 4, 'land': 5,
                         'slide': 6, 'crouch': 1}.items():
        clips[state] = sample_legacy(legacy, state, count)
    idle_cells = {'s': 0, 'sw': 7, 'w': 2, 'nw': 5, 'n': 4, 'ne': 3, 'e': 6, 'se': 1}
    idle = {
        direction: [art.pose(f'v16_idle_{direction}', 'turn-and-profile', cell, 331, mirror=direction == 'se')]
        for direction, cell in idle_cells.items()
    }
    clips['idle'] = clip_with_frames(clips['idle'], idle['s'], idle)
    clips['turn'] = clip_with_frames(clips['turn'], [idle[direction][0] for direction in DIRECTIONS])
    for state in ('walk', 'run'):
        locomotion = {}
        for direction in DIRECTIONS:
            if direction in ('e', 'w'):
                board, row, standing_px = 'turn-and-profile', 2, 331
            elif direction in ('n', 's'):
                board, row, standing_px = 'front-and-back', int(direction == 'n'), 334
            else:
                board, row, standing_px = 'diagonals', int(direction in ('nw', 'ne')), 331
            start = (row + (1 if board == 'turn-and-profile' else 2) * (state == 'run')) * 4
            mirror = direction in ('sw', 'w', 'nw')
            phases = (0, 1, 2, 3)
            if (direction, state) in (('s', 'walk'), ('n', 'walk')):
                phases = (0, 1, 0, 3)
            locomotion[direction] = [
                art.pose(f'v16_{state}_{direction}_{i}', board, start + source_phase, standing_px,
                         mirror=mirror ^ (direction in ('n', 's') and i == 2 and source_phase == 0),
                         lift=3 if state == 'run' and i == 3 else 0)
                for i, source_phase in enumerate(phases)
            ]
        clips[state] = clip_with_frames(clips[state], locomotion['e'], locomotion)
    crawl_sources = {'s': 0, 'n': 2, 'e': 4, 'w': 4, 'se': 6, 'sw': 6, 'ne': 8, 'nw': 8}
    crawl = {
        direction: [art.pose(f'v16_crawl_{direction}_{i}', 'crawl-and-social', start + i, 331,
                             mirror=direction in ('sw', 'w', 'nw')) for i in range(2)]
        for direction, start in crawl_sources.items()
    }
    clips['crawl'] = {'frames': crawl['e'], 'framesByDirection': crawl, 'fps': 4, 'cycleCount': 1, 'loop': True}
    crawl_idle = {direction: names[:1] for direction, names in crawl.items()}
    clips['crawl-idle'] = {'frames': crawl_idle['e'], 'framesByDirection': crawl_idle, 'fps': 1, 'loop': False}
    dash = {direction: names[:3] for direction, names in clips['run']['framesByDirection'].items()}
    for direction in ('e', 'w'):
        phases = [art.pose(f'v16_dash_{direction}_{i}', 'crawl-and-social', 10 + i, 331,
                           mirror=direction == 'w', lift=2 if i == 0 else 0) for i in range(2)]
        dash[direction] = [*phases, clips['run']['framesByDirection'][direction][1]]
    clips['dash'] = {'frames': dash['e'], 'framesByDirection': dash, 'fps': 14, 'loop': False}
    greet = art.pose('v16_greet_start', 'crawl-and-social', 12, 331)
    hand = art.pose('v16_greet_hold', 'actions', 12, 305)
    reach = art.pose('v16_interact_reach', 'actions', 13, 305)
    pickup = art.pose('v16_interact_pickup', 'crawl-and-social', 14, 331)
    clips['wave'] = clip_with_frames(clips['wave'], [idle['se'][0], greet, hand, greet, idle['se'][0]])
    clips['interact'] = {'frames': [idle['se'][0], reach, pickup, reach, idle['se'][0]], 'fps': 8, 'loop': False}
    win = art.pose('v16_cheer', 'actions', 14, 305)
    for state in ('celebrate', 'win'):
        clips[state] = clip_with_frames(clips[state], [idle['s'][0], win, win, idle['s'][0]])
    return clips


def runner_clips(art, world, legacy, world_art):
    art.frames.update({name: world_art.frames[name] for state in ('wave', 'win', 'celebrate')
                       for name in frame_ids(world[state])})
    art.origins.update({name: world_art.origins[name] for name in art.frames})
    specs = {
        'idle': ('turn-and-profile', 331, ((6, 0),)),
        'walk': ('turn-and-profile', 331, ((8, 0), (9, 0), (11, 0), (10, 0))),
        'run': ('runner', 331, ((0, 0), (1, 0), (2, 3), (3, 0))),
        'sprint': ('runner', 331, ((4, 0), (5, 3), (6, 0), (7, 3))),
        'takeoff': ('actions', 305, ((0, 0), (1, 0), (2, 5))),
        'jump': ('actions', 305, ((1, 0), (2, 5), (3, 0))),
        'fall': ('actions', 305, ((2, 5), (3, 0))),
        'land': ('actions', 305, ((4, 0), (9, 0), (5, 0))),
        'slide': ('runner', 331, ((8, 0), (9, 0), (10, 0), (11, 0))),
        'crouch': ('actions', 305, ((8, 0),)),
    }
    clips = {}
    for state, (board, scale, phases) in specs.items():
        facing = {
            facing: [art.pose(f'v16_runner_{state}_{facing}{i}', board, index, scale, mirror=facing == 'w', lift=lift)
                     for i, (index, lift) in enumerate(phases)]
            for facing in ('e', 'w')
        }
        clips[state] = {
            **clip_with_frames(legacy['animations'][state], facing['e']),
            'framesRight': facing['e'], 'framesLeft': facing['w'],
        }
    for state in ('wave', 'win', 'celebrate'):
        clips[state] = world[state]
    return clips


def pack(directory, variant, cell, art, clips, legacy):
    names = dict.fromkeys(name for clip in clips.values() for name in frame_ids(clip))
    sprites = {}
    aliases = {}
    for name in names:
        frame = art.frames[name].resize((cell, cell), Image.Resampling.LANCZOS)
        key = hashlib.sha256(frame.tobytes()).digest()
        if key not in sprites:
            sprites[key] = (name, frame)
        aliases[name] = sprites[key][0]
    columns = ceil(sqrt(len(sprites)))
    rows = ceil(len(sprites) / columns)
    sheet = Image.new('RGBA', (columns * cell, rows * cell))
    frames = {}
    for i, (name, frame) in enumerate(sprites.values()):
        x, y = i % columns * cell, i // columns * cell
        bounds = alpha_box(frame)
        if bounds is None or not (0 < bounds[0] < bounds[2] < cell and 0 < bounds[1] < bounds[3] < cell):
            raise ValueError(f'{variant}/{name} is empty or touches an atlas seam: {bounds}')
        sheet.paste(frame, (x, y))
        frames[name] = {'x': x, 'y': y, 'w': cell, 'h': cell}
    frames = {name: frames[target] for name, target in aliases.items()}
    directory.mkdir(parents=True, exist_ok=True)
    if variant == 'runner':
        image, atlas = directory / 'sprites.webp', directory / 'atlas.json'
    else:
        image = directory / f'zohre-spritesheet-v16-{variant}.webp'
        atlas = directory / f'zohre-atlas-v16-{variant}.json'
    sheet.save(image, lossless=True, exact=True, method=6)
    render = {key: value for key, value in legacy['render'].items() if key != 'bodyScaleCalibration'}
    render['referenceBodyHeightRatio'] = HEIGHT
    meta = {
        'slug': 'zohre', 'name': legacy['meta']['name'], 'version': 16, 'variant': variant,
        'image': image.name, 'imageRevision': sha256(image), 'license': legacy['meta']['license'],
        'size': {'w': sheet.width, 'h': sheet.height}, 'frameSize': {'w': cell, 'h': cell},
        'decodedBytes': sheet.width * sheet.height * 4,
        'generatedFrameCount': len(frames), 'packedPhysicalFrameCount': len(sprites),
        'artIntegrity': 'valid',
    }
    write_json(atlas, {
        'meta': meta, 'frames': frames, 'animations': clips, 'pivot': PIVOT, 'render': render,
        **{key: legacy[key] for key in ('display', 'motion', 'movement', 'fallbacks')},
    }, compact=True)
    return {'atlas': atlas.relative_to(directory if variant != 'runner' else directory.parent).as_posix(),
            'atlasSha256': sha256(atlas), 'image': image.relative_to(directory if variant != 'runner' else directory.parent).as_posix(),
            'imageSha256': meta['imageRevision'], 'imageBytes': image.stat().st_size,
            'decodedBytes': meta['decodedBytes'], 'regions': len(sprites), 'frameIds': len(frames)}


def build(output):
    filename = 'zohre-atlas-v14-runtime.json'
    legacy = json.loads((CHARACTER / filename).read_text(encoding='utf-8'))
    world_art = Artwork()
    world = world_clips(world_art, legacy)
    world_art.from_legacy(filename, legacy, world)
    runner_art = Artwork()
    runner = runner_clips(runner_art, world, legacy, world_art)
    targets = {variant: pack(output, variant, cell, world_art, world, legacy)
               for variant, cell in VARIANTS.items()}
    targets['runner'] = pack(output / 'runner', 'runner', 96, runner_art, runner, legacy)
    portrait = output / 'zohre-preview-v16.png'
    world_art.frames['v16_idle_s'].resize((224, 224), Image.Resampling.LANCZOS).save(portrait, optimize=True)
    legacy_paths = sorted(path for path in CHARACTER.rglob('*') if path.is_file()
                          and SOURCE not in path.parents and CANDIDATE not in path.parents)
    inventory = {path.relative_to(CHARACTER).as_posix(): {'sha256': sha256(path), 'bytes': path.stat().st_size}
                 for path in legacy_paths}
    write_json(output / 'candidate.json', {
        'schemaVersion': 1, 'slug': 'zohre', 'label': 'ZOHRE / زهره', 'assetVersion': 16, 'active': False,
        'preview': {'environment': 'local-candidate-build', 'query': 'zohre-pack=v16'},
        'reference': {'filename': '42846.webp', 'sha256': REFERENCE_SHA,
                      'costume': ['espresso wavy shoulder-length hair and bangs', 'brown eyes',
                                  'crimson ribbed V-neck and white collar', 'charcoal trousers', 'black loafers']},
        'sourceBoards': {path.name: sha256(path) for path in sorted(SOURCE.glob('*.webp'))},
        'portrait': {'image': portrait.name, 'sha256': sha256(portrait)},
        'variants': targets, 'provenance': {'world': world_art.origins, 'runner': runner_art.origins},
        'rollback': {'baseCommit': BASE_SHA, 'characterKey': 'zohre', 'packVersion': 14,
                     'releaseAssets': inventory},
    })
    for variant, target in targets.items():
        print(f"{variant}: {target['regions']} physical frames, {target['imageBytes']:,} bytes, "
              f"{target['decodedBytes']:,} decoded bytes")


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, default=CANDIDATE)
    build(parser.parse_args().output)
