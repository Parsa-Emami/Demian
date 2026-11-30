import argparse
import hashlib
import json
from pathlib import Path
from statistics import median

from PIL import Image

from audit_dcs_v15_scale_directions import measure_frame
from character_art_registry import ACTIVE_CHARACTER_DEFINITIONS
from validate_character_pack_v14 import VARIANTS as V14_VARIANTS

VARIANTS = {**V14_VARIANTS, 'lite': 52, 'runtime': 88, 'desktop': 140}

ROOT = Path(__file__).resolve().parents[1] / 'public/assets/characters'
ACTIVE = tuple(slug for slug, profile in ACTIVE_CHARACTER_DEFINITIONS.items() if profile['pack_version'] == 15 or
               (ROOT / slug / 'manifests/character_manifest_v4-v15.json').is_file())
DIRECTIONS = ('s', 'sw', 'w', 'nw', 'n', 'ne', 'e', 'se')
BUDGETS = {'lite': 4, 'runtime': 12, 'detail': 34, 'compact': 12, 'mobile': 24, 'desktop': 34}
GAITS = {'idle': (.95, 1.05), 'walk': (.88, 1.05), 'run': (.82, 1.05), 'sprint': (.82, 1.05)}
DIRECTIONAL = ('idle', 'walk', 'run', 'sprint', 'start', 'stop', 'turn',
               'takeoff', 'jump', 'fall', 'land', 'crouch', 'crawl', 'crawl-idle', 'slide', 'wave', 'celebrate', 'win', 'dash', 'skid')
DINO_RUN_CHARACTERS = ('darya', 'uzudi', 'helia')


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def names(clip):
    return [*clip['frames'], *(name for direction in clip.get('framesByDirection', {}).values() for name in direction)]


def darya_motion_references():
    layout = load(ROOT / 'darya/source-v15/layout.json')
    assert tuple(layout['motion_references']) == ('mohana', 'zohre', 'kiana', 'mobina')
    return [load(ROOT / slug / f'{slug}-atlas-v14-mobile.json') for slug in layout['motion_references']]


def validate_reference_cadence(state, clip, references):
    for atlas in references:
        reference = atlas['animations'][state]
        assert all(clip.get(key) == reference.get(key) for key in ('loop', 'cycleCount')), state
        assert abs(len(clip['frames']) / clip['fps'] - len(reference['frames']) / reference['fps']) < 1e-6, state


def darya_runner_head_height(frame, top):
    pixels = frame.load()

    def skin(x, y):
        red, green, blue, alpha = pixels[x, y]
        return red >= 160 and green > 105 and blue > 55 and red > green * 1.15 and green > blue * 1.12 and alpha > 155

    crown = frame.getchannel('A').crop((0, top, frame.width, top + 12))
    left, _, right, _ = crown.point(lambda value: 255 if value > 32 else 0).getbbox()
    center = (left + right - 1) // 2
    face_columns = [x for y in range(top + 12, top + 24) for x in range(center - 3, center + 20) if skin(x, y)]
    assert face_columns, 'Darya runner frame needs a readable face'
    face_center = round(median(face_columns))
    jaw = []
    for x in range(face_center - 3, face_center + 5):
        last_skin = None
        for row in range(17, 34):
            if skin(x, top + row):
                if last_skin is not None and last_skin >= 21 and row - last_skin >= 5:
                    break
                last_skin = row
        if last_skin is not None:
            jaw.append(last_skin + 1)
    assert jaw, 'Darya runner frame needs a visible jaw'
    return median(jaw)


