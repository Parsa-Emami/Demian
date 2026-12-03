import argparse
from copy import deepcopy
from hashlib import sha256
from itertools import chain
from math import isclose
from pathlib import Path
from statistics import median

from PIL import Image

from build_helia_v16 import BUDGETS, DIRECTIONS, ROOT, WORLD_CELLS, digest, frame_rect, read, sheet, used_frames, write
from build_helia_v16_rebuild import save_trimmed

ART = ROOT / 'sources/arsal-v16-rebuild'
RUNTIME = ART / 'runtime'
LEGACY = ROOT / 'public/assets/characters/arsal'
REVISION = '16.0'
REFINED_REVISION = '16.1'
WORLD_GAMES = ('open-world', 'after-hours', 'cafe-rush')
PORTRAIT_GAMES = ('cafe-critters', 'coffee-crash', 'cafe-drift')
SIDE_DIRECTIONS = ('e', 'w')
RUNNER_PATH = 'dino-run-v16/atlas.json'
RUNNER_BUDGET_MIB = 9


def world_path(version, variant):
    return f'arsal-atlas-v{version}-{variant}.json'


def rows(sheets, layout, name, directions):
    columns, row_count = layout['sheets'][name]['grid']
    if row_count != len(directions):
        raise ValueError(f'{name}: row count must match its direction contract')
    poses = sheets[name]
    return {direction: poses[i * columns:(i + 1) * columns] for i, direction in enumerate(directions)}


