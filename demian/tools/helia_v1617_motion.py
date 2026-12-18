from dataclasses import replace
from functools import lru_cache
from math import radians, sin

import numpy as np
from PIL import Image, ImageOps

from build_helia_v16 import clean_raster
from build_helia_v16_rebuild import MIRRORS
from helia_motion_art import box
from helia_v169_motion import GAITS, SIDES
from helia_v1610_motion import SIZE, VIEWS, boot, costume, disk, line, place, sole_depth, translate
from helia_v1614_motion import arena_clips
from helia_v1615_art import CLOTH, INK, blend, fabric, finish
from helia_v1615_motion import arm, sequence
from helia_v1616_art import AIR, choreography, draw_arm, lower_chain


def runner_lift(atlas, images):
    ground = round(atlas['pivot']['y'] * atlas['meta']['frameSize']['w'])
    return {name: tuple(ground - box(images[k])[3] for k in atlas['animations'][name]['framesByDirection']['e'])
            for name in GAITS}


def travel(poses, lift):
    for name in GAITS:
        for tick, pose in enumerate(poses[name]):
            target = lift[name][tick] * 160 / 96
            minimum = min(leg.clearance for leg in pose.legs)
            drive = {'walk': 0, 'run': 17, 'sprint': 21}[name]
            steps = tuple(replace(leg, clearance=leg.clearance - minimum + target,
                                  flexion=leg.flexion + drive * (.5 + .5 * sin(radians(leg.shoulder + 35))))
                          for leg in pose.legs)
            poses[name][tick] = replace(pose, height=pose.height + .45 * target, legs=steps)
    for suffix in ('', '-b'):
        i = 16 if suffix else 0
        walk, run, sprint = (poses[name][i] for name in GAITS)
        for gait in ('walk', 'run'):
            name = 'stop' if gait == 'walk' else 'run-stop'
            poses[name + suffix] = list(sequence(poses[gait][i], poses['idle'][0], 6))
            if not suffix:
                poses['start' if gait == 'walk' else 'run-start'] = poses[name][::-1]
        accelerate = poses['walk-to-run' + suffix] = list(sequence(walk, run, 6))
        burst = poses['run-to-sprint' + suffix] = list(sequence(run, sprint, 6))
        poses['walk-to-sprint' + suffix] = [accelerate[0], accelerate[2], accelerate[4], burst[1], burst[3], burst[5]]
        poses['sprint-stop' + suffix] = [burst[-1], burst[3], *poses['run-stop' + suffix]]
    poses['sprint-start'] = [*poses['run-start'][:4], poses['run-to-sprint'][2], poses['sprint'][0]]
    poses['tiptoe'] = poses['walk'][::2]
    poses['dash'] = poses['sprint'][::2]


@lru_cache(maxsize=3200)
def draw(direction, pose):
    side = -1 if direction in MIRRORS else 1
    view = MIRRORS.get(direction, direction)
    forward, depth, waist, neck, _ = VIEWS[view]
    head, shirt = costume()[view]
    angle = pose.lean * forward
    hip = (80 + depth * side * pose.sway - .19 * angle, 149.5 - sole_depth(1, 0) - pose.height)
    belt = hip[0], hip[1] - 2
    pivot = translate(neck, waist, belt, radians(angle))
    canvas = np.zeros((SIZE, SIZE, 4), np.uint8)
    legs, arms = [], []
    for index, step in enumerate(pose.legs):
        sign = side if index == 0 else -side
        knee, ankle = lower_chain(pose.height, step)
        root = hip[0] + sign * depth * 5.5, hip[1]
        heel = (hip[0] + sign * depth * 7.5 + forward * ankle[0],
                149.5 - step.clearance - sole_depth(forward, step.roll))
        joint = (hip[0] + sign * depth * 6.5 + forward * knee[0],
                 hip[1] + knee[1] + (heel[1] - hip[1] - ankle[1]) * .5 + depth * knee[0] * .085)
        if pose.height < 26 and step.reach < 0:
            tuck = min(1, (26 - pose.height) / 14) * min(1, -step.reach / 12)
            joint = blend(joint, (hip[0] - 4, hip[1] + 5), tuck * tuck * (3 - 2 * tuck))
        legs.append((-sign * forward * 32 + depth * ankle[0], sign, root, joint, heel, step))
        elbow, wrist = arm(step)
        lift = max(0, min(1, (step.shoulder - 43) / 34))
        advance = 3.4 * sin(radians(step.shoulder))
        shoulder = pivot[0] + depth * sign * 9.5 + forward * (advance - 2), pivot[1] + 6.5
        out = max(0, sin(radians(step.shoulder + step.flexion)))
        joint = (shoulder[0] + forward * elbow[0] + depth * sign * (4.5 + 6 * lift),
                 shoulder[1] + elbow[1] - abs(depth) * elbow[0] * .1)
        hand = (shoulder[0] + forward * wrist[0] + depth * sign * (4.2 - 5 * out + 18 * lift),
                shoulder[1] + wrist[1] - abs(depth) * wrist[0] * .11)
        arms.append((-sign * forward * 32 + depth * wrist[0], sign, shoulder, joint, hand, index == 0))

    for layer in arms:
        if layer[0] < 0:
            draw_arm(canvas, layer)
    for z, _, root, joint, heel, step in sorted(legs):
        near = z >= 0 or not forward
        fabric(canvas, (root, joint, heel), near)
        boot(canvas, heel, forward, depth, step, near)
    disk(canvas, hip, 10.9, 6.5, CLOTH)
    line(canvas, belt, pivot, 17.5, INK)
    place(canvas, shirt, waist, belt, angle)
    for layer in arms:
        if layer[0] >= 0:
            draw_arm(canvas, layer)
    place(canvas, head, neck, pivot, 0)
    return Image.fromarray(canvas).resize((160, 160), Image.Resampling.BOX)