def validate(slug, variant, cell, target):
    directory = ROOT / slug
    atlas_path = directory / f'{slug}-atlas-v15-{variant}.json'
    image_path = directory / f'{slug}-spritesheet-v15-{variant}.png'
    atlas = load(atlas_path)
    meta = atlas['meta']
    assert target == {'atlas': f'../{atlas_path.name}', 'image': f'../{image_path.name}'}, variant
    assert meta['slug'] == slug and meta['version'] == 15 and meta['variant'] == variant and meta['image'] == image_path.name
    assert meta['imageRevision'] == hashlib.sha256(image_path.read_bytes()).hexdigest()
    assert meta['frameSize'] == {'w': cell, 'h': cell}
    assert tuple(meta['directions']) == DIRECTIONS
    assert atlas['pivot'] == {'x': .5, 'y': .94}
    assert atlas['render']['lockBodyScale'] and not atlas['render']['frameBlend']
    assert atlas['render']['physicsOwnsJumpHeight']
    if slug in ('darya', 'helia'):
        assert 'companion' not in atlas and 'companion' not in atlas['animations']
    ratio = atlas['render']['referenceBodyHeightRatio']
    world_height = atlas['display']['worldHeight']
    with Image.open(image_path) as packed:
        image = packed.convert('RGBA')
    assert image.size == (meta['size']['w'], meta['size']['h'])
    assert meta['decodedBytes'] == image.width * image.height * 4 <= BUDGETS[variant] * 1024 ** 2
    measures, pixels = {}, {}
    for name, bounds in atlas['frames'].items():
        x, y, w, h = (bounds[key] for key in ('x', 'y', 'w', 'h'))
        assert w == h == cell and x % cell == y % cell == 0, (variant, name)
        rect = (x, y, x + w, y + h)
        if rect not in measures:
            measures[rect] = measure_frame(image, bounds, atlas['pivot']['y'], ratio, world_height)
            pixels[rect] = hashlib.sha256(image.crop(rect).tobytes()).hexdigest()
        assert not measures[rect]['touches_edge'], (variant, name)
    assert len(measures) == meta['packedPhysicalFrameCount']
    assert len(atlas['frames']) == meta['generatedFrameCount']

    def rect(name):
        x, y, w, h = (atlas['frames'][name][key] for key in ('x', 'y', 'w', 'h'))
        return (x, y, x + w, y + h)

    world, side = atlas['animations'], atlas['sideViewAnimations']
    assert all(name in atlas['frames'] for clip in [*world.values(), *side.values()] for name in names(clip))
    for state in DIRECTIONAL:
        clip = world[state]
        assert tuple(clip['framesByDirection']) == DIRECTIONS
        sequences = [clip['framesByDirection'][direction] for direction in DIRECTIONS]
        assert {len(chain) for chain in sequences} == {len(clip['frames'])}
        for i in range(len(clip['frames'])):
            assert len({pixels[rect(chain[i])] for chain in sequences}) == len(DIRECTIONS), (variant, state, i)
        for chain in sequences:
            measured = [measures[rect(name)] for name in chain]
            if state in GAITS:
                height = median(frame['height_cell_ratio'] for frame in measured) / ratio
                low, high = GAITS[state]
                assert low <= height <= high, (variant, state, height)
                assert max(abs(frame['ground_offset_cell']) for frame in measured) <= .055
            if state in ('walk', 'run', 'sprint', 'crawl'):
                minimum = 4 if state == 'crawl' else 8 if variant in ('lite', 'runtime') else 12
                assert len({pixels[rect(name)] for name in chain}) >= minimum, (variant, state, chain)
                if state == 'crawl':
                    assert all(.38 <= frame['height_cell_ratio'] <= .58 for frame in measured), (variant, chain)
                    assert max(abs(frame['ground_offset_cell']) for frame in measured) < .037
                for index in clip['contactFrames']:
                    assert abs(measured[index]['ground_offset_cell']) <= .025, (variant, state, index)
            if state == 'land':
                assert len(chain) / clip['fps'] == atlas['motion']['locomotionProfile']['landingSeconds']
                heights = [frame['height_cell_ratio'] / ratio for frame in measured]
                assert .72 <= heights[0] <= .90, (variant, state, heights)
                assert min(heights[1:]) >= .88 and min(heights[-2:]) >= .95, (variant, state, heights)

    for state in ('idle', 'walk', 'run', 'takeoff', 'jump', 'fall', 'land', 'slide'):
        assert set(side[state]['framesByDirection']) == {'e', 'w'}
        assert all(name.startswith('side_') for name in names(side[state]))
        assert side[state]['framesByDirection']['e'] != side[state]['framesByDirection']['w']
    if slug in ('darya', 'uzudi'):
        reference_atlas = load(ROOT / 'arsal' / f'arsal-atlas-v15-{variant}.json')
        reference = reference_atlas['sideViewAnimations']
    if slug == 'uzudi':
        assert world == reference_atlas['animations'], (variant, 'world timing')
        for state, clip in side.items():
            expected = reference[state]
            assert {key: value for key, value in clip.items() if key not in ('frames', 'framesByDirection')} == {
                key: value for key, value in expected.items() if key not in ('frames', 'framesByDirection')
            }, (slug, variant, state, 'runner timing')
            assert len(clip['frames']) == len(expected['frames']), (slug, variant, state)
            assert {direction: len(sequence) for direction, sequence in clip.get('framesByDirection', {}).items()} == {
                direction: len(sequence) for direction, sequence in expected.get('framesByDirection', {}).items()
            }, (slug, variant, state, 'runner directions')
        for state in ('run', 'sprint'):
            clip = side[state]
            for direction, sequence in clip['framesByDirection'].items():
                bounds = [rect(name) for name in sequence]
                cycle = len(sequence) // clip['cycleCount']
                assert len(set(bounds[:cycle])) == cycle
                assert bounds == bounds[:cycle] * clip['cycleCount']
    if slug in ('darya', 'helia'):
        for direction, chain in world['slide']['framesByDirection'].items():
            glide = [measures[rect(name)] for name in chain[1:3]]
            assert chain[1:3] == [f'world_{direction}_slide-glide', f'world_{direction}_slide-extend']
            assert pixels[rect(chain[1])] != pixels[rect(chain[2])], (variant, direction)
            assert all(abs(frame['ground_offset_cell']) <= .025 and frame['height_cell_ratio'] <= ratio * .88
                       for frame in glide), (variant, direction, glide)
            assert world['jump']['framesByDirection'][direction][-1] == world['fall']['framesByDirection'][direction][0]
            assert world['fall']['framesByDirection'][direction][-1] == world['land']['framesByDirection'][direction][0]
    if slug == 'helia':
        source = directory / 'source-v15'
        layout = load(source / 'layout.json')
        profile = load(directory / 'manifests/helia_motion_profile.json')
        assert atlas['motion']['locomotionProfile'] == profile['locomotion_profile']
        assert profile['locomotion_profile']['referenceCharacter'] is None
        for state, expected in layout['runner_clips'].items():
            clip = side[state]
            assert len(clip['frames']) == (12 if state in ('run', 'sprint') else expected['frameCount'])
            assert abs(len(clip['frames']) / clip['fps'] - expected['frameCount'] / expected['fps']) < 1e-9
            assert all(clip.get(key) == expected.get(key) for key in ('cycleCount', 'loop')), (variant, state)
        source_cell = layout['cell']
        supplement = layout['turn_and_win']
        with Image.open(source / supplement['source']) as sheet:
            assert sheet.size == (source_cell * 2, source_cell)
            rear = sheet.crop((0, 0, source_cell, source_cell)).convert('RGBA')
            victory = sheet.crop((source_cell, 0, source_cell * 2, source_cell)).convert('RGBA')
        replacements = {
            'world_ne_idle': rear,
            'world_nw_idle': rear.transpose(Image.Transpose.FLIP_LEFT_RIGHT),
            'world_s_victory': victory,
        }
        for name, keyframe in replacements.items():
            resized = keyframe.resize((cell, cell), Image.Resampling.LANCZOS)
            assert pixels[rect(name)] == hashlib.sha256(resized.tobytes()).hexdigest(), (variant, name)
            assert abs(measures[rect(name)]['ground_offset_cell']) <= .025, (variant, name)
        for state in ('celebrate', 'win'):
            chain = world[state]['framesByDirection']['s']
            assert chain.count('world_s_victory') >= 2 and chain[-1] == 'world_s_idle'
            assert len({pixels[rect(name)] for name in chain}) >= 3
        assert 'world_s_victory' not in world['wave']['framesByDirection']['s']
        for filename, poses in (
            (layout['source'], layout['poses']),
            (layout['crawl']['source'], ('crawl-a', 'crawl-b')),
            (layout['world_motion']['source'], layout['world_motion']['poses']),
        ):
            with Image.open(source / filename) as sheet:
                assert sheet.size == (source_cell * len(DIRECTIONS), source_cell * len(poses))
                for y, pose in enumerate(poses):
                    for x, direction in enumerate(DIRECTIONS):
                        cell_bounds = (x * source_cell, y * source_cell, (x + 1) * source_cell, (y + 1) * source_cell)
                        keyframe = sheet.crop(cell_bounds).convert('RGBA').resize((cell, cell), Image.Resampling.LANCZOS)
                        name = f'world_{direction}_{pose}'
                        if name in replacements:
                            continue
                        assert pixels[rect(name)] == hashlib.sha256(keyframe.tobytes()).hexdigest(), (variant, name)
    if slug == 'darya':
        references = darya_motion_references()
        for state in ('idle', 'walk', 'run', 'sprint', 'takeoff', 'jump', 'fall', 'land', 'slide'):
            validate_reference_cadence(state, side[state], references)
            assert len(side[state]['frames']) == len(reference[state]['frames']), (variant, state)
        with Image.open(ROOT / 'arsal' / reference_atlas['meta']['image']) as reference_image:
            reference_idle = reference_atlas['animations']['idle']['framesByDirection']
            for direction, sequence in world['idle']['framesByDirection'].items():
                theirs = measure_frame(reference_image, reference_atlas['frames'][reference_idle[direction][0]],
                                       atlas['pivot']['y'], ratio, world_height)
                ours = measures[rect(sequence[0])]
                assert abs(ours['silhouette_height_px'] - theirs['silhouette_height_px']) <= 2, (variant, direction)
            reference_side_heights = [
                measure_frame(reference_image, reference_atlas['frames'][frame], atlas['pivot']['y'], ratio, world_height)
                ['silhouette_height_px'] for frame in reference['idle']['frames']
            ]
        side_heights = [measures[rect(frame)]['silhouette_height_px'] for frame in side['idle']['frames']]
        assert abs(median(side_heights) - median(reference_side_heights)) <= 2, variant
    slide = side['slide']
    if slug in DINO_RUN_CHARACTERS:
        visual_standard = load(ROOT.parents[2] / 'resources/game/character-visual-standard-v2.json')
        side_ratio = visual_standard['characters'][slug]['standingHeightRatios']['sideView']
        runner = load(ROOT.parents[2] / 'resources/game/runner-rules.json')
        ceiling = min(row['y'] for row in runner['obstacleCatalog'] if row['y'] > 0)
        for direction, sequence in slide['framesByDirection'].items():
            assert len({pixels[rect(name)] for name in sequence}) == len(sequence)
            for name in sequence:
                alpha = image.crop(rect(name)).getchannel('A')
                left, top, right, bottom = alpha.point(lambda value: 255 if value > 32 else 0).getbbox()
                visible_height = (atlas['pivot']['y'] - top / cell) * runner['bodyHeight'] / side_ratio
                assert visible_height <= ceiling - 1, (variant, name, visible_height)
                assert abs(bottom / cell - atlas['pivot']['y']) <= .02, (variant, name, bottom)
                minimum_width = cell * .63 if slug == 'uzudi' else bottom - top
                assert right - left >= minimum_width, (variant, name, left, right)
    assert set(names(slide)).isdisjoint(names(side['run']))
    assert max(measures[rect(name)]['height_cell_ratio'] / ratio * 58 for name in names(slide)) < 46
    assert world['stop']['loop'] is False and world['skid']['loop'] is False
    return world, side


