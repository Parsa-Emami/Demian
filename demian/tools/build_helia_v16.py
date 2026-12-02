import hashlib
import json
from math import ceil, floor, isqrt, sqrt
from pathlib import Path

from PIL import Image

from validate_character_pack_v15 import BUDGETS, DIRECTIONS, VARIANTS


ROOT = Path(__file__).resolve().parents[1]
HELIA = ROOT / 'public/assets/characters/helia'
SOURCE = HELIA / 'source-v16'
GROUND = .94
CELL = 160
WORLD_CELLS = {**VARIANTS, 'desktop': 100, 'compact': 55}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def write(path, data, *, compact=False):
    options = {'separators': (',', ':')} if compact else {'indent': 2}
    path.write_text(json.dumps(data, ensure_ascii=False, **options) + '\n', encoding='utf-8')


def frame_rect(frame):
    x, y, w, h = (frame[key] for key in ('x', 'y', 'w', 'h'))
    return x, y, x + w, y + h


def sheet(spec):
    path = SOURCE / spec['file']
    cell = spec['cell']
    columns, rows = spec.get('grid', (4, 2))
    with Image.open(path) as image:
        if digest(path) != spec['sha256'] or image.size != (columns * cell, rows * cell):
            raise ValueError(f'{path}: source revision or dimensions do not match the layout')
        image = image.convert('RGBA')
    return [image.crop((x, y, x + cell, y + cell))
            for y in range(0, image.height, cell) for x in range(0, image.width, cell)]


def asset_set(path):
    atlas = read(path)
    with Image.open(path.with_name(atlas['meta']['image'])) as image:
        image = image.convert('RGBA')
    return atlas, {name: image.crop(frame_rect(region)) for name, region in atlas['frames'].items()}


def resample(frame, size):
    return frame.resize((size, size), Image.Resampling.LANCZOS)


def breath(frame, amount):
    size = frame.height
    hip = round(size * .61)
    chest = frame.crop((0, 0, size, hip))
    result = frame.copy()
    result.paste((0, 0, 0, 0), (0, 0, size, hip))
    result.paste(chest.resize((size, hip + amount), Image.Resampling.BICUBIC), (0, -amount))
    return result


def tween(first, second, progress, *, head):
    from build_character_pack_v15 import aligned_tween

    return aligned_tween(first, second, progress, head_height=head)


def loop(keyframes, samples, *, head):
    if samples % len(keyframes):
        raise ValueError('Gait samples must be evenly distributed among the contact and passing poses')
    steps = samples // len(keyframes)
    return [first if index == 0 else tween(first, keyframes[(key + 1) % len(keyframes)], index / steps, head=head)
            for key, first in enumerate(keyframes) for index in range(steps)]


def transition(keyframes, samples, *, head):
    frames = []
    for index in range(samples - 1):
        position = index * (len(keyframes) - 1) / (samples - 1)
        key = floor(position)
        phase = position - key
        frames.append(tween(keyframes[key], keyframes[key + 1], phase, head=head)
                      if phase else keyframes[key])
    return [*frames, keyframes[-1]]


def set_clip(clip, routes, *, default='e', contacts=None):
    previous = len(clip['frames'])
    clip['frames'] = routes[default]
    clip['framesByDirection'] = routes
    clip['fps'] *= len(clip['frames']) / previous
    if contacts is not None:
        clip['contactFrames'] = contacts


def used_frames(atlas):
    clips = [*atlas['animations'].values(), *atlas.get('sideViewAnimations', {}).values()]
    return dict.fromkeys(name for clip in clips
                         for route in (clip['frames'], *clip['framesByDirection'].values()) for name in route)


