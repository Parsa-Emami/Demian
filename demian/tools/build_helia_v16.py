import hashlib
import json
from math import ceil, floor, isqrt, sqrt
from pathlib import Path

from PIL import Image, ImageOps

from validate_character_pack_v15 import BUDGETS, DIRECTIONS, VARIANTS


ROOT = Path(__file__).resolve().parents[1]
HELIA = ROOT / 'public/assets/characters/helia'
SOURCE = HELIA / 'source-v16'
GROUND = .94
CELL = 160
WORLD_CELLS = {**VARIANTS, 'desktop': 100, 'compact': 55}
RUNNER_CELL = 128
RUNNER_BUDGET = 9
ART_REVISION = '16.1'
RUNNER_TRANSITIONS = {
    'run-start': 24, 'slide-enter': 32, 'slide-exit': 30, 'obstacle-hit': 24,
    'stumble': 20, 'recover': 20, 'defeat': 12, 'record-break': 16,
}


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


def sheet(spec, source=SOURCE):
    path = source / spec['file']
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


def clean_raster(frame, size):
    result = resample(frame, size)
    alpha = result.getchannel('A').point([0 if value < 24 else value for value in range(256)])
    result.putalpha(alpha)
    result.paste((0, 0, 0, 0), mask=alpha.point([255] + [0] * 255))
    return result


def breath(frame, amount):
    size = frame.height
    hip = round(size * .61)
    chest = frame.crop((0, 0, size, hip))
    result = frame.copy()
    result.paste((0, 0, 0, 0), (0, 0, size, hip))
    result.paste(chest.resize((size, hip + amount), Image.Resampling.BICUBIC), (0, -amount))
    return result


def tween(first, second, progress, *, head):
    from build_character_pack_v15 import aligned_tween, alpha_box

    frame = aligned_tween(first, second, progress, head_height=head)
    _, top, _, bottom = alpha_box(frame)
    heights = [box[3] - box[1] for box in (alpha_box(first), alpha_box(second))]
    if min(heights) - 3 <= bottom - top <= max(heights) + 3:
        return frame
    return first if progress <= .5 else second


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
    clips = [*atlas['animations'].values(), *atlas.get('sideViewAnimations', {}).values(),
             *atlas.get('arenaAnimations', {}).values()]
    return dict.fromkeys(name for clip in clips
                         for route in (clip['frames'], *clip['framesByDirection'].values()) for name in route)


def save_atlas(atlas, artwork, path, new_size, budget, max_dimension=2048, *, art_revision=ART_REVISION,
               opaque_palette_core=False):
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
        texture.paste(clean_raster(sprite, cell), (x, y))
        frames[name] = {'x': x, 'y': y, 'w': cell, 'h': cell}
    frames.update({name: frames[source] for name, source in aliases.items()})
    atlas['frames'] = frames
    image = 'sprites.webp' if path.name == 'atlas.json' else path.name.replace('-atlas-', '-spritesheet-').replace('.json', '.png')
    target = path.with_name(image)
    options = {'lossless': True, 'exact': True, 'method': 4} if target.suffix == '.webp' else {'optimize': True}
    if target.suffix == '.png':
        texture = texture.quantize(colors=256, method=Image.Quantize.FASTOCTREE)
        if opaque_palette_core:
            palette = texture.getpalette('RGBA')
            palette[3::4] = [255 if alpha >= 248 else alpha for alpha in palette[3::4]]
            texture.putpalette(palette, rawmode='RGBA')
    texture.save(target, **options)
    atlas['meta'].update(version=16, artRevision=art_revision, image=image, imageRevision=digest(target),
                         size={'w': texture.width, 'h': texture.height}, frameSize={'w': cell, 'h': cell},
                         grid={'columns': columns, 'rows': rows}, decodedBytes=texture.width * texture.height * 4,
                         generatedFrameCount=len(frames), packedPhysicalFrameCount=len(images))
    write(path, atlas, compact=True)
    return {'atlas': '../' + path.name, 'image': '../' + image}