def validate_character(slug, entry):
    manifest_path = ROOT / entry['manifest']
    if entry['pack_version'] != 15:
        manifest_path = manifest_path.with_name('character_manifest_v4-v15.json')
    manifest = load(manifest_path)
    assert manifest['character_key'] == slug and manifest['pack_version'] == 15
    source = ROOT / slug / 'source-v15'
    layout = load(source / 'layout.json')
    assert layout['character'] == slug and layout['version'] == 15
    assert hashlib.sha256((source / layout['source']).read_bytes()).hexdigest() == layout['source_sha256']
    assert len(layout['poses']) * len(layout['directions']) == 112
    crawl_source = layout['crawl']
    assert hashlib.sha256((source / crawl_source['source']).read_bytes()).hexdigest() == crawl_source['sha256']
    if slug in ('darya', 'helia'):
        for name in ('world_motion', 'runner_actions', 'runner_gait'):
            artwork = layout[name]
            assert hashlib.sha256((source / artwork['source']).read_bytes()).hexdigest() == artwork['sha256']
        if slug == 'helia':
            artwork = layout['turn_and_win']
            assert hashlib.sha256((source / artwork['source']).read_bytes()).hexdigest() == artwork['sha256']
    elif slug == 'uzudi':
        slide_source = layout['world_slide']
        assert hashlib.sha256((source / slide_source['source']).read_bytes()).hexdigest() == slide_source['sha256']
    targets = manifest['runtime']['atlas_targets']
    assert targets.keys() == VARIANTS.keys()
    expected_world, expected_side = None, None
    for variant, cell in VARIANTS.items():
        world, side = validate(slug, variant, cell, targets[variant])
        if expected_world is None:
            expected_world, expected_side = world, side
        assert world == expected_world and side == expected_side, variant
    assert set(manifest['animations']) == expected_world.keys()
    print(f'{slug} V15: six variants, eight distinct directional views, stable pivots, runner slide and decoded budgets verified.')


