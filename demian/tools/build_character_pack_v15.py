import argparse
import hashlib
import json
import math
from pathlib import Path
import os

import cv2
import numpy as np
from PIL import Image

from validate_character_pack_v15 import VARIANTS

ROOT = Path(__file__).resolve().parents[1]
CHARACTERS = ROOT / 'public/assets/characters'
CHARACTER_PACKS = ('helia',)
WALK = ('walk-a', 'walk-pass-a', 'walk-b', 'walk-pass-b')
RUN = ('run-a', 'run-float-a', 'run-b', 'run-float-b')
CRAWL = ('crawl-a', 'crawl-a-mid', 'crawl-b', 'crawl-b-mid')
SIDE_COUNTS = {
    'idle': 5, 'walk': 8, 'run': 12, 'sprint': 12,
    'takeoff': 3, 'jump': 4, 'fall': 3, 'land': 4, 'slide': 8, 'crouch': 1,
    'wave': 5, 'celebrate': 8, 'win': 8,
}
ALIASES = {
    'breathe': 'idle', 'blink': 'idle', 'ready': 'idle', 'tiptoe': 'walk',
    'hop': 'jump', 'hover': 'jump', 'dodge': 'slide', 'salute': 'wave',
}


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(f'.{path.name}.work.{os.getpid()}')
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    temporary.replace(path)


def grey(pixels):
    alpha = pixels[:, :, 3:4] / 255
    rgb = (pixels[:, :, :3] * alpha + 230 * (1 - alpha)).astype(np.uint8)
    return cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)


def world_name(pose, direction):
    return f'world_{direction}_{pose}'


