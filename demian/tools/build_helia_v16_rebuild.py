import argparse
from hashlib import sha256
from math import ceil, sqrt
from pathlib import Path
from statistics import median

from PIL import Image, ImageOps

from build_helia_v16 import (
    BUDGETS, DIRECTIONS, HELIA, ROOT, RUNNER_BUDGET, WORLD_CELLS, breath,
    clean_raster, digest, frame_rect, read, sheet, used_frames, write,
)
from validate_helia_v16 import face_direction

ART = ROOT / 'sources/helia-v16-rebuild'
RUNTIME = ART / 'runtime'
REVISION = '16.3'
LAYOUT = ART / 'layout.json'
MIRRORS = {'w': 'e', 'nw': 'ne', 'sw': 'se'}
WORLD_GAMES = ('open-world', 'after-hours', 'cafe-rush')
PORTRAIT_GAMES = ('cafe-critters', 'coffee-crash', 'cafe-drift')
WORLD_TRANSITIONS = {
    'idle:walk': 'start', 'idle:run': 'run-start', 'idle:sprint': 'sprint-start',
    'walk:idle': 'stop', 'run:idle': 'run-stop', 'sprint:idle': 'sprint-stop',
    'walk:run': 'walk-to-run', 'walk:sprint': 'walk-to-sprint', 'run:sprint': 'run-to-sprint',
}
RUNNER_TRANSITIONS = {'run:sprint': 'run-to-sprint'}
SLIDE_EXITS = [*(f'slide-exit-{index}' for index in range(7)), 'slide-exit']
EXTRA_CLIP_TIMES = {
    'run-start': .16, 'sprint-start': .16, 'run-stop': .18, 'sprint-stop': .22,
    'walk-to-run': .13, 'walk-to-sprint': .15, 'run-to-sprint': .13,
    'land-walk': .13, 'land-run': .13, 'land-sprint': .13, 'hard-landing': .23,
}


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


def world_poses(sheets, layout):
    from helia_motion_art import align_standing, breathe, grounded_bridge, world_air, world_gaits, world_transitions

    standing = dict(zip(layout['directions'], sheets['turnaround'], strict=True))
    walk = with_mirrors(rows(sheets, layout, 'world-walk'))
    gait = rows(sheets, layout, 'world-gait')
    air = with_mirrors(rows(sheets, layout, 'world-air'))
    low = with_mirrors(rows(sheets, layout, 'world-low-social'))
    crawl_poses = rows(sheets, layout, 'world-crawl')
    world = {}
    for direction in DIRECTIONS:
        idle = align_standing(standing[direction], walk[direction][1])
        crouch, crawl, slide, wave, win = low[direction]
        steps, run, sprint = world_gaits(direction, walk[direction], gait[direction])
        low_loop = [crouch, slide, breath(slide, 1), crouch] if direction not in ('e', 'w') else [slide, slide, breath(slide, 1), crouch]
        transitions = world_transitions(idle, steps, run, sprint)
        world[direction] = {
            'idle': breathe(idle), 'walk': steps, 'run': run, 'sprint': sprint,
            'turn': grounded_bridge(steps[0], steps[0], 6, steps[2]),
            'crouch': breathe(crouch, 4), 'crawl': crawl_poses[direction], 'crawl-idle': [crawl],
            'slide': low_loop,
            'wave': [idle, wave, breath(wave, 1), wave, idle],
            'celebrate': [idle, wave, win, breath(win, 1), win, idle],
            'win': [idle, wave, win, breath(win, 1), win, idle],
            'skid': transitions['sprint-stop'],
            **transitions,
            **world_air(air[direction], idle, steps, run, sprint),
        }
    return world