def project(direction, pose, cell, palette, airborne):
    result = clean_raster(draw(direction, pose), cell)
    lift = 0 if airborne else round(min(step.clearance for step in pose.legs) * cell / 160)
    frame = finish(result, palette, lift)
    return ImageOps.mirror(frame) if direction in MIRRORS else frame


def animate(atlas, palette, original, runner, runner_images):
    cell = atlas['meta']['frameSize']['w']
    poses = choreography(False)
    travel(poses, runner_lift(runner, runner_images))
    atlas['arenaAnimations'] = {
        'arena-' + name: dict(frames=[], framesByDirection={'e': [], 'w': []}, loop=False, fps=30)
        for name in arena_clips()
    }
    bridges = set(atlas['motion']['transitionClips'].values())
    native = {*GAITS, 'idle', 'ready', 'blink', 'breathe', *bridges, *(name + '-b' for name in bridges)}
    art, stored = {}, {}
    for group in ('animations', 'sideViewAnimations', 'arenaAnimations'):
        for name, clip in atlas[group].items():
            if group == 'sideViewAnimations':
                for d in clip['framesByDirection']:
                    route = atlas['animations'][name]['framesByDirection'][d]
                    keys = route[::2] + [route[-1]] if name == 'crouch' else route
                    if len(keys) != len(clip['frames']):
                        raise ValueError(f'{name} changed side-view duration')
                    clip['framesByDirection'][d] = keys
                clip['frames'] = clip['framesByDirection']['e']
                continue
            samples = poses[name]
            if group != 'arenaAnimations' and len(samples) != len(clip['frames']):
                raise ValueError(f'{group}/{name} changed duration')
            for d, old in clip['framesByDirection'].items():
                keys = []
                for i, pose in enumerate(samples):
                    key = f'world_{d}_{name}-v1617-{i:02d}'
                    if d in SIDES and name in native:
                        art[key] = original[old[i]]
                    elif d in SIDES and name in ('dash', 'tiptoe'):
                        gait = 'sprint' if name == 'dash' else 'walk'
                        art[key] = art[atlas['animations'][gait]['framesByDirection'][d][2 * i]]
                    elif d in SIDES and name == 'slide':
                        slide = runner['animations']['slide']['framesByDirection'][d]
                        art[key] = finish(clean_raster(runner_images[slide[i]], cell), palette)
                    else:
                        identity = (d, pose, name in AIR)
                        if identity not in stored:
                            stored[identity] = project(d, pose, cell, palette, name in AIR)
                        art[key] = stored[identity]
                    keys.append(key)
                if name.startswith('land-'):
                    keys[-1] = atlas['animations'][name[5:]]['framesByDirection'][d][0]
                clip['framesByDirection'][d] = keys
            clip['frames'] = clip['framesByDirection']['e']
    clips = atlas['animations']
    for route, name in atlas['motion']['transitionClips'].items():
        before, after = route.split(':')
        for index, suffix in ((0, ''), (16, '-b')):
            if name + suffix not in clips:
                continue
            for d, keys in clips[name + suffix]['framesByDirection'].items():
                for end, state in ((0, before), (-1, after)):
                    contact = clips[state]['framesByDirection'][d][0 if state == 'idle' else index]
                    art[keys[end]] = art[contact]
    return art
