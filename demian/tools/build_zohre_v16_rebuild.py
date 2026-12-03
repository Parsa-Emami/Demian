import argparse
from copy import deepcopy
from hashlib import sha256 as hash_bytes
from math import isclose
from os import environ
from pathlib import Path
from shutil import copy2, copytree, ignore_patterns
from statistics import median
from subprocess import run
from tempfile import TemporaryDirectory

from PIL import Image, ImageOps

from build_helia_v16 import frame_rect, read, used_frames, write
from build_helia_v16_rebuild import save_trimmed
from build_zohre_v16 import CELL, CHARACTER, DIRECTIONS, FLOOR, HEIGHT, ROOT, VARIANTS, sha256
from build_zohre_v16_refinement import ROLLBACK
from validate_character_pack_v15 import BUDGETS

ART = ROOT / 'sources/zohre-v16-rebuild'
RUNTIME = ART / 'runtime'
REVISION = '16.2'
RUNNER = 'dino-run-v16/atlas.json'
BASELINE = 'be474b66c8802266d37d6ca075169f754a0d3986'
MIRRORS = {'w': 'e', 'sw': 'se', 'nw': 'ne'}
STAGES = ('walk', 'run', 'sprint')


class SourceArt:
    def __init__(self, layout):
        self.boards = {}
        self.layout = layout
        self.frames = {}
        self.origins = {}

    def crops(self, name):
        if name not in self.boards:
            board = self.layout['boards'][name]
            path = ART / board['file']
            if sha256(path) != board['sha256']:
                raise ValueError(f'Source revision differs: {path}')
            with Image.open(path) as pixels:
                if pixels.mode != 'RGBA' or list(pixels.size) != board['size']:
                    raise ValueError(f'Invalid source image: {path}')
                self.boards[name] = [pixels.crop(box) for box in board['cells']]
        return self.boards[name]

    def pose(self, name, board, index, *, mirror=False, gait=False):
        source = self.crops(board)[index]
        spec = self.layout['boards'][board]
        scale = CELL * HEIGHT / spec['standingHeight']
        if source.getchannel('A').getextrema() != (0, 255):
            raise ValueError(f'{board}/{index} does not have a transparent silhouette')
        sprite = source.resize((round(source.width * scale), round(source.height * scale)), Image.Resampling.LANCZOS)
        if mirror:
            sprite = ImageOps.mirror(sprite)
        lift = 0
        if gait:
            baseline = spec['rowGround'][index // spec['columns']]
            lift = min(7, max(0, round((baseline - spec['cells'][index][3]) * scale)))
        x, y = (CELL - sprite.width) // 2, FLOOR - sprite.height - lift
        if min(x, y) < 2 or x + sprite.width > CELL - 2:
            raise ValueError(f'Pose clips the logical canvas: {name}, {sprite.size}')
        frame = Image.new('RGBA', (CELL, CELL))
        frame.paste(sprite, (x, y))
        self.frames[name] = frame
        self.origins[name] = {'board': board, 'cell': index, 'mirrored': mirror, 'liftPx': lift,
                              'logicalOrigin': [x, y], 'sourceScale': round(scale, 8)}
        return name

    def sequence(self, label, board, indices, *, mirror=False, gait=False):
        return [self.pose(f'{label}-{index:02}', board, index, mirror=mirror, gait=gait)
                for index in indices]


def world_routes(art):
    standing = {'s': 0, 'se': 1, 'e': 2, 'ne': 3, 'n': 4, 'nw': 5, 'w': 6, 'sw': 7}
    routes = {}
    for direction in DIRECTIONS:
        view = MIRRORS.get(direction, direction)
        mirror = direction != view
        idle = art.pose(f'idle-{direction}', 'turnaround', standing[direction], mirror=direction == 'e')
        gait = {state: art.sequence(f'{state}-{direction}', f'world-{view}',
                                    range(index * 8, (index + 1) * 8), mirror=mirror, gait=True)
                for index, state in enumerate(STAGES)}
        board = f'actions-{view}'
        neutral, blink, breath, ready, prep, rise, apex, fall, land, slide, crouch, crawl_a, crawl_b, recover, wave, win = (
            art.sequence(f'action-{direction}', board, range(16), mirror=mirror))
        routes[direction] = {
            **gait, 'idle': [idle], 'breathe': [neutral, breath, neutral],
            'blink': [neutral, neutral, blink, neutral], 'ready': [idle, ready],
            'takeoff': [idle, prep, rise], 'jump': [rise, apex], 'fall': [apex, fall],
            'land': [land, recover, gait['run'][0]], 'slide': [slide], 'crouch': [crouch],
            'turn': [ready, idle], 'wave': [neutral, wave, neutral],
            'celebrate': [neutral, win, neutral], 'win': [neutral, win, win],
            'crawl': [crawl_a, crawl_b], 'crawl-idle': [crawl_a], 'dash': gait['sprint'],
            'interact': [neutral, wave, recover, idle],
        }
    return routes


def runner_routes(art, world):
    routes = {}
    for direction in ('e', 'w'):
        mirror = direction == 'w'
        a = dict(enumerate(art.sequence(f'runner-action-{direction}', 'runner-actions', range(16), mirror=mirror)))
        run_frames = art.sequence(f'runner-run-{direction}', 'runner-run', range(24), mirror=mirror, gait=True)
        sprint = art.sequence(f'runner-sprint-{direction}', 'runner-sprint', range(24), mirror=mirror, gait=True)
        slide = art.sequence(f'runner-slide-{direction}', 'runner-slide', range(8), mirror=mirror)
        routes[direction] = {
            'idle': [a[13]], 'walk': world[direction]['walk'], 'run': run_frames, 'sprint': sprint,
            'takeoff': [a[0], a[1], a[2]], 'jump': [a[2], a[3]], 'fall': [a[3], a[4]],
            'land': [a[5], a[6], run_frames[0]], 'slide': slide, 'crouch': [a[14]],
            **{state: world[direction][state] for state in ('wave', 'win', 'celebrate')},
        }
    return routes


def clips(legacy, routes, runner):
    result = {}
    for state, previous in legacy['animations'].items():
        count = max(len(direction[state]) for direction in routes.values())
        aligned = {name: [route[state][i * len(route[state]) // count] for i in range(count)]
                   for name, route in routes.items()}
        clip = {key: value for key, value in previous.items()
                if key not in ('frames', 'framesByDirection', 'framesLeft', 'framesRight', 'contactFrames')}
        clip.update(frames=aligned['e'], framesByDirection=aligned, fps=previous['fps'] * count / len(previous['frames']))
        if old_contacts := previous.get('contactFrames'):
            clip['contactFrames'] = [min(count - 1, round(i * count / len(previous['frames']))) for i in old_contacts]
        if runner:
            clip.update(framesRight=aligned['e'], framesLeft=aligned['w'])
        result[state] = clip
    return result


def atlas_path(variant):
    return RUNNER if variant == 'runner' else f'zohre-atlas-v16-{variant}.json'


def atlas_profile(variant):
    if variant == 'runner':
        return 96, 9, 2048
    return VARIANTS[variant], BUDGETS[variant], 4096 if variant in ('desktop', 'detail') else 2048


def describe(path, atlas, root):
    meta = atlas['meta']
    image = path.with_name(meta['image'])
    return {'atlas': path.relative_to(root).as_posix(), 'atlasSha256': sha256(path),
            'image': image.relative_to(root).as_posix(), 'imageSha256': sha256(image),
            'imageBytes': image.stat().st_size, 'decodedBytes': meta['decodedBytes'],
            'cell': meta['frameSize']['w'], 'physicalRegions': meta['packedPhysicalFrameCount']}


def write_atlas(output, variant, art, routes):
    filename = atlas_path(variant)
    legacy = read(CHARACTER / filename)
    atlas = deepcopy(legacy)
    atlas['render']['smoothSampling'] = False
    atlas['animations'] = clips(legacy, routes, variant == 'runner')
    atlas['meta']['referenceSha256'] = art.layout['referenceSha256']
    target = output / filename
    target.parent.mkdir(parents=True, exist_ok=True)
    save_trimmed(atlas, art.frames, target, *atlas_profile(variant), art_revision=REVISION)
    return describe(target, atlas, output)


def build(output, layout):
    art = SourceArt(layout)
    world = world_routes(art)
    runner = runner_routes(art, world)
    variants = {variant: write_atlas(output, variant, art, runner if variant == 'runner' else world)
                for variant in (*VARIANTS, 'runner')}
    reference = art.crops('turnaround')[0]
    portrait = Image.new('RGBA', (224, 224))
    contained = ImageOps.contain(reference, (206, 202), Image.Resampling.LANCZOS)
    portrait.paste(contained, ((224 - contained.width) // 2, 211 - contained.height))
    portrait_path = output / 'zohre-preview-v16.png'
    portrait.save(portrait_path, optimize=True)
    face = reference.crop(tuple(layout['masterFaceCrop']))
    face_path = output / 'face-native.webp'
    face.save(face_path, lossless=True, exact=True, method=6)
    used = set().union(*(used_frames(read(output / item['atlas'])) for item in variants.values()))
    candidate = {
        'schemaVersion': 1, 'standard': 'DCS-V16-U', 'slug': 'zohre', 'packVersion': 16,
        'artRevision': REVISION, 'active': False, 'releaseStatus': 'review-candidate',
        'sourceLayoutSha256': sha256(ART / 'layout.json'), 'referenceSha256': layout['referenceSha256'],
        'variants': variants, 'provenance': {name: origin for name, origin in art.origins.items() if name in used},
        'portrait': {'file': portrait_path.name, 'sha256': sha256(portrait_path)},
        'masterFace': {'file': face_path.name, 'sha256': sha256(face_path), 'approved': False},
        'games': {**dict.fromkeys(('open-world', 'after-hours', 'cafe-rush'), 'world'),
                  **dict.fromkeys(('cafe-critters', 'coffee-crash', 'cafe-drift'), 'portrait'),
                  'dino-run': 'runner'},
        'rollback': {'baselineCommit': BASELINE, 'assets': {file: sha256(CHARACTER / file) for file in ROLLBACK}},
        'releaseGates': {'independentArtReview': 'pending', 'physicalAndroidAndIphone': 'not-tested',
                         'fullMotionCoverage': 'incomplete', 'faceCalibration': 'pending'},
    }
    write(output / 'candidate.json', candidate)


def verify_frames(atlas, pixels):
    size = atlas['meta']['frameSize']['w']
    occupied = Image.new('1', pixels.size)
    regions, hashes, boxes = {}, {}, {}
    for name, region in atlas['frames'].items():
        x, y, right, bottom = rect = frame_rect(region)
        trim = region['trim']
        assert 0 <= x < right <= pixels.width and 0 <= y < bottom <= pixels.height, name
        assert trim['w'] == size == trim['h'], name
        assert 0 <= trim['x'] <= size - region['w'] and 0 <= trim['y'] <= size - region['h'], name
        if rect not in regions:
            assert occupied.crop(rect).getbbox() is None, name
            occupied.paste(1, rect)
            frame = Image.new('RGBA', (size, size))
            frame.paste(pixels.crop(rect), (trim['x'], trim['y']))
            alpha = frame.getchannel('A')
            box = alpha.point(lambda value: 255 if value >= 64 else 0).getbbox()
            assert alpha.getextrema() == (0, 255) and box and 0 < box[0] < box[2] < size and 0 < box[1] < box[3] < size, name
            regions[rect] = hash_bytes(frame.tobytes()).hexdigest(), box
        hashes[name], boxes[name] = regions[rect]
    assert len(regions) == atlas['meta']['packedPhysicalFrameCount']
    return hashes, boxes


def verify(output, layout):
    candidate = read(output / 'candidate.json')
    assert (candidate['slug'], candidate['packVersion'], candidate['artRevision'], candidate['active']) == ('zohre', 16, REVISION, False)
    assert candidate['referenceSha256'] == layout['referenceSha256']
    assert candidate['sourceLayoutSha256'] == sha256(ART / 'layout.json')
    source = SourceArt(layout)
    for board in layout['boards']:
        source.crops(board)
    for path in (candidate['portrait'], candidate['masterFace']):
        assert sha256(output / path['file']) == path['sha256']
    assert candidate['rollback']['assets'] == {name: sha256(CHARACTER / name) for name in ROLLBACK}
    assert set(candidate['variants']) == {*VARIANTS, 'runner'}
    metrics = {}
    for variant, entry in candidate['variants'].items():
        path = output / atlas_path(variant)
        atlas = read(path)
        legacy = read(CHARACTER / atlas_path(variant))
        assert entry == describe(path, atlas, output)
        assert sha256(output / entry['image']) == entry['imageSha256']
        assert set(used_frames(atlas)) == set(atlas['frames'])
        assert atlas['frames'].keys() <= candidate['provenance'].keys()
        for key in ('pivot', 'display', 'movement', 'motion', 'fallbacks'):
            assert atlas[key] == legacy[key], (variant, key)
        assert atlas['render'] == {**legacy['render'], 'smoothSampling': False}
        assert atlas['animations'].keys() == legacy['animations'].keys()
        _, budget, max_axis = atlas_profile(variant)
        size = entry['cell']
        with Image.open(output / entry['image']) as image:
            pixels = image.convert('RGBA')
        assert pixels.size == tuple(atlas['meta']['size'].values())
        assert pixels.width * pixels.height * 4 == entry['decodedBytes'] <= budget * 1024 ** 2
        assert max(pixels.size) <= max_axis
        hashes, boxes = verify_frames(atlas, pixels)
        directions = ('e', 'w') if variant == 'runner' else DIRECTIONS
        counts = {}
        for state, clip in atlas['animations'].items():
            old = legacy['animations'][state]
            assert isclose(len(clip['frames']) / clip['fps'], len(old['frames']) / old['fps'])
            assert clip['loop'] == old['loop']
            routes = clip['framesByDirection']
            assert set(routes) == set(directions) and clip['frames'] == routes['e']
            assert all(len(names) == len(clip['frames']) for names in routes.values())
            counts[state] = {view: len({hashes[name] for name in names}) for view, names in routes.items()}
            if state in (*STAGES, 'idle'):
                for names in routes.values():
                    height = median(boxes[name][3] - boxes[name][1] for name in names) / size
                    assert .58 <= height <= .79, (variant, state, height)
        metrics[variant] = {'dimensions': list(pixels.size), 'cell': size, 'decodedBytes': entry['decodedBytes'],
                            'regions': entry['physicalRegions'], 'decodedPoses': counts}
        if variant == 'runner':
            rules = read(ROOT / 'resources/game/runner-rules.json')
            atlas_clips = atlas['animations']
            for direction, facing in (('e', 'framesRight'), ('w', 'framesLeft')):
                for clip in atlas_clips.values():
                    assert clip[facing] == clip['framesByDirection'][direction]
                assert counts['run'][direction] == counts['sprint'][direction] == 24
                assert {hashes[name] for name in atlas_clips['run'][facing]}.isdisjoint(
                    {hashes[name] for name in atlas_clips['sprint'][facing]})
                assert atlas_clips['land'][facing][-1] == atlas_clips['run'][facing][0]
                visible_height = max((.94 - boxes[name][1] / size) * rules['bodyHeight'] /
                                     atlas['render']['referenceBodyHeightRatio'] for name in atlas_clips['slide'][facing])
                assert visible_height <= rules['duckHeight'], (facing, visible_height, rules['duckHeight'])
                metrics[variant].setdefault('slideVisibleHeight', {})[direction] = round(visible_height, 3)
        print(f'{variant}: {pixels.width}x{pixels.height}, {entry["physicalRegions"]} regions, {entry["decodedBytes"]:,} decoded bytes')
    return metrics


def preview(output):
    if output.is_relative_to(ROOT.parent) or ROOT.parent.is_relative_to(output):
        raise ValueError('Choose a preview directory outside the Demian checkout')
    if output.exists() and (not output.is_dir() or any(output.iterdir())):
        raise ValueError('Choose a new or empty preview directory')
    env = {**environ, **dict.fromkeys(('DEMIAN_ARCADE_API_URL', 'DEMIAN_PUBLIC_ORIGIN',
                                     'DEMIAN_PAGES_CUSTOM_DOMAIN', 'DEMIAN_REQUIRE_COMPAT_ARCHIVE'), '')}
    with TemporaryDirectory(prefix='demian-zohre-art-') as work:
        workspace = Path(work)
        project = workspace / 'demian'
        project.mkdir()
        for name in ('package.json', 'vite.config.js'):
            copy2(ROOT / name, project / name)
        for name in ('resources', 'tools', 'public', 'docs'):
            copytree(ROOT / name, project / name, ignore=ignore_patterns('__pycache__', 'build'))
        (project / 'node_modules').symlink_to(ROOT / 'node_modules', target_is_directory=True)
        for slug in ('helia', 'zohre'):
            relative = Path('playable/assets/characters') / slug
            copytree(ROOT.parent / relative, workspace / relative)
        target = project / CHARACTER.relative_to(ROOT)
        candidate = read(RUNTIME / 'candidate.json')
        for entry in candidate['variants'].values():
            for kind in ('atlas', 'image'):
                name = entry[kind]
                (target / name).parent.mkdir(parents=True, exist_ok=True)
                copy2(RUNTIME / name, target / name)
        name = candidate['portrait']['file']
        copy2(RUNTIME / name, target / name)
        run(['npm', 'run', 'build'], cwd=project, check=True, env=env)
        run(['node', 'tools/export_static.mjs', f'--out={output}'], cwd=project, check=True, env=env)


def main():
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--verify', action='store_true')
    mode.add_argument('--preview', type=Path)
    parser.add_argument('--metrics', type=Path)
    options = parser.parse_args()
    layout = read(ART / 'layout.json')
    if not options.verify and not options.preview:
        build(RUNTIME, layout)
    metrics = verify(RUNTIME, layout)
    if options.metrics:
        write(options.metrics, metrics)
    if options.preview:
        preview(options.preview.resolve())


if __name__ == '__main__':
    main()