def runner_poses(sheets, world):
    from helia_motion_art import align_standing, breathe, runner_air, runner_motion, sample_keys

    right, left = sheets['runner-east'], sheets['runner-west']
    slides = sheets['runner-slide']
    specs = {
        'e': (right[:12], sheets['runner-east-sprint'], slides[:8], right[22], right[23]),
        'w': (left[:12], left[12:24], slides[8:], left[27], world['w']['win'][2]),
    }
    runners = {}
    for direction, (run, sprint, slide, hit, victory) in specs.items():
        idle = world[direction]['idle'][0] if direction == 'e' else align_standing(left[-1], world[direction]['walk'][3])
        prepare, _, _, _, _, impact = runner_air(sheets, direction)
        gait = runner_motion(sheets, direction, idle, world[direction]['walk'], run, sprint, slide)
        runners[direction] = {
            **gait, 'crouch': breathe(prepare, 4), 'ready': [idle, prepare, idle],
            'skid': sample_keys([gait['run'][0], hit, idle], 6),
            'dash': gait['sprint'][::4], 'turn': [idle, prepare, gait['run'][0], idle],
            'obstacle-hit': sample_keys([hit, prepare, impact], 6),
            'stumble': sample_keys([hit, impact, gait['run'][0]], 4),
            'recover': sample_keys([impact, prepare, gait['run'][0]], 4),
            'defeat': sample_keys([hit, prepare, impact], 4),
            'record-break': [idle, victory, breath(victory, 1), victory, idle],
        }
    return runners


def populate(atlas, artwork, group, library, label):
    for state, clip in atlas[group].items():
        source = clip.get('sharedFrameSource') or ('sprint' if label == 'world' and state == 'dash' else state)
        routes = {}
        for direction in clip['framesByDirection']:
            poses = library[direction][source]
            if source in ('wave', 'celebrate', 'win', 'ready', 'record-break') and len(poses) < len(clip['frames']):
                poses = hold(poses, len(clip['frames']))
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
        previous_count = len(clip['frames'])
        clip['framesByDirection'] = routes
        clip['frames'] = routes['e']
        clip['fps'] *= len(clip['frames']) / previous_count


def add_clips(atlas, transitions, *, runner=False):
    group = atlas['animations']
    directions = group['idle']['framesByDirection']
    names = (*transitions.values(), *SLIDE_EXITS, 'hard-landing') if runner else (
        *transitions.values(), 'land-walk', 'land-run', 'land-sprint', 'hard-landing',
    )
    for name in names:
        phased = '-to-' in name or name.endswith('stop')
        variants = (name, name + '-b') if phased else (name,)
        for variant in variants:
            if variant not in group:
                group[variant] = {'frames': ['placeholder'], 'framesByDirection': dict.fromkeys(directions),
                                  'fps': 1 / (1 / 6 if name in SLIDE_EXITS else EXTRA_CLIP_TIMES.get(name, .16)),
                                  'loop': False}
    atlas['motion']['transitionClips'] = transitions
    if runner:
        atlas['motion']['slideExitClips'] = SLIDE_EXITS
        atlas['motion']['runHandoffClips'] = ['run-start', 'land', 'hard-landing', 'slide-exit']
    else:
        atlas['motion']['turnClip'] = 'turn'
        atlas['motion']['movingLandingClips'] = {name: 'land-' + name for name in ('walk', 'run', 'sprint')}
        group['start']['fps'] = len(group['start']['frames']) / .16
        group['stop']['fps'] = len(group['stop']['frames']) / .16
        group['turn']['fps'] = len(group['turn']['frames']) / .10
    atlas['meta']['animationCount'] = len(group)


def pack_shelves(items, width, max_axis):
    shelves = []
    positions = {}
    height = 0
    for name, pixels, _ in items:
        w, h = pixels.size
        shelf = max((row for row in shelves if row[2] + w <= width), key=lambda row: row[2], default=None)
        if shelf is None:
            shelf = [height, h, 0]
            height += h
            if height > max_axis:
                return None
            shelves.append(shelf)
        positions[name] = {'x': shelf[2], 'y': shelf[0], 'w': w, 'h': h}
        shelf[2] += w
    return max(row[2] for row in shelves), height, positions


