from math import ceil, floor, isqrt, sqrt

import cv2
import numpy as np
from PIL import Image

from build_character_pack_v15 import aligned_tween
from helia_v16_assets import HELIA, SOURCE, animation_frame_names, digest, frame_rect, load_sheet, read, write
from validate_character_pack_v15 import BUDGETS, VARIANTS


def recolor(image):
    pixels = np.array(image, dtype=np.float32)
    red, green, blue, alpha = pixels.transpose(2, 0, 1)
    warm = np.clip((red - blue) / 40, 0, 1)
    light = np.clip((red - 15) / 90, 0, 1)
    red += warm * light * 6
    green += warm * light * 3
    blue += (1 - warm) * light * 7
    pixels[alpha == 0] = 0
    return Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8))


def stand_breath(frame, scale=1.02):
    ground = round(frame.height * .94)
    return frame.transform(frame.size, Image.Transform.AFFINE,
                           (1, 0, 0, 0, scale, (1 - scale) * ground), Image.Resampling.BICUBIC)


def save_atlas(atlas, image, image_path, json_path):
    if image_path.suffix == '.webp':
        image.save(image_path, lossless=True, exact=True, method=4)
    else:
        image.quantize(colors=256, method=Image.Quantize.FASTOCTREE).save(image_path, optimize=True)
    atlas['meta'].update(version=16, image=image_path.name, imageRevision=digest(image_path))
    write(json_path, atlas)