def validate_dino_run_pack(slug):
    directory = ROOT / slug / 'dino-run-v15'
    atlas = load(directory / 'atlas.json')
    reference_slug = 'helia' if slug == 'helia' else 'arsal'
    reference = load(ROOT / reference_slug / f'{reference_slug}-atlas-v15-mobile.json')
    references = darya_motion_references() if slug == 'darya' else None
    helia_timing = load(directory.parent / 'source-v15/layout.json')['runner_clips'] if slug == 'helia' else None
    meta, clips = atlas['meta'], atlas['animations']
    sprite = directory / 'sprites.webp'
    assert (meta['slug'], meta['version'], meta['variant'], meta['image']) == (slug, 15, 'runner', sprite.name)
    assert meta['imageRevision'] == hashlib.sha256(sprite.read_bytes()).hexdigest()
    assert atlas['pivot'] == reference['pivot'] and atlas['motion'] == reference['motion']
    assert atlas['render']['physicsOwnsJumpHeight'] and atlas['render']['lockBodyScale']
    with Image.open(sprite) as packed:
        image = packed.convert('RGBA')
    assert image.size == (meta['size']['w'], meta['size']['h'])
    budget = 4 if slug == 'uzudi' else 6
    assert image.width * image.height * 4 == meta['decodedBytes'] <= budget * 1024 ** 2
    cell = meta['frameSize']['w']
    assert cell == meta['frameSize']['h'] == 96
    assert set(atlas['frames']) == {frame for clip in clips.values() for frame in names(clip)}
    artwork, bounds = {}, {}
    for name, spec in atlas['frames'].items():
        x, y, w, h = (spec[key] for key in ('x', 'y', 'w', 'h'))
        assert w == h == cell and x % cell == y % cell == 0
        assert 0 <= x <= image.width - cell and 0 <= y <= image.height - cell
        frame = image.crop((x, y, x + cell, y + cell))
        left, top, right, bottom = frame.getchannel('A').point(lambda value: 255 if value > 32 else 0).getbbox()
        assert left > 0 and top > 0 and right < cell and bottom < cell, (slug, name)
        artwork[name], bounds[name] = frame, (left, top, right, bottom)

    core_states = ('idle', 'walk', 'run', 'sprint', 'takeoff', 'jump', 'fall', 'land', 'slide')
    for state in core_states:
        clip = clips[state]
        assert set(clip['framesByDirection']) == {'e', 'w'}
        east, west = (clip['framesByDirection'][direction] for direction in ('e', 'w'))
        assert clip['frames'] == east and len(east) == len(west)
        if references:
            count = 32 if state in ('run', 'sprint') else len(reference['sideViewAnimations'][state]['frames'])
            assert len(east) == count
            validate_reference_cadence(state, clip, references)
            if state in ('walk', 'run', 'sprint'):
                current = atlas['motion']['locomotionProfile']
                for ref in references:
                    expected = ref['motion']['locomotionProfile']
                    assert all(current[key] == expected[key] for key in ('phaseDriver', 'maxStrideHz'))
                    assert current['strideLengths'][state] == expected['strideLengths'][state]
        else:
            timing = helia_timing[state] if helia_timing else reference['sideViewAnimations'][state]
            count = timing['frameCount'] if helia_timing else len(timing['frames'])
            assert len(east) == count
            assert all(clip.get(key) == timing.get(key) for key in ('fps', 'loop', 'cycleCount'))
        for right, left in zip(east, west, strict=True):
            assert artwork[right].transpose(Image.Transpose.FLIP_LEFT_RIGHT).tobytes() == artwork[left].tobytes()

    if slug in ('darya', 'helia'):
        layout = load(directory.parent / 'source-v15/layout.json')
        actions = layout['runner_actions']
        if references:
            for name, frame in artwork.items():
                if '_e_' in name:
                    height = darya_runner_head_height(frame, bounds[name][1])
                    assert abs(height - actions['head_height']) <= 1.5, (slug, name, height)
        authored_actions = [
            ('descend', 'fall', 1), ('slide-reach', 'slide', 4), ('walk-contact-b', 'walk', 4),
        ]
        if slug == 'helia':
            authored_actions.extend((
                ('anticipation', 'takeoff', 0), ('lift', 'takeoff', 1), ('tuck', 'takeoff', 2),
                ('apex', 'jump', 1), ('release', 'jump', 3), ('contact', 'land', 0), ('neutral', 'idle', 0),
                ('slide-brace', 'slide', 0), ('slide-glide', 'slide', 2), ('slide-settle', 'slide', 6),
                ('walk-contact-a', 'walk', 0), ('walk-pass-a', 'walk', 2), ('walk-pass-b', 'walk', 6),
            ))
            assert {pose for pose, _, _ in authored_actions} == set(actions['poses'])
        with Image.open(directory.parent / 'source-v15' / actions['source']) as source:
            for pose, state, frame_index in authored_actions:
                index = actions['poses'].index(pose)
                x, y = index % 4 * cell, index // 4 * cell
                name = clips[state]['frames'][frame_index]
                assert artwork[name].tobytes() == source.crop((x, y, x + cell, y + cell)).convert('RGBA').tobytes(), pose
        with Image.open(directory.parent / 'source-v15' / layout['runner_gait']['source']) as source:
            poses = clips['run']['frames'][::4]
            assert source.size == (4 * cell, 2 * cell) and len(poses) == 8
            for i, name in enumerate(poses):
                x, y = i % 4 * cell, i // 4 * cell
                assert artwork[name].tobytes() == source.crop((x, y, x + cell, y + cell)).convert('RGBA').tobytes()
        for direction in ('e', 'w'):
            for start, end in (('takeoff', 'jump'), ('jump', 'fall'), ('land', 'idle')):
                start_frame = clips[start]['framesByDirection'][direction][-1]
                end_frame = clips[end]['framesByDirection'][direction][0]
                assert artwork[start_frame].tobytes() == artwork[end_frame].tobytes(), (start, end, direction)
            for state in ('walk', 'takeoff', 'jump', 'fall', 'land'):
                assert len({artwork[name].tobytes() for name in clips[state]['framesByDirection'][direction]}) == len(
                    clips[state]['frames']), (state, direction)

    standard = load(ROOT.parents[2] / 'resources/game/character-visual-standard-v2.json')
    ratio = standard['characters'][slug]['standingHeightRatios']['sideView']
    runner = load(ROOT.parents[2] / 'resources/game/runner-rules.json')
    ceiling = min(item['y'] for item in runner['obstacleCatalog'] if item['y'] > 0)
    ground = round(cell * atlas['pivot']['y'])
    for state in ('run', 'sprint', 'slide'):
        for direction, sequence in clips[state]['framesByDirection'].items():
            assert len({artwork[name].tobytes() for name in sequence}) == len(sequence), (slug, state, direction)
            for index, name in enumerate(sequence):
                left, top, right, bottom = bounds[name]
                if state == 'slide':
                    assert (ground - top) / cell * runner['bodyHeight'] / ratio <= ceiling - 1, (slug, name)
                    minimum_width = cell * .63 if slug == 'uzudi' else bottom - top
                    assert right - left >= minimum_width and abs(bottom - ground) <= 1, (slug, name)
                else:
                    assert abs(bottom - ground) <= (3 if slug == 'uzudi' and index % 3 == 2 else 1), (slug, name)
    for state in ('idle', 'walk', 'run', 'sprint'):
        heights = [bounds[name][3] - bounds[name][1] for name in clips[state]['frames']]
        assert .96 <= median(heights) / cell / ratio <= 1.05, (slug, state)
    assert artwork[clips['land']['frames'][-1]].tobytes() == artwork[clips['idle']['frames'][0]].tobytes()
    timing_label = {'darya': 'Mehna, Zohre, Kiana and Mobina', 'helia': 'own authored', 'uzudi': 'Arsal'}[slug]
    print(f"{slug} Dino Run: {len(clips['run']['frames'])} distinct frames in each direction, "
          f"{timing_label} cadence and low obstacle clearance verified.")