def save_trimmed(atlas, artwork, path, target_cell, budget, max_axis, *, art_revision=REVISION):
    unique, frames, signatures = {}, {}, {}
    for name in used_frames(atlas):
        image = artwork[name]
        signature = sha256(image.tobytes()).digest()
        original = signatures.setdefault(signature, name)
        frames[name] = original
        if original == name:
            unique[name] = image

    for cell in range(target_cell, 31, -1):
        items = []
        for name, image in unique.items():
            pixels = clean_raster(image, cell)
            left, top, right, bottom = pixels.getchannel('A').getbbox()
            x, y = max(left - 1, 0), max(top - 1, 0)
            cut = pixels.crop((x, y, min(right + 1, cell), min(bottom + 1, cell)))
            items.append((name, cut, {'x': x, 'y': y, 'w': cell, 'h': cell}))
        items.sort(key=lambda slot: (-slot[1].height, -slot[1].width, slot[0]))
        side = ceil(sqrt(sum(pixels.width * pixels.height for _, pixels, _ in items)))
        widths = {min(max_axis, max(items[0][1].width, round(side * multiplier)))
                  for multiplier in (.85, 1, 1.15, 1.3, 1.45, 1.6)}
        layouts = [layout for width in sorted(widths) if (layout := pack_shelves(items, width, max_axis))]
        if layouts:
            w, h, positions = min(layouts, key=lambda layout: (layout[0] * layout[1], max(layout[:2])))
            if w * h * 4 <= budget * 1024 ** 2:
                break
    else:
        raise ValueError(f'Cannot fit {path.name} within the decoded atlas budget')

    raster = Image.new('RGBA', (w, h))
    for name, image, trim in items:
        region = positions[name]
        raster.paste(image, (region['x'], region['y']))
        region['trim'] = trim
    image_name = 'sprites.webp' if path.name == 'atlas.json' else path.name.replace('-atlas-', '-spritesheet-').replace('.json', '.png')
    target = path.with_name(image_name)
    if target.suffix == '.png':
        raster = raster.quantize(colors=256, method=Image.Quantize.FASTOCTREE)
        palette = raster.getpalette('RGBA')
        palette[3::4] = [255 if alpha >= 248 else alpha for alpha in palette[3::4]]
        raster.putpalette(palette, rawmode='RGBA')
        raster.save(target, optimize=True)
    else:
        raster.save(target, lossless=True, exact=True, method=4)
    atlas['frames'] = {name: positions[key] for name, key in frames.items()}
    atlas['meta'].pop('grid', None)
    atlas['meta'].update(artRevision=art_revision, image=image_name, imageRevision=digest(target),
                         size={'w': w, 'h': h}, frameSize={'w': cell, 'h': cell}, decodedBytes=w * h * 4,
                         generatedFrameCount=len(frames), packedPhysicalFrameCount=len(unique))
    write(path, atlas, compact=True)


def save_world(layout, world, runner):
    for variant, cell in WORLD_CELLS.items():
        filename = f'helia-atlas-v16-{variant}.json'
        atlas = read(HELIA / filename)
        artwork = {}
        add_clips(atlas, WORLD_TRANSITIONS)
        populate(atlas, artwork, 'animations', world, 'world')
        side = {direction: {**world[direction], 'slide': runner[direction]['slide'],
                            'crouch': runner[direction]['crouch']} for direction in ('e', 'w')}
        for direction in side:
            side[direction]['dash'] = side[direction]['sprint']
            side[direction]['dodge'] = side[direction]['slide']
        populate(atlas, artwork, 'sideViewAnimations', side, 'side')
        atlas['meta']['referenceSha256'] = layout['referenceSha256']
        atlas['meta']['sourceKeyPoseCount'] = sum(spec['sourcePoseCount'] for spec in layout['sheets'].values())
        max_axis = 4096 if variant in ('desktop', 'detail') else 2048
        save_trimmed(atlas, artwork, RUNTIME / filename, cell, BUDGETS[variant], max_axis)


def save_runner(layout, runner):
    file = Path('dino-run-v16/atlas.json')
    atlas = read(HELIA / file)
    artwork = {}
    add_clips(atlas, RUNNER_TRANSITIONS, runner=True)
    populate(atlas, artwork, 'animations', runner, 'side')
    atlas['meta']['referenceSha256'] = layout['referenceSha256']
    (RUNTIME / file.parent).mkdir(parents=True, exist_ok=True)
    save_trimmed(atlas, artwork, RUNTIME / file, 96, RUNNER_BUDGET, 2048)