def runner_art(idle, walk, sources, side, slide_keys):
    gait = sheet(sources['runner-forward'])
    transitions = sheet(sources['runner-transitions'])
    if side == 'west':
        gait = [ImageOps.mirror(frame) for frame in gait]
        transitions = [ImageOps.mirror(frame) for frame in transitions]
    air, low = ([resample(frame, RUNNER_CELL) for frame in sheet(sources[key])] for key in (
        f'runner-air-{side}', f'runner-low-{side}'))
    idle = resample(idle, RUNNER_CELL)
    walk = [resample(frame, RUNNER_CELL) for frame in walk]
    slide = [low[index] for index in slide_keys]
    run, sprint = gait[:8], gait[8:]
    (anticipation, push, brake, brace, _, _, slide_recover, rise, hit, stumble,
     recover, run_recover, defeat, ready, record, settle) = transitions
    return {
        'idle': [breath(idle, amount) for amount in (0, 1, 2, 3, 4, 3, 2, 1)],
        'walk': loop(walk, 16, head=38),
        'run': loop(run, 32, head=38),
        'sprint': loop(sprint, 32, head=38),
        'takeoff': transition(air[:3], 6, head=38),
        'jump': transition(air[2:5], 8, head=38),
        'fall': transition(air[4:6], 8, head=38),
        'land': transition([air[6], air[7], run[0]], 8, head=38),
        'slide': loop(slide, 8, head=38),
        'crouch': transition(slide[:2], 4, head=38),
        'ready': [idle, anticipation, ready, anticipation],
        'skid': transition([run[0], brake, brace, anticipation], 6, head=38),
        'dash': [anticipation, push, *sprint[:4], sprint[4], sprint[5]],
        'turn': [idle, brace, anticipation, idle],
        'run-start': transition([idle, anticipation, push, run[2]], 5, head=38),
        'slide-enter': transition(slide[:2], 4, head=38),
        'slide-exit': transition([slide[-1], slide_recover, rise, run[1]], 5, head=38),
        'obstacle-hit': [hit, hit, stumble, recover, defeat, defeat],
        'stumble': [hit, stumble, recover, run_recover],
        'recover': [recover, rise, run_recover, run[0]],
        'defeat': [brace, recover, defeat, defeat],
        'record-break': [ready, record, record, record, settle, idle],
    }


def runner_pack(standing, walks, layout):
    atlas, frames = asset_set(HELIA / 'dino-run-v15/atlas.json')
    clips = atlas['animations']
    atlas['render'].update(smoothSampling=False, paceByTrackProfile=True)
    routes = {}
    for direction, side in (('e', 'east'), ('w', 'west')):
        by_state = runner_art(standing[direction], walks[direction], layout['sources'], side,
                              layout['runnerSlideKeyIndices'][direction])
        for state, sequence in by_state.items():
            names = [f'side_{state}_{direction}_{index:03d}' for index in range(len(sequence))]
            frames.update(zip(names, sequence, strict=True))
            routes.setdefault(state, {})[direction] = names
    for state, clip in clips.items():
        if state in routes:
            clip.pop('sharedFrameSource', None)
        set_clip(clip, routes[clip.get('sharedFrameSource', state)])
    for state, fps in RUNNER_TRANSITIONS.items():
        clips[state] = {'frames': routes[state]['e'], 'framesByDirection': routes[state], 'fps': fps, 'loop': False}
    for state in ('run', 'sprint'):
        clips[state]['contactFrames'] = [0, 16]
    directory = HELIA / 'dino-run-v16'
    directory.mkdir(exist_ok=True)
    atlas['meta']['referenceSha256'] = layout['referenceSha256']
    save_atlas(atlas, frames, directory / 'atlas.json', 96, RUNNER_BUDGET)
    return clips, frames