def pack_frames(images, aliases, preferred_cell, budget):
    def shape(columns):
        rows = ceil(len(images) / columns)
        cell = min(preferred_cell, 4096 // max(columns, rows),
                   isqrt(budget * 1024 ** 2 // (4 * columns * rows)))
        return cell, columns, rows

    center = ceil(sqrt(len(images)))
    cell, columns, rows = max((shape(columns) for columns in range(max(1, center // 2), 2 * center + 1)),
                              key=lambda option: (option[0], -option[1] * option[2], -abs(option[1] - option[2])))
    texture = Image.new('RGBA', (columns * cell, rows * cell))
    frames = {}
    for index, (name, sprite) in enumerate(images.items()):
        x, y = index % columns * cell, index // columns * cell
        texture.paste(sprite.resize((cell, cell), Image.Resampling.LANCZOS), (x, y))
        frames[name] = {'x': x, 'y': y, 'w': cell, 'h': cell}
    frames.update({name: frames[source] for name, source in aliases.items()})
    stats = {'size': {'w': texture.width, 'h': texture.height}, 'frameSize': {'w': cell, 'h': cell},
             'grid': {'columns': columns, 'rows': rows}, 'decodedBytes': texture.width * texture.height * 4,
             'generatedFrameCount': len(frames), 'packedPhysicalFrameCount': len(images)}
    return texture, frames, stats


def cycle(keyframes, count, *, head_height):
    if count % len(keyframes):
        raise ValueError('A loop needs an integer number of samples per key pose')
    steps = count // len(keyframes)
    return [frame if n == 0 else aligned_tween(frame, keyframes[(i + 1) % len(keyframes)], n / steps,
                                             head_height=head_height)
            for i, frame in enumerate(keyframes) for n in range(steps)]


def transition(keyframes, count, *, head_height):
    frames = []
    for index in range(count - 1):
        position = index * (len(keyframes) - 1) / (count - 1)
        source = floor(position)
        progress = position - source
        first, second = keyframes[source:source + 2]
        frames.append(aligned_tween(first, second, progress, head_height=head_height) if progress else first)
    return [*frames, keyframes[-1]]


def retime_clip(clip, directions):
    previous_length = len(clip['frames'])
    frames = directions['e']
    clip.update(frames=frames, framesByDirection=directions, fps=clip['fps'] * len(frames) / previous_length)


def load_atlas_frames(directory, atlas):
    with Image.open(directory / atlas['meta']['image']) as image:
        tuned = recolor(image.convert('RGBA'))
    return {name: tuned.crop(frame_rect(rect)) for name, rect in atlas['frames'].items()}


def build_world(standing, sources):
    master = read(HELIA / 'helia-atlas-v15-desktop.json')
    frames = load_atlas_frames(HELIA, master)
    directions = tuple(standing)
    first, second = (dict(zip(directions, load_sheet(sources[key]), strict=True))
                     for key in ('world-sprint-contact-a', 'world-sprint-contact-b'))
    routes = {}
    sprint_art = {}
    for direction, idle in standing.items():
        prefix = f'world_{direction}_'
        frames[prefix + 'idle'] = idle
        frames[prefix + 'breath'] = stand_breath(idle)
        float_a, float_b = (frames[prefix + pose].resize(idle.size, Image.Resampling.LANCZOS)
                            for pose in ('run-float-a', 'run-float-b'))
        gait = cycle([first[direction], float_a, second[direction], float_b], 16, head_height=42)
        routes[direction] = [f'{prefix}sprint_{index:03d}' for index in range(len(gait))]
        sprint_art.update(zip(routes[direction], gait, strict=True))
    social = dict(zip(sources['social-emotes']['poses'], load_sheet(sources['social-emotes']), strict=True))
    more = sources['social-emotes-extra']
    social.update(zip(more['poses'], load_sheet(more), strict=True))
    wave = social['wave']
    victory = social['victory']
    frames.update(world_s_greet=wave, world_s_victory=victory)
    for name, pose, progress in (('wave-raise', wave, .55), ('victory-raise', victory, .5)):
        frames[f'world_s_{name}'] = aligned_tween(standing['s'], pose, progress, head_height=42)
    frames['world_s_wave-peak'] = wave.rotate(-2, Image.Resampling.BICUBIC, center=(80, round(160 * .94)))
    targets = {}
    for variant, cell in {**VARIANTS, 'desktop': 124}.items():
        atlas = read(HELIA / f'helia-atlas-v15-{variant}.json')
        physical = {}
        images, aliases = {}, {}
        for name, bounds in atlas['frames'].items():
            rect = frame_rect(bounds)
            if rect in physical:
                aliases[name] = physical[rect]
            else:
                images[name] = frames[name]
                physical[rect] = name
        for state, omitted in (('idle', (1, 3)), ('walk', (1, 5)), ('run', range(1, 12, 2))):
            clip = atlas['sideViewAnimations'][state]
            for names in clip['framesByDirection'].values():
                for index in omitted:
                    alias, source = names[index], names[index - 1]
                    images.pop(alias)
                    aliases[alias] = source
        images.update(sprint_art)
        clip = atlas['animations']['sprint']
        retime_clip(clip, {direction: routes[direction] for direction in clip['framesByDirection']})
        clip['contactFrames'] = [0, 8]
        packed, atlas['frames'], stats = pack_frames(images, aliases, cell, BUDGETS[variant])
        atlas['meta'].update(stats, redesignSourceSha256=sources['turnaround']['sha256'])
        prefix = f'helia-{{}}-v16-{variant}'
        atlas_path = HELIA / (prefix.format('atlas') + '.json')
        sprite = HELIA / (prefix.format('spritesheet') + '.png')
        save_atlas(atlas, packed, sprite, atlas_path)
        targets[variant] = {'atlas': '../' + atlas_path.name, 'image': '../' + sprite.name}
    standing['s'].resize((224, 224), Image.Resampling.NEAREST).save(HELIA / 'helia-preview-v16.png', optimize=True)
    return targets


def runner_motion(idle, sources, side, slide_keys):
    gait = load_sheet(sources[f'runner-gait-{side}'])
    sprint = load_sheet(sources[f'sprint-{side}'])
    air = load_sheet(sources[f'runner-air-{side}'])
    low = load_sheet(sources[f'runner-low-{side}'])
    return {
        'idle': [idle, *(stand_breath(idle, scale) for scale in (1.006, 1.016, 1.01, 1.003))],
        'run': cycle(gait, 32, head_height=29),
        'sprint': cycle(sprint, 32, head_height=29),
        'takeoff': transition(air[:3], 6, head_height=29),
        'jump': transition(air[2:5], 6, head_height=29),
        'fall': transition(air[4:6], 6, head_height=29),
        'land': transition([air[6], air[7], idle], 8, head_height=29),
        'slide': cycle([low[index] for index in slide_keys], 8, head_height=29),
    }


def build_runner(standing, sources, slide_keys):
    previous = HELIA / 'dino-run-v15'
    atlas = read(previous / 'atlas.json')
    clips = atlas['animations']
    cell = atlas['meta']['frameSize']['w']
    frames = load_atlas_frames(previous, atlas)
    routes = {}
    for direction, side in (('e', 'east'), ('w', 'west')):
        idle = standing[direction].resize((cell, cell), Image.Resampling.LANCZOS)
        authored = runner_motion(idle, sources, side, slide_keys[direction])
        for state, sequence in authored.items():
            names = [f'side_{state}_{direction}_{i:03d}' for i in range(len(sequence))]
            frames.update(zip(names, sequence, strict=True))
            routes.setdefault(state, {})[direction] = names
    clips['sprint'].pop('sharedFrameSource', None)
    for state, clip in clips.items():
        route = routes.get(clip.get('sharedFrameSource', state))
        if route:
            retime_clip(clip, route)
    used = {name for clip in clips.values() for name in animation_frame_names(clip)}
    frames = {name: frame for name, frame in frames.items() if name in used}
    packed, atlas['frames'], stats = pack_frames(frames, {}, 84, 6)
    atlas['meta'].update(stats)
    directory = HELIA / 'dino-run-v16'
    directory.mkdir(exist_ok=True)
    save_atlas(atlas, packed, directory / 'sprites.webp', directory / 'atlas.json')


def build_manifest(layout, targets):
    manifests = HELIA / 'manifests'
    path = manifests / 'character_manifest_v4.json'
    legacy_path = manifests / 'character_manifest_v4-v15.json'
    if not legacy_path.exists():
        legacy_path.write_bytes(path.read_bytes())
    manifest = read(legacy_path)
    manifest['pack_version'] = 16
    manifest['production_status'] = 'candidate'
    manifest['identity_contract'] = 'helia_identity_contract_v16.json'
    manifest['source_of_truth']['reference_manifest'] = 'helia_identity_contract_v16.json'
    manifest['runtime']['qa_status'] = 'helia_qa_status_v16.json'
    manifest['runtime'].update(identity_manifest='helia_identity_contract_v16.json',
                               atlas_targets=targets, animation_manifest='helia_animation_manifest_v16.json')
    write(path, manifest)
    write(manifests / 'helia_identity_contract_v16.json', {
        'character_key': 'helia', 'pack_version': 16, 'status': 'candidate',
        'reference_sha256': layout['referenceSha256'], 'source': '../source-v16/layout.json',
        'identity': ['short asymmetrical wavy dark brown hair', 'warm complexion and brown eyes',
                     'black long-sleeve henley', 'wide black trousers', 'silver belt buckle',
                     'silver pendant', 'black rounded shoes'],
        'pivot': layout['pivot'], 'capabilities': ['ground-locomotion', 'side-view-runner'],
        'accessories': [], 'collision': 'shared V15 gameplay profiles',
    })
    world = read(HELIA / 'helia-atlas-v16-mobile.json')
    runner = read(HELIA / 'dino-run-v16/atlas.json')
    write(manifests / 'helia_animation_manifest_v16.json', {
        'character_key': 'helia', 'pack_version': 16, 'source': '../source-v16/layout.json',
        'directions': layout['directions'], 'source_compatibility': 15,
        'world_atlas': '../helia-atlas-v16-mobile.json', 'runner_atlas': '../dino-run-v16/atlas.json',
        'world_states': list(world['animations']), 'runner_states': list(runner['animations']),
        'social_reference_sheets': ['../source-v16/social-emotes.png', '../source-v16/social-emotes-extra.png'],
        'artwork': {'new_world_directions': layout['directions'], 'new_world_states': ['idle', 'sprint', 'wave (s)', 'victory (s)'],
                    'new_runner_states': ['idle', 'run', 'sprint', 'takeoff', 'jump', 'fall', 'land', 'slide'],
                    'motion_source': 'Helia V15 frames with revised palette'},
    })


def main():
    cv2.setNumThreads(1)
    layout = read(SOURCE / 'layout.json')
    sources = layout['sources']
    standing = dict(zip(layout['directions'], load_sheet(sources['turnaround']), strict=True))
    build_runner(standing, sources, layout['runnerSlideKeyIndices'])
    targets = build_world(standing, sources)
    build_manifest(layout, targets)


if __name__ == '__main__':
    main()