def verify_atlas(path, legacy, reference, budget, max_axis):
    atlas = read(path)
    previous = read(legacy)
    meta = atlas['meta']
    image_path = path.with_name(meta['image'])
    assert meta['slug'] == 'helia' and meta['version'] == 16 and meta['artRevision'] == REVISION
    assert meta['referenceSha256'] == reference and meta['imageRevision'] == digest(image_path)
    for field in ('pivot', 'display', 'movement', 'render'):
        assert atlas[field] == previous[field], f'{path.name}: gameplay contract changed in {field}'
    assert all(atlas['motion'][key] == value for key, value in previous['motion'].items())
    assert atlas['motion']['transitionClips'] == (RUNNER_TRANSITIONS if meta['variant'] == 'runner' else WORLD_TRANSITIONS)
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
        trim = region['trim']
        assert trim['w'] == trim['h'] == cell
        assert 0 <= trim['x'] <= cell - region['w'] and 0 <= trim['y'] <= cell - region['h']
        assert 0 <= x < right <= raster.width and 0 <= y < bottom <= raster.height
        if rect not in regions:
            image = Image.new('RGBA', (cell, cell))
            image.paste(raster.crop(rect), (trim['x'], trim['y']))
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
        assert previous.get(group, {}).keys() <= atlas.get(group, {}).keys()
        if group not in atlas:
            continue
        clips[group] = {}
        for state, clip in atlas[group].items():
            routes = clip['framesByDirection']
            old = previous[group].get(state)
            if old:
                assert list(routes) == list(old['framesByDirection'])
                assert clip['loop'] == old['loop']
                assert clip.get('contactFrames') == old.get('contactFrames')
            assert {len(route) for route in routes.values()} == {len(clip['frames'])}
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
                offsets = []
                for name in frames:
                    region = atlas['frames'][name]
                    image = Image.new('RGBA', (cell, cell))
                    image.paste(raster.crop(frame_rect(region)), (region['trim']['x'], region['trim']['y']))
                    offsets.append(face_direction(image, (0, 0, cell, cell), bounds[name], cell))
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
        check_motion_routes(atlas['animations'], direction, hashes, meta['variant'] == 'runner')
        metrics[direction] = direction_metrics
    return {'path': str(path.relative_to(RUNTIME)), 'cell': cell, 'decodedBytes': meta['decodedBytes'],
            'imageSha256': meta['imageRevision'], 'frameMetrics': metrics, 'clips': clips}


def check_motion_routes(clips, direction, hashes, runner):
    def poses(name):
        return [hashes[frame] for frame in clips[name]['framesByDirection'][direction]]

    floors = {'walk': 12, 'run': 24 if runner else 16, 'sprint': 24 if runner else 16,
              'takeoff': 5, 'jump': 6, 'fall': 6, 'land': 6}
    if runner:
        floors['slide'] = 8
    for name, minimum in floors.items():
        count = len(set(poses(name)))
        assert count >= minimum, (direction, name, count, minimum)
    for before, after in (('takeoff', 'jump'), ('jump', 'fall'), ('fall', 'land')):
        assert poses(before)[-1] == poses(after)[0], (direction, before, after)
    contacts = (0, 16) if runner else (0, 8)
    rules = RUNNER_TRANSITIONS if runner else WORLD_TRANSITIONS
    for edge, clip in rules.items():
        before, after = edge.split(':')
        for suffix, contact in zip(('', '-b'), contacts):
            name = clip + suffix
            if name not in clips:
                continue
            route = poses(name)
            assert route[0] == poses(before)[0 if before == 'idle' else contact], (direction, edge, suffix, 'entry')
            assert route[-1] == poses(after)[0 if after == 'idle' else contact], (direction, edge, suffix, 'exit')
    if runner:
        assert poses('slide-enter') == poses('slide')[:4]
        slides = poses('slide')
        for index, clip in enumerate(SLIDE_EXITS):
            assert poses(clip)[0] == slides[index], (direction, clip, 'slide-exit entry')
            assert poses(clip)[-1] == poses('run')[0], (direction, clip, 'slide-exit exit')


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
        'provenance': {'source': identity['source'], 'exposures': 'Registered V16.2 key poses and deterministic single-silhouette in-betweens',
                       'visualSource': 'Current user reference and the sealed V16.2 source sheets',
                       'motionSourceRevision': layout['motionSourceRevision'],
                       'motionGeneratorSha256': digest(Path(__file__).with_name('helia_motion_art.py')),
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
        assert descriptor['artRevision'] == REVISION and descriptor['layoutSha256'] == digest(LAYOUT)
        manifest = read(RUNTIME / 'manifests/helia_animation_manifest_v16.json')
        assert manifest['provenance']['motionGeneratorSha256'] == digest(Path(__file__).with_name('helia_motion_art.py'))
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
    print(f'Helia {REVISION} candidate: source, six world atlases and Dino Run passed static asset verification.')


if __name__ == '__main__':
    main()