def save_atlas(atlas, artwork, path, new_size, budget, max_dimension=2048):
    images, keys, aliases = {}, {}, {}
    for name in used_frames(atlas):
        frame = artwork[name]
        signature = frame.size, hashlib.sha256(frame.tobytes()).digest()
        existing = keys.setdefault(signature, name)
        if existing == name:
            images[name] = frame
        else:
            aliases[name] = existing

    def shape(columns):
        rows = ceil(len(images) / columns)
        cell = min(new_size, max_dimension // max(columns, rows),
                   isqrt(budget * 1024 ** 2 // (4 * columns * rows)))
        return cell, columns, rows

    center = ceil(sqrt(len(images)))
    cell, columns, rows = max((shape(columns) for columns in range(center // 2, 2 * center + 1)),
                              key=lambda size: (size[0], -size[1] * size[2], -abs(size[1] - size[2])))
    texture = Image.new('RGBA', (cell * columns, cell * rows))
    frames = {}
    for index, (name, sprite) in enumerate(images.items()):
        x, y = index % columns * cell, index // columns * cell
        texture.paste(resample(sprite, cell), (x, y))
        frames[name] = {'x': x, 'y': y, 'w': cell, 'h': cell}
    frames.update({name: frames[source] for name, source in aliases.items()})
    atlas['frames'] = frames
    image = 'sprites.webp' if path.name == 'atlas.json' else path.name.replace('-atlas-', '-spritesheet-').replace('.json', '.png')
    target = path.with_name(image)
    options = {'lossless': True, 'exact': True, 'method': 4} if target.suffix == '.webp' else {'optimize': True}
    if target.suffix == '.png':
        texture = texture.quantize(colors=256, method=Image.Quantize.FASTOCTREE)
    texture.save(target, **options)
    atlas['meta'].update(version=16, image=image, imageRevision=digest(target),
                         size={'w': texture.width, 'h': texture.height}, frameSize={'w': cell, 'h': cell},
                         grid={'columns': columns, 'rows': rows}, decodedBytes=texture.width * texture.height * 4,
                         generatedFrameCount=len(frames), packedPhysicalFrameCount=len(images))
    write(path, atlas, compact=True)
    return {'atlas': '../' + path.name, 'image': '../' + image}


def runner_art(idle, walk, sources, side, slide_keys):
    gait, sprint, air, low = (sheet(sources[key]) for key in (
        f'runner-gait-{side}', f'sprint-{side}', f'runner-air-{side}', f'runner-low-{side}'))
    idle = resample(idle, 96)
    return {
        'idle': [idle, *(breath(idle, amount) for amount in (1, 2, 1, 0))],
        'walk': [resample(frame, 96) for frame in walk],
        'run': loop(gait, 32, head=29),
        'sprint': loop(sprint, 32, head=29),
        'takeoff': transition(air[:3], 6, head=29),
        'jump': transition(air[2:5], 6, head=29),
        'fall': transition(air[4:6], 6, head=29),
        'land': transition([air[6], air[7], idle], 8, head=29),
        'slide': loop([low[index] for index in slide_keys], 8, head=29),
        'crouch': [low[slide_keys[0]]],
    }


def runner_pack(standing, walks, layout):
    atlas, frames = asset_set(HELIA / 'dino-run-v15/atlas.json')
    clips = atlas['animations']
    routes = {}
    for direction, side in (('e', 'east'), ('w', 'west')):
        by_state = runner_art(standing[direction], walks[direction], layout['sources'], side,
                              layout['runnerSlideKeyIndices'][direction])
        for state, sequence in by_state.items():
            names = [f'side_{state}_{direction}_{index:03d}' for index in range(len(sequence))]
            frames.update(zip(names, sequence, strict=True))
            routes.setdefault(state, {})[direction] = names
    clips['sprint'].pop('sharedFrameSource', None)
    for state, clip in clips.items():
        set_clip(clip, routes[clip.get('sharedFrameSource', state)])
    directory = HELIA / 'dino-run-v16'
    directory.mkdir(exist_ok=True)
    atlas['meta']['referenceSha256'] = layout['referenceSha256']
    save_atlas(atlas, frames, directory / 'atlas.json', 84, 6)
    return clips, frames


def world_art(standing, walks, layout, legacy):
    sources = layout['sources']
    source_directions = ('s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw')
    sprints = [dict(zip(source_directions, sheet(sources[f'world-sprint-contact-{suffix}']), strict=True))
               for suffix in ('a', 'b')]
    routes = {}
    artwork = legacy.copy()

    def assign(state, direction, names, frames):
        ids = [f'world_{direction}_{name}' for name in names]
        artwork.update(zip(ids, frames, strict=True))
        routes.setdefault(state, {})[direction] = ids

    for direction, idle in standing.items():
        run_a, passing_a, run_b, passing_b, prepare, launch, tuck, impact = sheet(sources[f'action-{direction}'])
        idle_names = ('idle', 'breath-a', 'breath', 'breath-c')
        walk = loop(walks[direction], 16, head=40)
        run = loop([run_a, passing_a, run_b, passing_b], 16, head=40)
        sprint = loop([sprints[0][direction], passing_a, sprints[1][direction], passing_b], 16, head=40)
        recovery = transition([impact, idle], 4, head=40)
        descend = tween(tuck, launch, .7, head=40)
        assign('idle', direction, idle_names, [idle, *(breath(idle, amount) for amount in (1, 2, 1))])
        for state, cycle in (('walk', walk), ('run', run), ('sprint', sprint)):
            assign(state, direction, [f'{state}-{index:02d}' for index in range(len(cycle))], cycle)
        assign('takeoff', direction, ('prepare', 'launch'), [prepare, launch])
        assign('jump', direction, ('launch', 'rise', 'tuck'),
               [launch, tween(launch, tuck, .5, head=40), tuck])
        assign('fall', direction, ('tuck', 'descend', 'prepare'), [tuck, descend, prepare])
        assign('land', direction, ('impact', 'recover', 'recover-end', 'idle'), recovery)
        assign('crouch', direction, ('prepare',), [prepare])
        assign('start', direction, ('idle', 'start-lean', 'walk-00', 'walk-01'),
               [idle, tween(idle, walks[direction][0], .6, head=40), *walk[:2]])
        assign('stop', direction, ('run-08', 'impact', 'recover', 'recover-end', 'idle'),
               [run[8], *recovery])
        assign('turn', direction, ('breath', 'idle'), [breath(idle, 2), idle])

    if 'front-gesture' in sources:
        wave_a, wave_b, wave_c, wave_d, win_a, win_b, win_c, win_d = sheet(sources['front-gesture'])
        artwork.update({
            'world_s_wave-raise': wave_a, 'world_s_greet': wave_b, 'world_s_wave-peak': wave_c,
            'world_s_victory-raise': win_b, 'world_s_victory': win_c,
            'world_s_wave-lower': wave_d, 'world_s_victory-lower': win_d, 'world_s_victory-ready': win_a,
        })
        routes['wave'] = {'s': [f'world_s_{name}' for name in
                               ('idle', 'wave-raise', 'greet', 'wave-peak', 'greet', 'wave-lower', 'idle')]}
        routes['celebrate'] = {'s': [f'world_s_{name}' for name in
                                    ('victory-ready', 'victory-raise', 'victory', 'victory',
                                     'victory-lower', 'victory-ready', 'idle')]}
        routes['win'] = {'s': [f'world_s_{name}' for name in
                               ('victory-ready', 'victory-raise', 'victory', 'victory', 'victory-lower')]}
    return routes, artwork


def world_pack(standing, walks, layout, runner_clips, runner_frames):
    _, legacy = asset_set(HELIA / 'helia-atlas-v15-desktop.json')
    routes, artwork = world_art(standing, walks, layout, legacy)
    artwork.update(runner_frames)
    targets = {}
    for variant, cell in WORLD_CELLS.items():
        atlas = read(HELIA / f'helia-atlas-v15-{variant}.json')
        atlas['meta']['referenceSha256'] = layout['referenceSha256']
        if variant == 'lite':
            atlas['render']['smoothSampling'] = False
        atlas['meta']['sourceKeyPoseCount'] = sum(len(spec.get('poses', [])) for name, spec in layout['sources'].items()
                                                   if name.startswith(('walk-', 'action-')) or name in ('turnaround', 'front-gesture'))
        for state, clip in atlas['animations'].items():
            source = 'sprint' if state == 'dash' else clip.get('sharedFrameSource', state)
            replacement = routes.get(source, {})
            if replacement:
                directions = {direction: replacement.get(direction, original)
                              for direction, original in clip['framesByDirection'].items()}
                set_clip(clip, directions, contacts=[0, 8] if source in ('walk', 'run', 'sprint') else None)
        for state, clip in atlas['sideViewAnimations'].items():
            if state in runner_clips:
                clip.pop('sharedFrameSource', None)
                if 'sharedFrameSource' in runner_clips[state]:
                    clip['sharedFrameSource'] = runner_clips[state]['sharedFrameSource']
                set_clip(clip, runner_clips[state]['framesByDirection'])
        max_dimension = 4096 if variant in ('desktop', 'detail') else 2048
        targets[variant] = save_atlas(atlas, artwork, HELIA / f'helia-atlas-v16-{variant}.json', cell,
                                      BUDGETS[variant], max_dimension)
    resample(standing['s'], 224).save(HELIA / 'helia-preview-v16.png', optimize=True)
    return targets


def manifest(layout, targets):
    manifests = HELIA / 'manifests'
    name = 'character_manifest_v4-v16.json'
    path = manifests / name
    previous = read(path) if path.exists() else {}
    identity = 'helia_identity_contract_v16.json'
    animation = 'helia_animation_manifest_v16.json'
    clip_data = {}
    for pack, path in (('world', HELIA / 'helia-atlas-v16-mobile.json'), ('runner', HELIA / 'dino-run-v16/atlas.json')):
        clips = read(path)['animations']
        clip_data[pack] = {
            state: {'directions': list(clip['framesByDirection']), 'frameCount': len(clip['frames']),
                    'fps': clip['fps'], 'durationMs': round(1000 * len(clip['frames']) / clip['fps'], 6),
                    'loop': clip['loop'], 'contactFrames': clip.get('contactFrames', []),
                    **({'sharedFrameSource': clip['sharedFrameSource']} if 'sharedFrameSource' in clip else {})}
            for state, clip in clips.items()
        }
    candidate = read(manifests / 'character_manifest_v4.json')
    candidate.update(pack_version=16, production_status=previous.get('production_status', 'candidate'), identity_contract=identity,
                     source_of_truth={'reference_manifest': identity})
    candidate['runtime'].update(asset_manifest=name, identity_manifest=identity, animation_manifest=animation,
                                atlas_targets=targets, qa_status='helia_qa_status_v16.json',
                                runner={'atlas': '../dino-run-v16/atlas.json', 'image': '../dino-run-v16/sprites.webp'})
    candidate['activation'] = previous.get('activation', {
        'enabled': False, 'fallback': 'character_manifest_v4.json',
        'pending': ['independent-art-review', 'physical-device-acceptance'],
    })
    write(path, candidate)
    write(manifests / identity, {
        'character_key': 'helia', 'pack_version': 16, 'reference_sha256': layout['referenceSha256'],
        'turnaround_sha256': layout['sources']['turnaround']['sha256'], 'source': '../source-v16/layout.json',
        'archetype': 'grounded humanoid', 'pivot': layout['pivot'],
        'identity': ['short asymmetric warm brown waves', 'warm skin and brown eyes', 'rolled long-sleeve black Henley',
                     'wide pleated black trousers', 'silver pendant and rectangular belt buckle', 'black platform shoes'],
        'capabilities': ['ground-locomotion', 'side-view-runner', 'social'],
    })
    write(manifests / animation, {
        'character_key': 'helia', 'pack_version': 16, 'source': '../source-v16/layout.json',
        'world': '../helia-atlas-v16-mobile.json', 'runner': '../dino-run-v16/atlas.json',
        'clips': clip_data, 'root_motion': 'physics-authoritative',
        'states': {name: {'frames': clip['frameCount'], 'fps': clip['fps'], 'loop': clip['loop']}
                   for name, clip in clip_data['world'].items()},
        'provenance': {
            'world': {'turnaround': 'submitted reference', 'walk': 'eight new authored directional strips',
                      'run_and_air': 'new directional keyframes with deterministic in-betweens',
                      'sprint': 'previous Helia V16 contact keys with new passing poses',
                      'low_motion_and_non_front_gestures': 'existing Helia V15',
                      'front_wave_and_victory': 'submitted reference'},
            'runner': {'idle_and_walk': 'submitted reference',
                       'run_sprint_air_and_low_motion': 'previous Helia V16 authored keys and in-betweens'},
        },
        'future_pack_status': {'fighting': 'pose studies', 'platformer': 'pose studies'},
    })


def main():
    import cv2

    cv2.setNumThreads(1)
    layout = read(SOURCE / 'layout.json')
    if tuple(layout['directions']) != DIRECTIONS:
        raise ValueError('Helia source direction order must match Demian runtime')
    standing = dict(zip(DIRECTIONS, sheet(layout['sources']['turnaround']), strict=True))
    walks = {direction: sheet(layout['sources'][f'walk-{direction}']) for direction in DIRECTIONS}
    runner_clips, runner_frames = runner_pack(standing, walks, layout)
    targets = world_pack(standing, walks, layout, runner_clips, runner_frames)
    manifest(layout, targets)


if __name__ == '__main__':
    main()