def runner_head_anchor(frame, height):
    top = alpha_box(frame)[1]
    crown = frame.crop((0, top, frame.width, top + height // 2))
    left, _, right, _ = alpha_box(crown)
    return np.array(((left + right) / 2, top), dtype=np.float32)


def tween(first, second, progress=.5, *, sampling=cv2.INTER_LINEAR, head_height=None):
    if progress > .5:
        first, second, progress = second, first, 1 - progress
    if head_height:
        head = runner_head_anchor(first, head_height)
        displacement = runner_head_anchor(second, head_height) - head
    first, second = np.array(first), np.array(second)
    flow = cv2.calcOpticalFlowFarneback(grey(first), grey(second), None, .5, 4, 23, 5, 7, 1.5, 0)
    x, y = np.meshgrid(np.arange(first.shape[1], dtype=np.float32), np.arange(first.shape[0], dtype=np.float32))
    flow = np.clip(flow, -11, 11)
    if head_height:
        neck = head[1] + head_height
        weight = np.clip((neck + 5 - y) / 5, 0, 1)[:, :, None]
        flow = flow * (1 - weight) + displacement * weight
    flow *= progress
    frame = cv2.remap(first, x - flow[:, :, 0], y - flow[:, :, 1], sampling,
                      borderMode=cv2.BORDER_CONSTANT)
    frame[frame[:, :, 3] < 20] = 0
    return Image.fromarray(frame)


def aligned_tween(first, second, progress, *, sampling=cv2.INTER_LINEAR, head_height=None):
    frame = tween(first, second, progress, sampling=sampling, head_height=head_height)
    ground = round(alpha_box(first)[3] * (1 - progress) + alpha_box(second)[3] * progress)
    return offset(frame, 0, ground - alpha_box(frame)[3])


def alpha_box(frame):
    return frame.getchannel('A').point(lambda alpha: 255 if alpha > 32 else 0).getbbox()


def offset(frame, x, y):
    translated = Image.new('RGBA', frame.size)
    translated.paste(frame, (x, y))
    return translated


def load_crawl_art(source, layout, frames):
    spec = layout['crawl']
    path = source / spec['source']
    if hashlib.sha256(path.read_bytes()).hexdigest() != spec['sha256']:
        raise ValueError(f'{path}: crawl artwork revision differs from layout')
    cell = layout['cell']
    with Image.open(path) as image:
        if image.size != (cell * 8, cell * 2):
            raise ValueError(f'{path}: expected two contact rows in the eight world directions')
        for x, direction in enumerate(layout['directions']):
            phases = [image.crop((x * cell, y * cell, (x + 1) * cell, (y + 1) * cell)).convert('RGBA')
                      for y in range(2)]
            for i, phase in enumerate(phases):
                frames[world_name(CRAWL[i * 2], direction)] = phase
                frames[world_name(CRAWL[i * 2 + 1], direction)] = aligned_tween(phase, phases[1 - i], .5)


def sprite_cells(source, spec, cell, columns, rows):
    path = source / spec['source']
    if hashlib.sha256(path.read_bytes()).hexdigest() != spec['sha256']:
        raise ValueError(f'{path}: artwork revision differs from layout')
    with Image.open(path) as image:
        if image.size != (columns * cell, rows * cell):
            raise ValueError(f'{path}: expected {columns} by {rows} cells of {cell}px')
        return [image.crop((x, y, x + cell, y + cell)).convert('RGBA')
                for y in range(0, image.height, cell) for x in range(0, image.width, cell)]


def authored_runner_sequences(source, layout, *, sampling=cv2.INTER_NEAREST):
    spec = layout['runner_actions']
    cell = spec['cell']
    art = dict(zip(spec['poses'], sprite_cells(source, spec, cell, 4, 4), strict=True))
    gait = sprite_cells(source, layout['runner_gait'], cell, 4, 2)
    head_height = spec['head_height']

    def loop(poses, steps):
        frames = []
        for i, pose in enumerate(poses):
            following = poses[(i + 1) % len(poses)]
            frames.append(pose)
            frames.extend(aligned_tween(pose, following, step / steps, sampling=sampling, head_height=head_height)
                          for step in range(1, steps))
        return frames

    def between(first, second, weight):
        return aligned_tween(art[first], art[second], weight, head_height=head_height)

    idle = art['neutral']
    return {
        'idle': [idle, *(between('neutral', 'anticipation', weight) for weight in (.10, .18, .13, .06))],
        'walk': loop([art[name] for name in ('walk-contact-a', 'walk-pass-a', 'walk-contact-b', 'walk-pass-b')], 2),
        'run': loop(gait, 4),
        'takeoff': [art['anticipation'], art['lift'], art['tuck']],
        'jump': [art['tuck'], art['apex'], between('apex', 'release', .45), art['release']],
        'fall': [art['release'], art['descend'], between('descend', 'contact', .68)],
        'land': [art['contact'], between('contact', 'neutral', .38), between('contact', 'neutral', .78), idle],
        'slide': loop([art[name] for name in ('slide-brace', 'slide-glide', 'slide-reach', 'slide-settle')], 2),
        'crouch': [art['slide-brace']],
    }


def load_world_art(source, layout):
    path = source / layout['source']
    if hashlib.sha256(path.read_bytes()).hexdigest() != layout['source_sha256']:
        raise ValueError(f'{path}: source revision differs from layout')
    directions, poses, cell = layout['directions'], layout['poses'], layout['cell']
    keyframes, sparse = {}, {}
    with Image.open(path) as image:
        if image.size != (len(directions) * cell, len(poses) * cell):
            raise ValueError(f'{path}: source dimensions differ from layout')
        for row, pose in enumerate(poses):
            for col, direction in enumerate(directions):
                rect = (col * cell, row * cell, (col + 1) * cell, (row + 1) * cell)
                keyframes[world_name(pose, direction)] = image.crop(rect).convert('RGBA')

    turn_and_win = layout.get('turn_and_win')
    if turn_and_win:
        rear, victory = sprite_cells(source, turn_and_win, cell, 2, 1)
        keyframes[world_name('idle', 'ne')] = rear
        keyframes[world_name('idle', 'nw')] = rear.transpose(Image.Transpose.FLIP_LEFT_RIGHT)

    load_crawl_art(source, layout, keyframes)
    motion = layout.get('world_motion')
    if motion:
        names = [world_name(pose, direction) for pose in motion['poses'] for direction in directions]
        keyframes.update(zip(names, sprite_cells(source, motion, cell, len(directions), len(motion['poses'])), strict=True))
    slide = layout.get('world_slide')
    if slide:
        path = source / slide['source']
        if hashlib.sha256(path.read_bytes()).hexdigest() != slide['sha256']:
            raise ValueError(f'{path}: slide artwork revision differs from layout')
        with Image.open(path) as image:
            if image.size != (len(directions) * cell, cell):
                raise ValueError(f'{path}: expected one slide pose per world direction')
            for i, direction in enumerate(directions):
                keyframes[world_name('slide-glide', direction)] = image.crop(
                    (i * cell, 0, (i + 1) * cell, cell)).convert('RGBA')
    for direction in directions:
        def pose(name):
            return keyframes[world_name(name, direction)]

        def add(name, frame):
            keyframes[world_name(name, direction)] = frame

        transition = aligned_tween if motion else tween
        add('apex-release', transition(pose('tuck'), pose('descend'), .56))
        idle = pose('idle')
        add('breath', idle.transform(
            idle.size, Image.Transform.AFFINE, (1, 0, 0, 0, 1.012, -1.012 * cell * .012 * .94),
            Image.Resampling.BICUBIC,
        ))
        add('start-lean', aligned_tween(idle, pose('walk-a'), .43))
        add('recover', aligned_tween(pose('impact'), pose('walk-pass-a'), .70))
        add('wave-raise', aligned_tween(idle, pose('greet'), .55))
        add('wave-peak', pose('greet').rotate(-2.2, Image.Resampling.BICUBIC, center=(cell / 2, cell * .94)))
        if not slide and not motion:
            add('slide-glide', pose('impact').rotate(4 if 'w' in direction else -4, Image.Resampling.BICUBIC,
                                                     center=(cell / 2, cell * .94)))
        for group in (WALK, RUN):
            for i, name in enumerate(group):
                first, second = pose(name), pose(group[(i + 1) % len(group)])
                add(name + '-mid', aligned_tween(first, second, 1 / 3))
                add(name + '-exit', aligned_tween(first, second, 2 / 3))
                sparse[world_name(name + '-exit', direction)] = world_name(name + '-mid', direction)
    if turn_and_win:
        keyframes[world_name('victory', 's')] = victory
        keyframes[world_name('victory-raise', 's')] = aligned_tween(
            keyframes[world_name('idle', 's')], victory, .5)
    return keyframes, sparse


def world_animations(directions, *, revised_slide=False):
    def clip(poses, fps, loop=False, **metadata):
        by_direction = {
            direction: [world_name(pose, direction) for pose in poses]
            for direction in directions
        }
        return {'frames': by_direction['e'], 'framesByDirection': by_direction,
                'fps': fps, 'loop': loop, **metadata}

    walk = [p for pose in WALK for p in (pose, pose + '-mid', pose + '-exit')]
    run = [p for pose in RUN for p in (pose, pose + '-mid', pose + '-exit')]
    stop = clip(('run-b', 'impact', 'recover', 'walk-pass-b', 'idle'), 20)
    wave = clip(('idle', 'wave-raise', 'greet', 'wave-peak', 'greet', 'wave-raise', 'idle'), 8)
    animations = {
        'idle': clip(('idle', 'idle', 'breath', 'breath'), 4, True),
        'walk': clip(walk, 13.5, True, cycleCount=1, contactFrames=[0, 6]),
        'run': clip(run, 19.5, True, cycleCount=1, contactFrames=[0, 6]),
        'sprint': clip(run, 22.5, True, cycleCount=1, contactFrames=[0, 6]),
        'start': clip(('idle', 'start-lean', 'walk-a', 'walk-pass-a'), 20),
        'stop': stop,
        'turn': clip(('breath', 'idle'), 12),
        'takeoff': clip(('impact', 'launch'), 12),
        'jump': clip(('launch', 'tuck', 'apex-release'), 12),
        'fall': clip(('apex-release', 'descend', 'impact' if revised_slide else 'descend'), 12),
        'land': clip(('impact', 'recover', 'breath', 'idle'), 25),
        'crouch': clip(('impact',), 1),
        'crawl': clip(CRAWL, 8, True, cycleCount=1, contactFrames=[0, 2]),
        'crawl-idle': clip((CRAWL[0],), 1),
        'slide': clip(('impact', 'slide-glide', 'slide-extend' if revised_slide else 'slide-glide', 'recover'), 9),
        'wave': wave,
        'celebrate': clip(('start-lean', 'greet', 'wave-peak', 'greet', 'wave-peak', 'wave-raise', 'idle'), 8),
        'win': clip(('wave-raise', 'wave-peak', 'greet', 'wave-peak', 'idle'), 6),
        'skid': {**stop, 'sharedFrameSource': 'stop'},
        'dash': clip(run, 28.5, True, cycleCount=1, contactFrames=[0, 6]),
    }
    animations.update({alias: {**animations[target], 'sharedFrameSource': target}
                       for alias, target in ALIASES.items()})
    return animations


def pack_runner_sequences(sequences, timing):
    def timed_clip(reference, directions):
        clip = dict(reference)
        expected_count = clip.pop('frameCount', None) or len(clip['frames'])
        fps = clip['fps'] * len(directions['e']) / expected_count
        return {**clip, 'frames': directions['e'], 'framesByDirection': directions, 'fps': fps}

    art, clips = {}, {}
    for state, sequence in sequences.items():
        directions = {}
        for direction in ('e', 'w'):
            names = [f'side_{state}_{direction}_{index:03d}' for index in range(len(sequence))]
            frames = sequence if direction == 'e' else [
                frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for frame in sequence
            ]
            art.update(zip(names, frames, strict=True))
            directions[direction] = names
        clips[state] = timed_clip(timing[state], directions)
    for state, reference in timing.items():
        shared = reference.get('sharedFrameSource', 'run' if state == 'sprint' else None)
        if shared in clips:
            clips[state] = timed_clip(reference, clips[shared]['framesByDirection'])
    return art, clips


def helia_runner_timing(layout):
    timing = layout['runner_clips']
    aliases = {**ALIASES, 'skid': 'run', 'dash': 'run', 'turn': 'idle'}
    return {**timing, **{alias: {**timing[state], 'sharedFrameSource': state}
                         for alias, state in aliases.items() if state in timing}}


def build_helia_side_art(source, layout, animations):
    sequences = authored_runner_sequences(source, layout, sampling=cv2.INTER_LINEAR)
    gait, count = sequences['run'], SIDE_COUNTS['run']
    sequences['run'] = [gait[i * len(gait) // count] for i in range(count)]
    art, clips = pack_runner_sequences(sequences, helia_runner_timing(layout))
    for state in ('wave', 'salute', 'celebrate', 'win'):
        clip = animations[state]
        directions = {direction: clip['framesByDirection'][direction] for direction in ('e', 'w')}
        clips[state] = {**clip, 'frames': directions['e'], 'framesByDirection': directions}
    return art, clips


def helia_atlas_settings(directory, layout, art):
    standard = read_json(ROOT / 'resources/game/character-visual-standard-v2.json')['atlas']
    profile = read_json(directory / 'manifests/helia_motion_profile.json')
    silhouettes = (alpha_box(art[world_name('idle', direction)]) for direction in layout['directions'])
    width_ratio = max((right - left) / layout['cell'] for left, _, right, _ in silhouettes)
    world_size = standard['worldSize']
    return {
        'meta': {'name': layout['display_name'], 'license': 'MIT'},
        'display': {'worldWidth': world_size, 'worldHeight': world_size},
        'render': {
            'referenceBodyHeightRatio': layout['standing_height_ratio'],
            'referenceBodyWidthRatio': round(width_ratio, 5),
            'preserveAspectRatio': True, 'frameBlend': False, 'lockBodyScale': profile['uniform_body_scale'],
            'singleSilhouette': True, 'physicsOwnsJumpHeight': profile['physics_owns_jump_height'],
            'dedicatedSlide': profile['dedicated_slide'], 'smoothSampling': True,
        },
        'motion': {
            'directionDepthScale': 0, 'northSouthScale': 1, 'diagonalScale': 1,
            'timingVersion': 'natural-locomotion-v2', 'jumpProgressDriver': 'vertical-velocity',
            'locomotionProfile': profile['locomotion_profile'],
        },
        'movement': {'style': profile['style'], 'wingPoweredStates': profile['wing_powered_states']},
        'fallbacks': {'tiptoe': 'walk', 'hop': 'jump', 'hover': 'jump', 'dash': 'run', 'dodge': 'slide'},
    }


def build_variant(directory, slug, variant, cell, layout, art, sparse, animations, side, template):
    side_names = dict.fromkeys(name for clip in side.values()
                              for frames in [clip['frames'], *clip.get('framesByDirection', {}).values()]
                              for name in frames if name not in art)
    images = {name: frame.resize((cell, cell), Image.Resampling.LANCZOS)
              for name, frame in art.items() if variant not in ('lite', 'runtime') or name not in sparse}
    aliases = sparse if variant in ('lite', 'runtime') else {}
    if side_names:
        raise ValueError(f'{slug}: missing own side-view artwork for {list(side_names)}')

    columns = math.ceil(math.sqrt(len(images)))
    rows = math.ceil(len(images) / columns)
    packed = Image.new('RGBA', (columns * cell, rows * cell))
    frames = {}
    for i, (name, frame) in enumerate(images.items()):
        x, y = i % columns * cell, i // columns * cell
        packed.paste(frame, (x, y))
        frames[name] = {'x': x, 'y': y, 'w': cell, 'h': cell}
    frames.update({name: frames[target] for name, target in aliases.items()})
    path = directory / f'{slug}-spritesheet-v15-{variant}.png'
    packed.save(path, optimize=True)
    meta = {
        'slug': slug, 'name': layout.get('display_name', template['meta']['name']), 'version': 15,
        'variant': variant, 'image': path.name, 'imageRevision': hashlib.sha256(path.read_bytes()).hexdigest(),
        'size': {'w': packed.width, 'h': packed.height}, 'frameSize': {'w': cell, 'h': cell},
        'grid': {'columns': columns, 'rows': rows}, 'decodedBytes': packed.width * packed.height * 4,
        'directions': layout['directions'], 'sourceKeyPoseCount': len(layout['directions']) * len(layout['poses']),
        'generatedFrameCount': len(frames), 'packedPhysicalFrameCount': len(images),
        'animationCount': len(animations), 'artIntegrity': 'valid', 'license': template['meta']['license'],
    }
    render = dict(template['render'])
    render.pop('bodyScaleCalibration', None)
    if 'standing_height_ratio' in layout:
        render['referenceBodyHeightRatio'] = layout['standing_height_ratio']
    motion = template['motion']
    motion['locomotionProfile']['strideLengths']['crawl'] = 1.35
    result = {
        'meta': meta, 'frames': frames, 'animations': animations, 'sideViewAnimations': side,
        'pivot': layout['pivot'], 'display': template['display'], 'render': render,
        'motion': motion, 'movement': template['movement'],
        **({'speech': template['speech']} if 'speech' in template else {}),
        'fallbacks': template['fallbacks'],
    }
    target = directory / f'{slug}-atlas-v15-{variant}.json'
    target.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{slug}/{variant}: {len(images)} physical cells, {meta["decodedBytes"] / 1048576:.2f} MiB decoded')
    return {'atlas': f'../{target.name}', 'image': f'../{path.name}'}


def build(slug):
    directory = CHARACTERS / slug
    source = directory / 'source-v15'
    layout = read_json(source / 'layout.json')
    if layout['character'] != slug or layout['version'] != 15:
        raise ValueError(f'{source}: incorrect character or pack version')
    art, sparse = load_world_art(source, layout)
    animations = world_animations(layout['directions'], revised_slide='world_motion' in layout)
    if 'turn_and_win' in layout:
        raise_arm = world_name('victory-raise', 's')
        victory = world_name('victory', 's')
        idle = world_name('idle', 's')
        animations['celebrate']['framesByDirection']['s'] = [
            idle, raise_arm, victory, victory, victory, raise_arm, idle]
        animations['win']['framesByDirection']['s'] = [
            raise_arm, victory, victory, raise_arm, idle]
    runner_art, side = build_helia_side_art(source, layout, animations)
    art.update(runner_art)
    template = helia_atlas_settings(directory, layout, art)
    targets = {variant: build_variant(directory, slug, variant, cell, layout, art, sparse, animations, side, template)
               for variant, cell in VARIANTS.items()}
    art['world_s_idle'].resize((224, 224), Image.Resampling.LANCZOS).save(
        directory / f'{slug}-preview-v15.png', optimize=True,
    )
    manifests = directory / 'manifests'
    manifest_path = manifests / 'character_manifest_v4.json'
    animation_filename = f'{slug}_animation_manifest_v15.json'
    manifest = read_json(manifest_path)
    manifest.update(pack_version=15, animations=list(animations))
    manifest['runtime'].update(atlas_targets=targets, animation_manifest=animation_filename)
    write_json(manifest_path, manifest)
    write_json(manifests / animation_filename, {
        'character_key': slug, 'pack_version': 15, 'source': '../source-v15/layout.json',
        'directions': layout['directions'],
        'world_motion_source': layout['world_motion']['source'], 'runner_clips': layout['runner_clips'],
        **({'turn_and_win_source': layout['turn_and_win']['source']} if 'turn_and_win' in layout else {}),
        'side_view_action_source': layout['runner_actions']['source'],
        'side_view_run_source': layout['runner_gait']['source'],
        'crawl_source': layout['crawl']['source'],
        **({'world_slide_source': layout['world_slide']['source']} if 'world_slide' in layout else {}),
        'states': {name: {key: clip[key] for key in ('fps', 'loop') } |
                   {'frames': len(clip['frames'])} for name, clip in animations.items()},
    })


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--characters', nargs='+', choices=CHARACTER_PACKS, default=CHARACTER_PACKS)
    cv2.setNumThreads(1)
    for slug in parser.parse_args().characters:
        build(slug)


if __name__ == '__main__':
    main()