def directional_board(sources, name, directions):
    frames = sheet(sources[name])
    return {direction: frames[index * 4:index * 4 + 4] for index, direction in enumerate(directions)}


def mirror_directions(poses, pairs):
    for target, source in pairs:
        poses[target] = [ImageOps.mirror(frame) for frame in poses[source]]


def world_art(standing, walks, layout):
    sources = layout['sources']
    source_directions = ('s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw')
    sprints = [dict(zip(source_directions, sheet(sources[f'world-sprint-contact-{suffix}']), strict=True))
               for suffix in ('a', 'b')]
    routes = {}
    artwork = {}
    low = directional_board(sources, 'world-crawl', ('s', 'n', 'e', 'se'))
    low.update(directional_board(sources, 'world-crawl-rear', ('ne', 'nw')))
    mirror_directions(low, (('w', 'e'), ('sw', 'se')))
    slides = dict(zip(DIRECTIONS, sheet(sources['world-slide']), strict=True))
    social = directional_board(sources, 'world-social', ('e', 'se', 'ne', 'n'))
    mirror_directions(social, (('w', 'e'), ('sw', 'se'), ('nw', 'ne')))

    def assign(state, direction, names, frames):
        ids, unique = [], {}
        for name, frame in zip(names, frames, strict=True):
            signature = hashlib.sha256(frame.tobytes()).digest()
            frame_id = unique.setdefault(signature, f'world_{direction}_{name}')
            artwork[frame_id] = frame
            ids.append(frame_id)
        routes.setdefault(state, {})[direction] = ids

    for direction, idle in standing.items():
        run_a, passing_a, run_b, passing_b, prepare, launch, tuck, impact = sheet(sources[f'action-{direction}'])
        idle_names = ('idle', 'breath-a', 'breath', 'breath-c')
        walk = loop(walks[direction], 16, head=40)
        run = loop([run_a, passing_a, run_b, passing_b], 16, head=40)
        sprint = loop([sprints[0][direction], passing_a, sprints[1][direction], passing_b], 16, head=40)
        crouch, reach_a, passing, reach_b = low[direction]
        slide = slides[direction]
        airborne = tween(launch, tuck, .5, head=40)
        descent = tween(tuck, launch, .27, head=40)
        lower = tween(prepare, impact, .5, head=40)
        last_heading = DIRECTIONS[(DIRECTIONS.index(direction) - 1) % len(DIRECTIONS)]
        assign('idle', direction, idle_names, [idle, *(breath(idle, amount) for amount in (1, 2, 3))])
        routes['idle'][direction].extend(routes['idle'][direction][::-1])
        for state, cycle in (('walk', walk), ('run', run), ('sprint', sprint)):
            assign(state, direction, [f'{state}-{index:02d}' for index in range(len(cycle))], cycle)
        air_states = {
            'takeoff': ([prepare, launch, airborne], 5),
            'jump': ([airborne, tuck, descent], 6),
            'fall': ([descent, lower, impact], 6),
            'land': ([impact, prepare, idle], 7),
        }
        for state, (keys, samples) in air_states.items():
            names = [f'{state}-{index:02d}' for index in range(samples)]
            if state == 'land':
                names[-1] = 'idle'
            assign(state, direction, names, transition(keys, samples, head=40))
        assign('crouch', direction, ('crouch-a', 'crouch-b', 'crouch-c', 'crouch-b'),
               [breath(crouch, amount) for amount in (0, 1, 2, 1)])
        assign('crawl-idle', direction, ('crouch-a',), [crouch])
        assign('crawl', direction, [f'crawl-{index:02d}' for index in range(8)],
               loop([reach_a, passing, reach_b, crouch], 8, head=40))
        assign('slide', direction, ('slide-entry', 'slide-low', 'slide-hold', 'slide-exit'),
               [tween(crouch, slide, .6, head=40), slide, breath(slide, 1), tween(slide, crouch, .65, head=40)])
        transitions = {
            'start': [idle, prepare, walk[0], walk[0], walk[1], walk[1]],
            'stop': [run[8], prepare, prepare, lower, idle, idle],
            'skid': [sprints[1][direction], impact, impact, prepare, idle, idle],
            'turn': [standing[last_heading], standing[last_heading], prepare, prepare, idle, idle],
        }
        for state, frames in transitions.items():
            assign(state, direction, [f'{state}-{index:02d}' for index in range(6)], frames)

        if direction == 's':
            wave_a, wave_b, wave_c, wave_d, win_a, _, win_c, win_d = sheet(sources['front-gesture'])
        else:
            wave_a, wave_c, win_a, win_c = social[direction]
            wave_b = tween(wave_a, wave_c, .4, head=40)
            wave_d, win_d = wave_a, win_a
        assign('wave', direction, ('idle', 'wave-raise', 'wave-mid', 'greet', 'greet', 'wave-mid',
                                  'wave-lower', 'idle'),
               [idle, wave_a, wave_b, wave_c, wave_c, wave_b, wave_d, idle])
        assign('celebrate', direction, ('idle', 'win-ready', 'win-ready', 'win', 'win', 'win',
                                       'win', 'win-lower', 'win-lower', 'win-ready', 'idle', 'idle'),
               [idle, win_a, win_a, win_c, win_c, win_c, win_c, win_d, win_d, win_a, idle, idle])
        names = routes['celebrate'][direction]
        routes.setdefault('win', {})[direction] = [*names[:3], *([names[3]] * 6), names[7], names[9], names[10]]
    return routes, artwork