def validate_pishi():
    directory = ROOT.parent / 'companions/pishi'
    atlas = load(directory / 'atlas.json')
    image_path = directory / atlas['meta']['image']
    assert atlas['meta']['imageRevision'] == hashlib.sha256(image_path.read_bytes()).hexdigest()
    assert set(atlas['animations']) == {'idle', 'walk', 'run'}
    assert all(tuple(clip['framesByDirection']) == DIRECTIONS for clip in atlas['animations'].values())
    assert set(atlas['frames']) == {frame for clip in atlas['animations'].values() for frame in names(clip)}
    with Image.open(image_path) as image:
        assert image.width * image.height * 4 <= 2 * 1024 ** 2
        for frame in atlas['frames'].values():
            metrics = measure_frame(image, frame, atlas['pivot']['y'], .8, 1.3)
            assert not metrics['touches_edge'] and abs(metrics['ground_offset_cell']) < .1


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--characters', nargs='+', choices=ACTIVE, default=ACTIVE)
    roster = {entry['slug']: entry for entry in load(ROOT / 'character-manifest-v4.json')['characters']}
    args = parser.parse_args()
    for slug in args.characters:
        validate_character(slug, roster[slug])
        if slug in DINO_RUN_CHARACTERS:
            validate_dino_run_pack(slug)
    if 'darya' in args.characters:
        validate_pishi()


if __name__ == '__main__':
    main()