def expose(keys, count):
    if len(keys) > count:
        raise ValueError(f'{len(keys)} poses do not fit into {count} exposures')
    return [keys[index * len(keys) // count] for index in range(count)]


def action_poses(idle, keys, walk, run, sprint, low):
    prepare, rise, apex, descend, impact, crawl, salute = keys
    return {
        'idle': [idle], 'walk': walk, 'run': run, 'sprint': sprint,
        'start': [idle, prepare, walk[0]], 'stop': [run[-1], walk[-1], prepare, idle],
        'turn': [prepare, idle], 'takeoff': [prepare, rise], 'jump': [rise, apex],
        'fall': [apex, descend], 'land': [descend, impact, prepare, idle],
        'crouch': [prepare], 'crawl-idle': [crawl], 'crawl': [crawl], 'slide': low,
        'wave': [idle, salute, idle], 'celebrate': [idle, salute, idle],
        'win': [idle, salute, idle], 'dash': sprint,
    }


def build_frames(layout, sheets):
    standing = dict(zip(layout['directions'], sheets['turnaround'], strict=True))
    primary = layout['worldRows']
    walk = {**rows(sheets, layout, 'world-walk', primary),
            **rows(sheets, layout, 'other-walk', ('e', 'w', 'nw', 'sw'))}
    gaits = {**rows(sheets, layout, 'world-gaits', primary),
             **rows(sheets, layout, 'left-gaits', ('sw', 'nw'))}
    actions = {**rows(sheets, layout, 'world-actions', primary),
               **rows(sheets, layout, 'left-actions', ('sw', 'nw'))}
    crawls = {**rows(sheets, layout, 'world-crawl', primary),
              **rows(sheets, layout, 'other-crawl', ('e', 'w', 'nw', 'sw'))}
    side_rows = ('e-air', 'e-low', 'w-air', 'w-low')
    side_actions = rows(sheets, layout, 'runner-actions', side_rows)
    side_rows = ('e-run', 'e-sprint', 'w-run', 'w-sprint')
    side_gaits = rows(sheets, layout, 'runner-gaits', side_rows)
    slides = rows(sheets, layout, 'low-slide', SIDE_DIRECTIONS)
    world, side = {}, {}
    for direction in SIDE_DIRECTIONS:
        idle, prepare, rise, apex, descend, impact = side_actions[direction + '-air']
        entry, _, _, recover, hit, victory = side_actions[direction + '-low']
        run, sprint = (side_gaits[f'{direction}-{gait}'] for gait in ('run', 'sprint'))
        low = slides[direction]
        world[direction] = action_poses(standing[direction], (prepare, rise, apex, descend, impact, recover, victory),
                                        walk[direction], run, sprint, [entry, *low[::3], recover])
        side[direction] = {
            **world[direction], 'idle': [idle], 'slide': low,
            'land': [descend, impact, prepare, run[0]], 'ready': [idle, prepare, idle],
            'skid': [run[-1], entry, prepare], 'run-start': [idle, prepare, run[0]],
            'slide-enter': low[:4], 'slide-exit': [low[-1], recover, prepare, run[0]],
            'obstacle-hit': [hit, impact], 'stumble': [hit, prepare],
            'recover': [impact, prepare, run[0]], 'defeat': [hit, impact],
            'record-break': [idle, victory, idle],
        }
    for direction in ('s', 'se', 'n', 'ne', 'sw', 'nw'):
        gait_row = gaits[direction]
        prepare, air, fall, landing, crawl, salute = actions[direction]
        world[direction] = action_poses(standing[direction], (prepare, air, air, fall, landing, crawl, salute),
                                        walk[direction], gait_row[:4], gait_row[4:], [prepare, crawl, landing])
    for direction, poses in crawls.items():
        world[direction].update({'crawl': poses, 'crawl-idle': [poses[0]]})
    return world, side


def populate(atlas, sprites, group, library, baseline, *, runner=False, refined_gaits=False):
    dest = {}
    for state, old in baseline.items():
        clip = deepcopy(old)
        source = clip.get('sharedFrameSource', state)
        if runner and state == 'dash':
            source = 'dash'
            clip.pop('sharedFrameSource', None)
        elif runner and state == 'skid':
            source = 'skid'
            clip.pop('sharedFrameSource', None)
        directions = list(old.get('framesByDirection', ())) or list(SIDE_DIRECTIONS)
        count = len(old['frames'])
        for direction in directions:
            count = max(count, len(library[direction][source]))
        if refined_gaits and state in ('walk', 'run', 'sprint'):
            count = len(library[directions[0]][source])
            clip['contactFrames'] = [0, count // 2]
        elif runner and state in ('run', 'sprint'):
            count = 32
            clip['contactFrames'] = [0, 16]
        elif state in ('walk', 'run', 'sprint'):
            unique = len(library[directions[0]][source])
            count = max(count, 16) if unique == 8 else count
            clip['contactFrames'] = [0, count // 2]
        routes = {}
        for direction in directions:
            keys = library[direction][source]
            if runner or group == 'sideViewAnimations':
                key_ids = [f'side_{source}_{direction}_{index:03d}' for index in range(len(keys))]
            else:
                key_ids = [f'world_{direction}_{source}-{index:02d}' for index in range(len(keys))]
            sprites.update(zip(key_ids, keys, strict=True))
            routes[direction] = expose(key_ids, count)
        clip.update(framesByDirection=routes, frames=routes['e'], fps=old['fps'] * count / len(old['frames']))
        dest[state] = clip
    atlas[group] = dest


def create_atlas(layout, world, side, variant, target, cell, budget, *, refined_gaits=False):
    legacy = read(LEGACY / world_path(15, 'mobile' if variant == 'runner' else variant))
    atlas = {name: deepcopy(legacy[name]) for name in ('meta', 'pivot', 'display', 'render', 'motion', 'movement')}
    atlas['render']['smoothSampling'] = False
    atlas['meta'].update(version=16, variant=variant, referenceSha256=layout['referenceSha256'],
                         sourceKeyPoseCount=sum(item['sourcePoseCount'] for item in layout['sheets'].values()))
    sprites = {}
    if variant == 'runner':
        baseline = deepcopy(legacy['sideViewAnimations'])
        additional = {'run-start': (5, 24), 'slide-enter': (4, 32), 'slide-exit': (5, 30),
                      'obstacle-hit': (6, 24), 'stumble': (4, 20), 'recover': (4, 20),
                      'defeat': (4, 12), 'record-break': (6, 16)}
        for name, (count, fps) in additional.items():
            baseline[name] = {'frames': [None] * count, 'framesByDirection': dict.fromkeys(SIDE_DIRECTIONS),
                              'fps': fps, 'loop': False}
        atlas['meta']['directions'] = list(SIDE_DIRECTIONS)
        populate(atlas, sprites, 'animations', side, baseline, runner=True, refined_gaits=refined_gaits)
    else:
        atlas.update(speech=legacy['speech'], fallbacks=legacy['fallbacks'])
        populate(atlas, sprites, 'animations', world, legacy['animations'], refined_gaits=refined_gaits)
        populate(atlas, sprites, 'sideViewAnimations', side, legacy['sideViewAnimations'], refined_gaits=refined_gaits)
    atlas['meta']['animationCount'] = len(atlas['animations'])
    target.parent.mkdir(parents=True, exist_ok=True)
    max_axis = 4096 if variant in ('desktop', 'detail') else 2048
    save_trimmed(atlas, sprites, target, cell, budget, max_axis,
                 art_revision=REFINED_REVISION if refined_gaits else REVISION)


def verify_atlas(layout, variant, target, *, refined_gaits=False):
    atlas = read(target)
    atlas_meta = atlas['meta']
    revision = REFINED_REVISION if refined_gaits else REVISION
    assert (atlas_meta['slug'], atlas_meta['version'], atlas_meta['artRevision'], atlas_meta['variant']) == ('arsal', 16, revision, variant)
    assert atlas_meta['referenceSha256'] == layout['referenceSha256']
    image_path = target.with_name(atlas_meta['image'])
    assert atlas_meta['imageRevision'] == digest(image_path)
    legacy = read(LEGACY / world_path(15, 'mobile' if variant == 'runner' else variant))
    for field in ('pivot', 'display', 'movement', 'motion'):
        assert atlas[field] == legacy[field], (target, field)
    assert atlas['render'] == {**legacy['render'], 'smoothSampling': False}
    assert used_frames(atlas).keys() == atlas['frames'].keys()
    assert atlas_meta['generatedFrameCount'] == len(atlas['frames'])
    with Image.open(image_path) as sprite:
        pixels = sprite.convert('RGBA')
    assert pixels.size == (atlas_meta['size']['w'], atlas_meta['size']['h'])
    cell = atlas_meta['frameSize']['w']
    assert cell == atlas_meta['frameSize']['h']
    max_size = 4096 if variant in ('desktop', 'detail') else 2048
    budget = RUNNER_BUDGET_MIB if variant == 'runner' else BUDGETS[variant]
    assert max(pixels.size) <= max_size and pixels.width * pixels.height * 4 == atlas_meta['decodedBytes'] <= budget * 1024 ** 2
    scanned, boxes, distinct = {}, {}, {}
    occupancy = Image.new('1', pixels.size)
    for name, region in atlas['frames'].items():
        rect = frame_rect(region)
        x, y, right, bottom = rect
        trim = region['trim']
        assert trim['w'] == trim['h'] == cell
        assert 0 <= x < right <= pixels.width and 0 <= y < bottom <= pixels.height
        assert 0 <= trim['x'] <= cell - region['w'] and 0 <= trim['y'] <= cell - region['h']
        if rect not in scanned:
            assert occupancy.crop(rect).getbbox() is None, (target, name, 'atlas overlap')
            occupancy.paste(1, rect)
            frame = Image.new('RGBA', (cell, cell))
            frame.paste(pixels.crop(rect), (trim['x'], trim['y']))
            alpha = frame.getchannel('A')
            box = alpha.getbbox()
            assert alpha.getextrema() == (0, 255) and box and 0 < box[0] < box[2] < cell and 0 < box[1] < box[3] < cell, (target, name, box)
            scanned[rect] = (box, sha256(frame.tobytes()).hexdigest())
        boxes[name], distinct[name] = scanned[rect]
    assert len(scanned) == atlas_meta['packedPhysicalFrameCount']
    groups = {}
    for group in ('animations', 'sideViewAnimations'):
        if group not in atlas:
            continue
        groups[group] = {}
        previous = legacy['sideViewAnimations' if variant == 'runner' else group]
        assert previous.keys() <= atlas[group].keys()
        for state, clip in atlas[group].items():
            routes = clip['framesByDirection']
            names = clip['frames']
            assert clip['fps'] > 0 and routes['e'] == names
            old = previous.get(state)
            if old:
                assert clip['loop'] == old['loop']
                assert isclose(len(names) / clip['fps'], len(old['frames']) / old['fps'])
            assert len(routes) == (8 if group == 'animations' and variant != 'runner' else 2)
            assert all(len(route) == len(names) for route in routes.values())
            for route in routes.values():
                if state in ('idle', 'walk', 'run', 'sprint'):
                    height = median(boxes[name][3] - boxes[name][1] for name in route) / cell
                    assert .54 <= height <= .86, (target, state, height)
            groups[group][state] = {'exposures': len(names), 'durationMs': round(1000 * len(names) / clip['fps'], 4),
                                    'decodedPoses': {direction: len({distinct[name] for name in route})
                                                     for direction, route in routes.items()}}
            if refined_gaits and state in ('walk', 'run', 'sprint'):
                target_key_count = (16 if variant == 'runner' else 12) if state == 'walk' else (24 if variant == 'runner' else 16)
                assert len(names) == target_key_count == min(groups[group][state]['decodedPoses'].values()), (target, group, state)
    if variant == 'runner':
        clips = atlas['animations']
        rules = read(ROOT / 'resources/game/runner-rules.json')
        ceiling = min(item['y'] for item in rules['obstacleCatalog'] if item['y'] > 0)
        for direction in SIDE_DIRECTIONS:
            pose_routes = {state: clip['framesByDirection'][direction] for state, clip in clips.items()}
            run = {distinct[n] for n in pose_routes['run']}
            sprint = {distinct[n] for n in pose_routes['sprint']}
            assert len(run) == len(sprint) == (24 if refined_gaits else 8) and run.isdisjoint(sprint), (target, direction)
            visible_height = max((.94 - boxes[name][1] / cell) * rules['bodyHeight'] / atlas['render']['referenceBodyHeightRatio']
                                 for name in chain(pose_routes['slide'], pose_routes['slide-enter']))
            assert visible_height < ceiling, (direction, visible_height, ceiling)
            groups['animations']['slide']['maximumHeight' + direction.upper()] = round(visible_height, 3)
    return {'cell': cell, 'imageSha256': atlas_meta['imageRevision'], 'decodedBytes': atlas_meta['decodedBytes'],
            'physicalRegions': len(scanned), 'clips': groups}


def expected_atlases():
    return {**{variant: world_path(16, variant) for variant in WORLD_CELLS}, 'runner': RUNNER_PATH}


def write_manifests(layout, atlas_reports):
    path = RUNTIME / 'manifests'
    path.mkdir(exist_ok=True)
    manifest = read(LEGACY / 'manifests/character_manifest_v4.json')
    manifest.update(pack_version=16, art_revision=REVISION, production_status='candidate',
                    activation={'enabled': False, 'fallbackVersion': 15,
                                'pending': ['facial-fidelity', 'authored-pose-targets', 'independent-art-review', 'physical-device-acceptance']})
    manifest['source_of_truth'] = {'reference_manifest': 'arsal_reference_manifest.json'}
    manifest['runtime'].update(animation_manifest='arsal_animation_manifest_v16.json',
                               atlas_targets={variant: {'atlas': '../' + filename,
                                                       'image': '../' + read(RUNTIME / filename)['meta']['image']}
                                              for variant, filename in expected_atlases().items() if variant != 'runner'})
    write(path / 'arsal_reference_manifest.json', {
        'character_key': 'arsal', 'pack_version': 16, 'art_revision': REVISION,
        'reference_sha256': layout['referenceSha256'], 'master_sha256': layout['master'],
        'provenance': 'sources/arsal-v16-rebuild/layout.json',
    })
    identity = read(LEGACY / 'manifests/arsal_identity_contract.json')
    identity.update(version=16, referenceSha256=layout['referenceSha256'], master=layout['master'],
                    identifiers={'hair': 'swept-back black pompadour', 'face': 'dark moustache and deadpan eyes',
                                 'clothes': 'charcoal shirt and trousers, patterned necktie, polished black shoes',
                                 'rearMark': 'RETRO MIND embroidery with arcade icon'})
    write(path / manifest['identity_contract'], identity)
    write(path / manifest['runtime']['animation_manifest'], {
        'character_key': 'arsal', 'pack_version': 16, 'art_revision': REVISION,
        'source': 'sources/arsal-v16-rebuild/layout.json', 'root_motion': 'physics-authoritative',
        'timing': 'V15 clip duration, with held exposures where source poses are fewer than timing slots',
        'atlases': expected_atlases(),
    })
    write(path / manifest['runtime']['qa_status'], {
        'character_key': 'arsal', 'pack_version': 16, 'art_revision': REVISION, 'status': 'candidate',
        'independent_art_review': 'pending', 'physical_device_acceptance': 'not-tested',
        'games': {**dict.fromkeys(WORLD_GAMES, 'world'), **dict.fromkeys(PORTRAIT_GAMES, 'portrait'), 'dino-run': 'runner'},
        'atlasReports': atlas_reports,
    }, compact=True)
    write(path / 'character_manifest_v4.json', manifest)


def verify_source(layout):
    assert layout['character'] == 'arsal' and layout['artRevision'] == REVISION
    assert layout['groundPivot'] == [.5, .94] and set(layout['directions']) == set(DIRECTIONS)
    assert digest(ART / 'reference.webp') == layout['referenceSha256']
    for name, expected in layout['master'].items():
        assert digest(ART / name) == expected
        with Image.open(ART / name) as master:
            assert master.getchannel('A').getextrema() == (0, 255)
    sheets = {name: sheet(spec, ART) for name, spec in layout['sheets'].items()}
    for name, poses in sheets.items():
        assert len(poses) == layout['sheets'][name]['sourcePoseCount']
        assert all(pose.getchannel('A').getextrema() == (0, 255) for pose in poses)
        assert len({sha256(pose.tobytes()).digest() for pose in poses}) == len(poses)
    return sheets


def runtime_hashes():
    return {path.relative_to(RUNTIME).as_posix(): digest(path) for path in sorted(RUNTIME.rglob('*')) if path.is_file()}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--verify', action='store_true')
    args = parser.parse_args()
    layout_path = ART / 'layout.json'
    layout = read(layout_path)
    sheets = verify_source(layout)
    targets = expected_atlases()
    if args.verify:
        descriptor = read(ART / 'candidate.json')
        assert descriptor['active'] is False and descriptor['artRevision'] == REVISION
        assert descriptor['layoutSha256'] == digest(layout_path) and descriptor['files'] == runtime_hashes()
        assert read(RUNTIME / 'manifests/character_manifest_v4.json')['activation']['enabled'] is False
    else:
        world, side = build_frames(layout, sheets)
        for variant, filename in targets.items():
            cell, budget = ((96, RUNNER_BUDGET_MIB) if variant == 'runner' else (WORLD_CELLS[variant], BUDGETS[variant]))
            create_atlas(layout, world, side, variant, RUNTIME / filename, cell, budget)
        with Image.open(ART / 'portrait-native.webp') as original:
            portrait = original.copy()
        portrait.thumbnail((200, 202), Image.Resampling.LANCZOS)
        preview = Image.new('RGBA', (224, 224))
        preview.paste(portrait, ((224 - portrait.width) // 2, 211 - portrait.height))
        preview.save(RUNTIME / 'arsal-preview-v16.png', optimize=True)
    reports = {variant: verify_atlas(layout, variant, RUNTIME / filename) for variant, filename in targets.items()}
    if not args.verify:
        write_manifests(layout, reports)
        write(ART / 'candidate.json', {'character': 'arsal', 'version': 16, 'artRevision': REVISION,
                                       'active': False, 'layoutSha256': digest(layout_path), 'files': runtime_hashes()})
    print(f'Arsal {REVISION} candidate: {sum(map(len, sheets.values()))} source poses, six world qualities and Dino Run verified.')


if __name__ == '__main__':
    main()
