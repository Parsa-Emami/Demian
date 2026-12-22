import argparse
from hashlib import sha256
from pathlib import Path
from math import isclose, isfinite
from statistics import median

from PIL import Image, ImageDraw

from build_darya_v16 import ART_REVISION, DARYA, MANIFEST, PISHI, PIVOT, ROOT, SLIDE_EXITS, SOURCE, TRANSITIONS, VARIANTS, digest, legacy_atlas, read, read_source, require
from darya_v16_motion import DIRECTIONS, SIDE
from validate_helia_v16 import face_direction


def verify_regions(atlas, image, path):
    cell = atlas['meta']['frameSize']['w']
    occupied = Image.new('1', image.size)
    draw = ImageDraw.Draw(occupied)
    unique, frames = {}, {}
    for name, frame in atlas['frames'].items():
        x, y, w, h = (frame[key] for key in 'xywh')
        trim = frame['trim']
        geometry = (x, y, x + w, y + h)
        require(1 <= x < x + w < image.width and 1 <= y < y + h < image.height,
                f'{path.name}/{name}: packed bounds')
        require(trim['w'] == trim['h'] == cell and 0 < trim['x'] < trim['x'] + w < cell and
                0 < trim['y'] < trim['y'] + h < cell, f'{path.name}/{name}: logical bounds')
        if geometry not in unique:
            border = (x - 1, y - 1, x + w + 1, y + h + 1)
            require(occupied.crop(border).getbbox() is None, f'{path.name}/{name}: packed regions intersect')
            draw.rectangle((border[0], border[1], border[2] - 1, border[3] - 1), fill=1)
            cropped = image.crop(geometry)
            require(cropped.getchannel('A').getbbox() == (0, 0, w, h), f'{path.name}/{name}: trim does not match alpha')
            for inner, outer in (
                ((x, y, x + w, y + 1), (x, y - 1, x + w, y)),
                ((x, y + h - 1, x + w, y + h), (x, y + h, x + w, y + h + 1)),
                ((x, y, x + 1, y + h), (x - 1, y, x, y + h)),
                ((x + w - 1, y, x + w, y + h), (x + w, y, x + w + 1, y + h)),
            ):
                require(image.crop(inner).tobytes() == image.crop(outer).tobytes(), f'{path.name}/{name}: extrusion')
            sprite = Image.new('RGBA', (cell, cell))
            sprite.paste(cropped, (trim['x'], trim['y']))
            unique[geometry] = (sha256(sprite.tobytes()).hexdigest(), sprite.getchannel('A').getbbox(), geometry)
        frames[name] = unique[geometry]
    require(len(unique) == atlas['meta']['packedPhysicalFrameCount'], f'{path.name}: unique region count')
    return frames


def validate_atlas(path, axis, budget):
    atlas = read(path)
    meta = atlas['meta']
    texture = path.with_name(meta['image'])
    require(meta['version'] == 16 and meta['artRevision'] == ART_REVISION and meta['imageRevision'] == digest(texture), path.name)
    with Image.open(texture) as source:
        image = source.convert('RGBA')
    require(image.size == (meta['size']['w'], meta['size']['h']) and
            image.width * image.height * 4 == meta['decodedBytes'] <= budget and max(image.size) <= axis,
            f'{path.name}: texture budget or dimensions')
    require(image.getchannel('A').getextrema() == (0, 255), f'{path.name}: alpha')
    frames = verify_regions(atlas, image, path)
    for group in ('animations', 'sideViewAnimations'):
        for name, clip in atlas.get(group, {}).items():
            routes = clip['framesByDirection']
            require(isfinite(clip['fps']) and clip['fps'] > 0 and
                    {len(route) for route in routes.values()} == {len(clip['frames'])} and
                    all(frame in frames for route in routes.values() for frame in route), f'{path.name}/{name}: clip routes')
    return atlas, frames, image


