import argparse
from hashlib import sha256
from pathlib import Path
from statistics import median

from PIL import Image, ImageOps

from build_helia_v16 import (
    BUDGETS, DIRECTIONS, HELIA, ROOT, RUNNER_BUDGET, WORLD_CELLS, breath,
    clean_raster, digest, frame_rect, read, save_atlas, sheet, used_frames, write,
)
from validate_helia_v16 import face_direction

ART = ROOT / 'sources/helia-v16-rebuild'
RUNTIME = ART / 'runtime'
REVISION = '16.2'
LAYOUT = ART / 'layout.json'
MIRRORS = {'w': 'e', 'nw': 'ne', 'sw': 'se'}
WORLD_GAMES = ('open-world', 'after-hours', 'cafe-rush')
PORTRAIT_GAMES = ('cafe-critters', 'coffee-crash', 'cafe-drift')


def rows(sheets, layout, name):
    columns = layout['sheets'][name]['grid'][0]
    return {direction: sheets[name][index * columns:(index + 1) * columns]
            for index, direction in enumerate(layout['sheets'][name]['directions'])}


def with_mirrors(directional):
    return {**directional, **{target: [ImageOps.mirror(frame) for frame in directional[source]]
                             for target, source in MIRRORS.items() if target not in directional}}


def hold(keys, count):
    if not keys or len(keys) > count:
        raise ValueError(f'Cannot fit {len(keys)} key poses into {count} exposures')
    return [keys[min(index * len(keys) // count, len(keys) - 1)] for index in range(count)]


def breathe(idle, count=3):
    return [idle, *(breath(idle, offset) for offset in range(1, count))]


def world_poses(sheets, layout):
    standing = dict(zip(layout['directions'], sheets['turnaround'], strict=True))
    walk = with_mirrors(rows(sheets, layout, 'world-walk'))
    gait = rows(sheets, layout, 'world-gait')
    air = with_mirrors(rows(sheets, layout, 'world-air'))
    low = with_mirrors(rows(sheets, layout, 'world-low-social'))
    crawl_poses = rows(sheets, layout, 'world-crawl')
    worlds = {}
    for direction in DIRECTIONS:
        idle = standing[direction]
        _, launch, apex, impact = air[direction]
        crouch, crawl, slide, wave, win = low[direction]
        first, second, long_a, long_b = gait[direction]
        steps = walk[direction]
        balance = breathe(crouch)
        landing = [impact, crouch, idle]
        worlds[direction] = {
            'idle': [*breathe(idle, 4), *reversed(breathe(idle, 4))],
            'walk': steps,
            'run': [first, steps[1], steps[2], second, steps[4], steps[5]],
            'sprint': [first, long_a, launch, second, long_b, steps[5]],
            'start': [idle, crouch, steps[0], steps[1]],
            'stop': [first, steps[2], crouch, idle],
            'turn': [steps[2], steps[1], idle],
            'takeoff': [crouch, first, launch],
            'jump': [launch, apex],
            'fall': [apex, launch, first],
            'land': landing,
            'crouch': balance,
            'crawl': crawl_poses[direction],
            'crawl-idle': [crawl],
            'slide': [crouch, slide, breath(slide, 1), crouch],
            'wave': [idle, wave, breath(wave, 1), wave, idle],
            'celebrate': [idle, wave, win, breath(win, 1), win, idle],
            'win': [idle, wave, win, breath(win, 1), win, idle],
            'skid': [long_a, steps[0], crouch, idle],
        }
    worlds['e']['slide'][0] = low['e'][2]
    worlds['w']['slide'][0] = low['w'][2]
    return worlds


def runner_poses(sheets, world):
    right = sheets['runner-east']
    left = sheets['runner-west']
    slide_keys = sheets['runner-slide']
    east_air = right[12:18]
    west_air = [left[24], left[25], left[25], left[26], left[26], left[27]]
    raw = {
        'e': (right[:12], sheets['runner-east-sprint'], east_air, slide_keys[:8], right[22], right[23]),
        'w': (left[:12], left[12:24], west_air, slide_keys[8:], left[27], world['w']['win'][2]),
    }
    runners = {}
    for direction, (run, sprint, air, slides, hit, victory) in raw.items():
        idle = world[direction]['idle'][0] if direction == 'e' else left[-1]
        prepare, takeoff, rise, apex, descend, land = air
        runners[direction] = {
            'idle': [*breathe(idle, 4), *reversed(breathe(idle, 4))],
            'walk': world[direction]['walk'],
            'run': run,
            'sprint': sprint,
            'takeoff': [prepare, takeoff, rise],
            'jump': [rise, apex, descend],
            'fall': [apex, descend, land],
            'land': [land, prepare, run[0]],
            'slide': slides,
            'crouch': breathe(prepare),
            'ready': [idle, prepare, idle],
            'skid': [run[0], hit, prepare, idle],
            'dash': sprint[:8],
            'turn': [idle, prepare, takeoff, run[0]],
            'run-start': [idle, prepare, takeoff, run[2]],
            'slide-enter': slides[:4],
            'slide-exit': [slides[-1], prepare, takeoff, run[1]],
            'obstacle-hit': [hit, prepare, land],
            'stumble': [hit, prepare, land, run[1]],
            'recover': [land, prepare, rise, run[0]],
            'defeat': [hit, prepare, land],
            'record-break': [idle, victory, breath(victory, 1), victory, idle],
        }
    return runners


def populate(atlas, artwork, group, library, label):
    for state, clip in atlas[group].items():
        source = clip.get('sharedFrameSource') or ('sprint' if group == 'animations' and label == 'world' and state == 'dash' else state)
        routes = {}
        for direction, legacy in clip['framesByDirection'].items():
            poses = library[direction][source]
            poses = hold(poses, len(legacy))
            names = []
            for index, pose in enumerate(poses):
                if label == 'side':
                    name = f'side_{source}_{direction}_{index:03d}'
                elif source == 'idle' and index == 0:
                    name = f'world_{direction}_idle'
                elif source == 'slide':
                    name = f'world_{direction}_slide-{("entry", "low", "hold", "exit")[index]}'
                elif source == 'land' and index == len(poses) - 1:
                    name = f'world_{direction}_idle'
                elif source in ('win', 'celebrate') and index == 4:
                    name = f'world_{direction}_win'
                else:
                    name = f'world_{direction}_{source}-{index:02d}'
                if name in artwork and artwork[name].tobytes() != pose.tobytes():
                    raise ValueError(f'Different art claims frame {name}')
                artwork[name] = pose
                names.append(name)
            routes[direction] = names
        clip['framesByDirection'] = routes
        clip['frames'] = routes['e']


def save_world(layout, world, runner):
    for variant, cell in WORLD_CELLS.items():
        filename = f'helia-atlas-v16-{variant}.json'
        atlas = read(HELIA / filename)
        artwork = {}
        populate(atlas, artwork, 'animations', world, 'world')
        side = {direction: {**world[direction], 'slide': runner[direction]['slide'],
                            'crouch': runner[direction]['crouch'], 'dash': world[direction]['sprint']}
                for direction in ('e', 'w')}
        for direction in side:
            side[direction]['dodge'] = side[direction]['slide']
        populate(atlas, artwork, 'sideViewAnimations', side, 'side')
        atlas['meta']['referenceSha256'] = layout['referenceSha256']
        atlas['meta']['sourceKeyPoseCount'] = sum(spec['sourcePoseCount'] for spec in layout['sheets'].values())
        max_axis = 4096 if variant in ('desktop', 'detail') else 2048
        save_atlas(atlas, artwork, RUNTIME / filename, cell, BUDGETS[variant], max_axis,
                   art_revision=REVISION, opaque_palette_core=True)


def save_runner(layout, runner):
    file = Path('dino-run-v16/atlas.json')
    atlas = read(HELIA / file)
    artwork = {}
    populate(atlas, artwork, 'animations', runner, 'side')
    atlas['meta']['referenceSha256'] = layout['referenceSha256']
    (RUNTIME / file.parent).mkdir(parents=True, exist_ok=True)
    save_atlas(atlas, artwork, RUNTIME / file, 96, RUNNER_BUDGET, art_revision=REVISION)


def verify_atlas(path, legacy, reference, budget, max_axis):
    atlas = read(path)
    previous = read(legacy)
    meta = atlas['meta']
    image_path = path.with_name(meta['image'])
    assert meta['slug'] == 'helia' and meta['version'] == 16 and meta['artRevision'] == REVISION
    assert meta['referenceSha256'] == reference and meta['imageRevision'] == digest(image_path)
    for field in ('pivot', 'display', 'motion', 'movement', 'render'):
        assert atlas[field] == previous[field], f'{path.name}: gameplay contract changed in {field}'
    assert used_frames(atlas).keys() == atlas['frames'].keys()
    dimensions = (meta['size']['w'], meta['size']['h'])
    assert meta['decodedBytes'] == dimensions[0] * dimensions[1] * 4 <= budget * 1024 ** 2
    assert max(dimensions) <= max_axis
    cell = meta['frameSize']['w']
    assert meta['frameSize']['h'] == cell

    with Image.open(image_path) as source:
        raster = source.convert('RGBA')
    assert raster.size == dimensions
    regions, hashes, bounds = {}, {}, {}
    for name, region in atlas['frames'].items():
        rect = frame_rect(region)
        x, y, right, bottom = rect
        assert x % cell == y % cell == 0 and right - x == bottom - y == cell
        assert 0 <= x < right <= raster.width and 0 <= y < bottom <= raster.height
        if rect not in regions:
            image = raster.crop(rect)
            alpha = image.getchannel('A')
            box = alpha.point(lambda pixel: 255 if pixel > 32 else 0).getbbox()
            assert box and 0 < box[0] < box[2] < cell and 0 < box[1] < box[3] < cell, (path, name, box)
            assert alpha.getextrema() == (0, 255), (path, name, alpha.getextrema())
            regions[rect] = sha256(image.tobytes()).hexdigest(), box
        hashes[name], bounds[name] = regions[rect]
    assert len(regions) == meta['packedPhysicalFrameCount']
    assert len(atlas['frames']) == meta['generatedFrameCount']

    clips = {}
    for group in ('animations', 'sideViewAnimations'):
        assert atlas.get(group, {}).keys() == previous.get(group, {}).keys()
        if group not in atlas:
            continue
        clips[group] = {}
        for state, clip in atlas[group].items():
            routes = clip['framesByDirection']
            old = previous[group][state]
            assert list(routes) == list(old['framesByDirection'])
            assert {key: value for key, value in clip.items() if key not in ('frames', 'framesByDirection')} == {
                key: value for key, value in old.items() if key not in ('frames', 'framesByDirection')}
            assert {len(route) for route in routes.values()} == {len(old['frames'])}
            assert clip['frames'] == routes['e']
            clips[group][state] = {
                'exposures': len(clip['frames']),
                'durationMs': round(1000 * len(clip['frames']) / clip['fps'], 4),
                'decodedPoses': {direction: len({hashes[frame] for frame in route}) for direction, route in routes.items()},
            }

    metrics = {}
    for direction in atlas['animations']['idle']['framesByDirection']:
        direction_metrics = {}
        for state in ('idle', 'walk', 'run', 'sprint'):
            clip = atlas['animations'][state]
            frames = clip['framesByDirection'][direction]
            boxes = [bounds[frame] for frame in frames]
            height = median(box[3] - box[1] for box in boxes) / cell
            assert .62 <= height <= .76, (path, direction, state, height)
            for contact in clip.get('contactFrames', []):
                if state != 'idle':
                    assert abs(boxes[contact][3] / cell - .94) <= .045, (path, direction, state, contact)
            direction_metrics[state] = {'visibleHeightRatio': round(height, 4)}
        if meta['variant'] == 'runner':
            for state in ('run', 'sprint'):
                frames = atlas['animations'][state]['framesByDirection'][direction]
                offsets = [face_direction(raster, frame_rect(atlas['frames'][frame]), bounds[frame], cell)
                           for frame in frames]
                signed = min(offset * (1 if direction == 'e' else -1) for offset in offsets)
                assert signed > .015, (path, direction, state, signed)
                direction_metrics[state]['minimumFaceOffset'] = round(signed, 4)
            assert set(hashes[name] for name in atlas['animations']['run']['framesByDirection'][direction]).isdisjoint(
                hashes[name] for name in atlas['animations']['sprint']['framesByDirection'][direction])
            slide_frames = [frame for state in ('slide', 'slide-enter')
                            for frame in atlas['animations'][state]['framesByDirection'][direction]]
            rules = read(ROOT / 'resources/game/runner-rules.json')
            ceiling = min(row['y'] for row in rules['obstacleCatalog'] if row['y'] > 0)
            ratio = read(ROOT / 'resources/game/character-visual-standard-v2.json')['characters']['helia']['standingHeightRatios']['sideView']
            visible_height = max((.94 - bounds[frame][1] / cell) * rules['bodyHeight'] / ratio for frame in slide_frames)
            assert visible_height < ceiling, (direction, visible_height, ceiling)
            assert all(abs(bounds[frame][3] / cell - .94) <= .025 for frame in slide_frames)
            direction_metrics['slide'] = {'visibleHeight': round(visible_height, 3), 'obstacleCeiling': ceiling}
        metrics[direction] = direction_metrics
    return {'path': str(path.relative_to(RUNTIME)), 'cell': cell, 'decodedBytes': meta['decodedBytes'],
            'imageSha256': meta['imageRevision'], 'frameMetrics': metrics, 'clips': clips}


def verify(layout):
    assert layout['character'] == 'helia' and layout['artRevision'] == REVISION
    for name, expected in layout['master'].items():
        assert digest(ART / name) == expected
        with Image.open(ART / name) as asset:
            assert asset.getchannel('A').getextrema() == (0, 255)
    atlas = {}
    for variant in WORLD_CELLS:
        file = Path(f'helia-atlas-v16-{variant}.json')
        atlas[variant] = verify_atlas(RUNTIME / file, HELIA / file, layout['referenceSha256'], BUDGETS[variant],
                                      4096 if variant in ('desktop', 'detail') else 2048)
    file = Path('dino-run-v16/atlas.json')
    atlas['runner'] = verify_atlas(RUNTIME / file, HELIA / file, layout['referenceSha256'], RUNNER_BUDGET, 2048)
    return atlas


def write_metadata(layout, atlases):
    metadata = RUNTIME / 'manifests'
    metadata.mkdir(exist_ok=True)
    manifest_name = 'character_manifest_v4-v16.json'
    candidate = read(HELIA / 'manifests' / manifest_name)
    candidate.update(art_revision=REVISION, production_status='candidate',
                     activation={'enabled': False, 'fallback': manifest_name, 'fallbackArtRevision': '16.1',
                                 'pending': ['independent-art-review', 'physical-device-acceptance',
                                             'required-frame-and-face-acceptance']})
    write(metadata / manifest_name, candidate)
    identity = read(HELIA / 'manifests' / candidate['identity_contract'])
    identity.update(art_revision=REVISION, reference_sha256=layout['referenceSha256'],
                    turnaround_sha256=layout['master']['turnaround-native.webp'],
                    source='demian/sources/helia-v16-rebuild/layout.json')
    write(metadata / candidate['identity_contract'], identity)
    clips = {'world': atlases['mobile']['clips']['animations'],
             'sideView': atlases['mobile']['clips']['sideViewAnimations'],
             'runner': atlases['runner']['clips']['animations']}
    write(metadata / candidate['runtime']['animation_manifest'], {
        'character_key': 'helia', 'pack_version': 16, 'art_revision': REVISION,
        'root_motion': 'physics-authoritative', 'clips': clips,
        'world': '../helia-atlas-v16-mobile.json', 'runner': '../dino-run-v16/atlas.json',
        'provenance': {'source': identity['source'], 'exposures': 'Authored key poses with explicit holds',
                       'visualSource': 'Current user reference and newly generated key poses',
                       'mirrored': {'turnaround': layout['mirroredTurnaround'],
                                    'worldWalk': ['w', 'nw'], 'worldAirAndSocial': ['w', 'nw', 'sw']}},
    })
    write(metadata / candidate['runtime']['qa_status'], {
        'character_key': 'helia', 'pack_version': 16, 'art_revision': REVISION,
        'status': 'candidate', 'asset_validation': 'passed',
        'independent_art_review': 'pending', 'physical_device_acceptance': 'not-tested',
        'reference_sha256': layout['referenceSha256'],
        'sourcePoseCount': sum(spec['sourcePoseCount'] for spec in layout['sheets'].values()),
        'atlases': atlases,
        'games': {**dict.fromkeys(WORLD_GAMES, 'world'), **dict.fromkeys(PORTRAIT_GAMES, 'portrait'), 'dino-run': 'runner'},
    }, compact=True)
    write(ART / 'candidate.json', {
        'character': 'helia', 'version': 16, 'artRevision': REVISION, 'active': False,
        'referenceSha256': layout['referenceSha256'], 'layoutSha256': digest(LAYOUT),
        'files': {target.relative_to(RUNTIME).as_posix(): digest(target)
                  for target in sorted(RUNTIME.rglob('*')) if target.is_file()},
    })


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--verify', action='store_true')
    args = parser.parse_args()
    layout = read(LAYOUT)
    sheets = {name: sheet(spec, ART) for name, spec in layout['sheets'].items()}
    assert all(pose.getchannel('A').getextrema() == (0, 255) for poses in sheets.values() for pose in poses)
    if args.verify:
        descriptor = read(ART / 'candidate.json')
        assert descriptor['active'] is False
        assert descriptor['layoutSha256'] == digest(LAYOUT)
        for file, expected in descriptor['files'].items():
            assert digest(RUNTIME / file) == expected, file
        verify(layout)
    else:
        RUNTIME.mkdir(exist_ok=True)
        world = world_poses(sheets, layout)
        runner = runner_poses(sheets, world)
        save_world(layout, world, runner)
        save_runner(layout, runner)
        clean_raster(world['s']['idle'][0], 224).save(RUNTIME / 'helia-preview-v16.png', optimize=True)
        write_metadata(layout, verify(layout))
    print('Helia 16.2 candidate: source, six world atlases and Dino Run passed static asset verification.')


if __name__ == '__main__':
    main()