def lite_exposures(atlas, artwork):
    variants = artwork.copy()
    held = (1, 3, 5, 9, 11, 13)
    for state in ('walk', 'run', 'sprint'):
        for route in atlas['animations'][state]['framesByDirection'].values():
            retained = {frame for index, frame in enumerate(route) if index not in held}
            for index in held:
                frame = route[index]
                if frame not in retained:
                    variants[frame] = artwork[route[index - 1]]
    return variants


def world_pack(standing, walks, layout, runner_clips, runner_frames):
    routes, artwork = world_art(standing, walks, layout)
    artwork.update(runner_frames)
    targets = {}
    for variant, cell in WORLD_CELLS.items():
        atlas = read(HELIA / f'helia-atlas-v15-{variant}.json')
        atlas['meta']['referenceSha256'] = layout['referenceSha256']
        atlas['render']['smoothSampling'] = False
        atlas['meta']['sourceKeyPoseCount'] = sum(len(spec.get('poses', [])) for name, spec in layout['sources'].items()
                                                   if name.startswith(('walk-', 'action-')) or name in ('turnaround', 'front-gesture'))
        for state, clip in atlas['animations'].items():
            if state in routes:
                clip.pop('sharedFrameSource', None)
            source = 'sprint' if state == 'dash' else clip.get('sharedFrameSource', state)
            replacement = routes.get(source, {})
            if replacement:
                directions = {direction: replacement.get(direction, original)
                              for direction, original in clip['framesByDirection'].items()}
                contacts = [0, 8] if source in ('walk', 'run', 'sprint') else [0, 4] if source == 'crawl' else None
                set_clip(clip, directions, contacts=contacts)
        for state, clip in atlas['sideViewAnimations'].items():
            source = runner_clips if state in ('slide', 'dodge', 'crouch') else atlas['animations']
            replacement = source[state]
            clip.pop('sharedFrameSource', None)
            if 'sharedFrameSource' in replacement:
                clip['sharedFrameSource'] = replacement['sharedFrameSource']
            directions = {direction: replacement['framesByDirection'][direction] for direction in ('e', 'w')}
            set_clip(clip, directions)
        max_dimension = 4096 if variant in ('desktop', 'detail') else 2048
        drawings = lite_exposures(atlas, artwork) if variant == 'lite' else artwork
        targets[variant] = save_atlas(atlas, drawings, HELIA / f'helia-atlas-v16-{variant}.json', cell,
                                      BUDGETS[variant], max_dimension)
    clean_raster(standing['s'], 224).save(HELIA / 'helia-preview-v16.png', optimize=True)
    return targets