def validate_darya(path, variant, axis):
    baseline = legacy_atlas(variant)
    atlas, frames, image = validate_atlas(path, axis, baseline['meta']['decodedBytes'])
    runner = variant == 'runner'
    clips = atlas['animations']
    cell = atlas['meta']['frameSize']['w']
    require(atlas['pivot'] == PIVOT and atlas['display'] == baseline['display'] and atlas['movement'] == baseline['movement'] and
            atlas['motion']['locomotionProfile'] == baseline['motion']['locomotionProfile'] and
            atlas['render']['physicsOwnsJumpHeight'] and atlas['render']['lockBodyScale'], f'{variant}: motion or scale changed')
    require(baseline['animations'].keys() <= clips.keys(), f'{variant}: missing legacy motion')
    image_bytes = path.with_name(atlas['meta']['image']).stat().st_size
    if runner:
        require(atlas['render']['paceByTrackProfile'] is True, 'Runner sprint must be reachable in every track profile')
        require(image_bytes <= (DARYA / 'dino-run-v15' / baseline['meta']['image']).stat().st_size,
                'V16 runner transfer exceeded the published V15 texture size')
    require(cell == VARIANTS[variant][0], f'{variant}: resolution differs from the release profile')
    floors = {'idle': 8, 'walk': 16, 'run': 32 if runner else 16, 'sprint': 32 if runner else 16,
              'takeoff': 6, 'jump': 8, 'fall': 8, 'land': 8, 'slide': 8}
    if not runner:
        floors['crawl'] = 8
    directions = SIDE if runner else DIRECTIONS
    counts = {name: {} for name in floors}
    runner_face, runner_clearance = {}, {}
    transitions = {'run:sprint': 'run-to-sprint'} if runner else TRANSITIONS
    for direction in directions:
        def poses(name):
            return [frames[frame] for frame in clips[name]['framesByDirection'][direction]]

        for name, minimum in floors.items():
            require(tuple(clips[name]['framesByDirection']) == directions, f'{variant}/{name}: directions')
            measures = poses(name)
            counts[name][direction] = len({sprite[0] for sprite in measures})
            require(counts[name][direction] >= minimum, f'{variant}/{direction}/{name}: too few decoded poses {counts[name][direction]}')
            if name in ('idle', 'walk', 'run', 'sprint'):
                stature = median(box[3] - box[1] for _, box, _ in measures) / cell
                require(.65 <= stature <= .73, f'{variant}/{direction}/{name}: visual scale {stature}')
        for name in ('walk', 'run', 'sprint'):
            for index in clips[name]['contactFrames']:
                require(abs(poses(name)[index][1][3] - PIVOT['y'] * cell) <= 1.2, f'{variant}/{direction}/{name}: grounded contact')
            old = baseline['animations'][name]
            require(isclose(len(poses(name)) / clips[name]['fps'], len(old['frames']) / old['fps']), f'{variant}/{name}: gait cadence')
        for first, last in (('takeoff', 'jump'), ('jump', 'fall'), ('fall', 'land')):
            require(poses(first)[-1][0] == poses(last)[0][0], f'{variant}/{direction}/{first}:{last}: air handoff')
        for edge, clip in transitions.items():
            first, last = edge.split(':')
            for side, suffix in enumerate(('', '-b')):
                if clip + suffix not in clips:
                    continue
                route = poses(clip + suffix)
                initial = poses(first)[side * len(poses(first)) // 2 if first != 'idle' else 0][0]
                final = poses(last)[side * len(poses(last)) // 2 if last != 'idle' else 0][0]
                require((route[0][0], route[-1][0]) == (initial, final), f'{variant}/{direction}/{edge}: gait handoff')
        if runner:
            scores = []
            for name in ('run', 'sprint'):
                for _, box, geometry in poses(name):
                    sprite = Image.new('RGBA', (cell, cell))
                    sprite.paste(image.crop(geometry), box[:2])
                    scores.append(face_direction(sprite, (0, 0, cell, cell), box, cell) * (1 if direction == 'e' else -1))
            runner_face[direction] = min(scores)
            require(runner_face[direction] >= .035, f'Runner {direction}: face heading {runner_face[direction]}')
            require(poses('slide-enter') == poses('slide')[:4], f'Runner {direction}: slide entry')
            for index, name in enumerate(SLIDE_EXITS):
                require(poses(name)[0][0] == poses('slide')[index][0] and poses(name)[-1][0] == poses('run')[0][0],
                        f'Runner {direction}: slide recovery {index}')
            rules = read(ROOT / 'resources/game/runner-rules.json')
            ceiling = min(row['y'] for row in rules['obstacleCatalog'] if row['y'] > 0)
            runner_clearance[direction] = max(PIVOT['y'] - box[1] / cell for _, box, _ in poses('slide')) * rules['bodyHeight'] / .70139
            require(runner_clearance[direction] < ceiling, f'Runner {direction}: slide clearance {runner_clearance[direction]}')
    return {'cellPixels': cell, 'decodedBytes': atlas['meta']['decodedBytes'], 'imageBytes': image_bytes, 'distinctDecodedFrames': counts,
            **({'minimumForwardFaceOffset': runner_face, 'maximumSlidePixels': runner_clearance} if runner else {})}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--report', type=str)
    args = parser.parse_args()
    layout = read(SOURCE / 'layout.json')
    descriptor = read(SOURCE / 'candidate.json')
    require(descriptor['active'] is False and descriptor['artRevision'] == ART_REVISION
            and descriptor['layoutSha256'] == digest(SOURCE / 'layout.json'), 'Candidate seal')
    manifest = read(DARYA / MANIFEST)
    require(manifest['art_revision'] == ART_REVISION and manifest['production_status'] == 'candidate'
            and manifest['activation']['enabled'] is False and manifest['activation']['fallbackPackVersion'] == 15,
            'Source candidate must preserve its production fallback')
    require(tuple(layout['masterFace']['boxes']) == tuple(layout['directions']) == DIRECTIONS,
            'Master face must cover all eight independent views')
    require(layout['masterPortrait']['sha256'] != layout['sheets']['turnaround']['sha256'], 'Master portrait must be independent')
    for source in (*layout['sheets'].values(), layout['masterFace'], layout['masterPortrait']):
        read_source(source)
    for group, base in (('world', DARYA), ('companion', PISHI)):
        for name, expected in descriptor['files'][group].items():
            require(digest(base / name) == expected, f'Unsealed runtime asset: {name}')
    for filename in ('darya-preview-v16.png', 'darya-selection-v16.png'):
        with Image.open(DARYA / filename) as portrait:
            require(portrait.size == (224, 224) and portrait.getchannel('A').getextrema() == (0, 255),
                    f'{filename}: square portrait with transparent background required')
    inventory = read(ROOT / 'docs/dcs-v16/darya/legacy-inventory.json')
    for name, expected in inventory['sourceFiles'].items():
        require(digest(ROOT.parent / name) == expected, f'Legacy rollback file changed: {name}')
    for name, expected in inventory['playableFiles'].items():
        archived = ROOT / 'sources/darya-v15/rollback' / Path(name).relative_to('playable/assets')
        require(digest(archived) == expected, f'Archived rollback file changed: {name}')
        require(not (ROOT.parent / name).exists(), f'Retired artwork shipped: {name}')
    report = {variant: validate_darya(DARYA / ('dino-run-v16/atlas.json' if variant == 'runner' else f'darya-atlas-v16-{variant}.json'),
                                     variant, cap) for variant, (_, cap) in VARIANTS.items()}
    pet, pet_frames, _ = validate_atlas(PISHI / 'atlas.json', 1024, 1024 ** 2)
    require(pet['meta']['slug'] == 'pishi' and set(pet['animations']) == {'idle', 'walk', 'run'}, 'Pishi motion routes')
    for state, clip in pet['animations'].items():
        require(tuple(clip['framesByDirection']) == DIRECTIONS, f'Pishi {state}: all directions required')
        for direction, route in clip['framesByDirection'].items():
            require(len({pet_frames[name][0] for name in route}) >= (2 if state == 'idle' else 6),
                    f'Pishi {direction}/{state}: too few distinct decoded poses')
    if args.report:
        from build_darya_v16 import write
        write(Path(args.report), report)
    print('Darya V16: six world variants, both runner directions, companion, and legacy rollback hashes verified.')


if __name__ == '__main__':
    main()