def manifest(layout, targets):
    manifests = HELIA / 'manifests'
    name = 'character_manifest_v4-v16.json'
    candidate_path = manifests / name
    previous = read(candidate_path) if candidate_path.exists() else {}
    identity = 'helia_identity_contract_v16.json'
    animation = 'helia_animation_manifest_v16.json'
    clip_data = {}
    for pack, atlas_path in (('world', HELIA / 'helia-atlas-v16-mobile.json'), ('runner', HELIA / 'dino-run-v16/atlas.json')):
        clips = read(atlas_path)['animations']
        clip_data[pack] = {
            state: {'directions': list(clip['framesByDirection']), 'frameCount': len(clip['frames']),
                    'fps': clip['fps'], 'durationMs': round(1000 * len(clip['frames']) / clip['fps'], 6),
                    'loop': clip['loop'], 'contactFrames': clip.get('contactFrames', []),
                    **({'sharedFrameSource': clip['sharedFrameSource']} if 'sharedFrameSource' in clip else {})}
            for state, clip in clips.items()
        }
    candidate = read(manifests / 'character_manifest_v4.json')
    candidate.update(pack_version=16, art_revision=ART_REVISION, production_status=previous.get('production_status', 'candidate'), identity_contract=identity,
                     source_of_truth={'reference_manifest': identity})
    candidate['runtime'].update(asset_manifest=name, identity_manifest=identity, animation_manifest=animation,
                                atlas_targets=targets, qa_status='helia_qa_status_v16.json',
                                runner={'atlas': '../dino-run-v16/atlas.json', 'image': '../dino-run-v16/sprites.webp'})
    candidate['activation'] = previous.get('activation', {
        'enabled': False, 'fallback': 'character_manifest_v4.json',
        'pending': ['independent-art-review', 'physical-device-acceptance'],
    })
    write(candidate_path, candidate)
    write(manifests / identity, {
        'character_key': 'helia', 'pack_version': 16, 'reference_sha256': layout['referenceSha256'],
        'turnaround_sha256': layout['sources']['turnaround']['sha256'], 'source': '../source-v16/layout.json',
        'archetype': 'grounded humanoid', 'pivot': layout['pivot'],
        'identity': ['short asymmetric warm brown waves', 'warm skin and brown eyes', 'rolled long-sleeve black Henley',
                     'wide pleated black trousers', 'silver pendant and rectangular belt buckle', 'black platform shoes'],
        'capabilities': ['ground-locomotion', 'side-view-runner', 'social'],
    })
    write(manifests / animation, {
        'character_key': 'helia', 'pack_version': 16, 'art_revision': ART_REVISION, 'source': '../source-v16/layout.json',
        'world': '../helia-atlas-v16-mobile.json', 'runner': '../dino-run-v16/atlas.json',
        'clips': clip_data, 'root_motion': 'physics-authoritative',
        'states': {name: {'frames': clip['frameCount'], 'fps': clip['fps'], 'loop': clip['loop']}
                   for name, clip in clip_data['world'].items()},
        'provenance': {
            'world': {'turnaround': 'submitted reference', 'walk': 'eight new authored directional strips',
                      'run_and_air': 'new directional keyframes with deterministic in-betweens',
                      'sprint': 'previous Helia V16 contact keys with new passing poses',
                      'low_motion_and_gestures': 'new directional Helia key poses, with selected mirrored views',
                      'front_wave_and_victory': 'submitted reference'},
            'runner': {'idle_and_walk': 'submitted reference',
                       'run_and_sprint': 'new forward key poses, mirrored west, with aligned in-betweens',
                       'air_and_slide': 'Helia V16 key poses and phase-aligned transitions',
                       'presentation_transitions': 'new Helia side-view reaction and transition key poses'},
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
