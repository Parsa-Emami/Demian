from dataclasses import replace
from functools import lru_cache
from math import cos, hypot, pi, radians, sin, sqrt
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps

from build_helia_v16 import clean_raster
from build_helia_v16_rebuild import MIRRORS
from helia_v1610_motion import SIZE, VIEWS, boot, disk, line, point, sole_depth, translate
from helia_v1614_motion import arena_clips, clips as gestures
from helia_v1615_art import CLOTH, INK, RIDGE, SHADOW, blend, fabric, finish
from helia_v1615_motion import IDLE, SUPPORT, arm, leg, routes, sequence, slides

SHEET = Path(__file__).resolve().parents[1] / 'sources/helia-v1616/turnaround.png'
PINS = {'s': (179, 179), 'se': (490, 503), 'e': (777, 787), 'ne': (1054, 1055), 'n': (1358, 1358)}
HEAD_SCALE = .245
AIR = {'takeoff', 'jump', 'fall', 'hop', 'hover', 'arena-vertical', 'arena-backward', 'arena-aerial'}


@lru_cache(maxsize=1)
def source():
    with Image.open(SHEET) as image:
        if image.size != (1536, 1024) or image.mode != 'RGBA':
            raise ValueError('Expected the five-view RGBA turnaround')
        pixels = np.array(image)
    pixels[pixels[:, :, 3] < 112] = 0
    pixels[pixels[:, :, 3] >= 112, 3] = 255
    return Image.fromarray(pixels)


@lru_cache(maxsize=48)
def portrait(view, cell):
    x, _ = PINS[view]
    head = source().crop((x - 116, 41, x + 116, 216))
    if view == 'ne':
        head = ImageOps.mirror(head)
    scale = HEAD_SCALE * cell / 160
    return head.resize((round(232 * scale), round(175 * scale)), Image.Resampling.LANCZOS)


@lru_cache(maxsize=5)
def bodice(view):
    _, x = PINS[view]
    width = 39 if view == 'e' else 48
    piece = source().crop((x - width, 213, x + width, 337))
    if view == 'ne':
        piece = ImageOps.mirror(piece)
    return np.asarray(piece), (width, 121)


def rabbit_strip(path):
    atlas = Image.new('RGBA', (5 * 64, 64))
    for i, x in enumerate((161, 467, 762, 1065, 1363)):
        cutout = source().crop((x - 120, 740, x + 120, 990))
        cutout = cutout.crop(cutout.getbbox())
        sprite = cutout.resize(tuple(round(n * .28) for n in cutout.size), Image.Resampling.LANCZOS)
        if max(sprite.size) > 61:
            raise ValueError('Rabbit sprite crossed its 64px slot')
        atlas.alpha_composite(sprite, (64 * i + (64 - sprite.width) // 2, 62 - sprite.height))
    atlas.save(path, optimize=True)


def choreography(runner):
    clips = gestures(runner)
    clips.update(routes())
    for name in SUPPORT:
        for i, pose in enumerate(clips[name]):
            if i % 16 == 0:
                continue
            t = i * pi / 16
            drive = {'walk': 1.4, 'run': 2.8, 'sprint': 3.8}[name]
            steps = tuple(replace(step, shoulder=step.shoulder + sign * drive * sin(t),
                                  flexion=step.flexion + sign * drive * sin(2 * t))
                          for sign, step in zip((1, -1), pose.legs))
            clips[name][i] = replace(pose, legs=steps, sway=pose.sway + .65 * sin(t))
    neutral = []
    for i in range(8):
        t = i * pi / 4
        breath = 1 - cos(t)
        neutral.append(replace(IDLE, height=(36.5 if runner else 40) - .78 * breath, lean=1.6 * sin(t), sway=.65 * sin(t),
                               legs=tuple(replace(s, reach=sign * 10 if runner else s.reach,
                                                  shoulder=s.shoulder + sign * 3 * sin(t),
                                                  flexion=s.flexion + 3 * breath)
                                          for sign, s in zip((1, -1), IDLE.legs))))
    clips.update(idle=neutral, ready=neutral, blink=neutral, breathe=neutral,
                 tiptoe=clips['walk'][::2], hop=clips['jump'], hover=clips['jump'])
    if runner:
        for state in ('walk', 'run', 'sprint'):
            start = 'start' if state == 'walk' else state + '-start'
            stop = 'stop' if state == 'walk' else state + '-stop'
            clips[start] = list(sequence(neutral[0], clips[state][0], len(clips[start])))
            for index, suffix in ((0, ''), (16, '-b')):
                name = stop + suffix
                clips[name] = list(sequence(clips[state][index], neutral[0], len(clips[name])))
        run = clips['run'][0]
        clips.update(ready=clips['run-start'][:4], dash=clips['dash'][::2], slide=list(slides()))
        clips['slide-enter'] = clips['slide'][:4]
        for name, peak in [('land', 2), ('hard-landing', 3)]:
            frames = clips[name]
            clips[name] = frames[:peak] + list(sequence(frames[peak], run, len(frames) - peak))
        recovery = list(sequence(clips['slide'][0], run, 10))[1:]
        for i, first in enumerate(clips['slide']):
            clips['slide-exit' + (f'-{i}' if i < 7 else '')] = [first, *recovery]
    else:
        clips.update({'arena-' + name: poses for name, poses in arena_clips().items()})
    return clips


def lower_chain(height, step):
    y = height - step.clearance - sole_depth(1, step.roll) + sole_depth(1, 0)
    if hypot(step.reach, y) < 14:
        reach = sqrt(max(0, 196.01 - y * y))
        step = replace(step, reach=-reach if step.reach < 0 else reach)
    return leg(height, step)


def draw_arm(canvas, layer):
    z, sign, shoulder, elbow, hand, left = layer
    near = z >= 0
    cuff = blend(elbow, hand, .61)
    fabric(canvas, (shoulder, elbow, cuff), near, True)
    line(canvas, cuff, hand, 6.8, INK)
    line(canvas, cuff, hand, 5, (238, 158, 99) if near else (183, 97, 63))
    x, y = hand
    disk(canvas, hand, 4.5, 4.9, INK)
    disk(canvas, hand, 3.7, 4.1, (194, 109, 72))
    disk(canvas, (x, y - .7), 3.4, 3.2, (255, 181, 119) if near else (219, 144, 95))
    line(canvas, (x - 1.8, y - 2.4), (x + 1, y - 2.4), 1.4, (255, 211, 159))
    line(canvas, (x - sign * 3, y - 1), (x - sign * .5, y + .4), 1.4, (175, 91, 56))
    if left:
        wrist = blend(elbow, hand, .7)
        disk(canvas, wrist, 3.7, 2.9, INK)
        disk(canvas, wrist, 2.4, 2.3, (239, 177, 115))
        disk(canvas, wrist, 1.45, 1.45, (39, 31, 40))


@lru_cache(maxsize=3200)
def body(direction, pose, runner):
    side = -1 if direction in MIRRORS else 1
    view = MIRRORS.get(direction, direction)
    forward, depth = VIEWS[view][:2]
    angle = pose.lean * forward
    hip = (80 + depth * side * pose.sway - .19 * angle, 149.5 - sole_depth(1, 0) - pose.height)
    belt = hip[0], hip[1] - 2
    neck = translate((2 * forward, -27.8 if runner else -24.6), (0, 0), belt, radians(angle))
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
        shoulder = neck[0] + depth * sign * 9.5 + forward * (advance - 2), neck[1] + 6.5
        out = max(0, sin(radians(step.shoulder + step.flexion)))
        joint = (shoulder[0] + forward * elbow[0] + depth * sign * (4.5 + 6 * lift),
                 shoulder[1] + elbow[1] - abs(depth) * elbow[0] * .10)
        hand = (shoulder[0] + forward * wrist[0] + depth * sign * (4.2 - 5 * out + 18 * lift),
                shoulder[1] + wrist[1] - abs(depth) * wrist[0] * .11)
        arms.append((-sign * forward * 32 + depth * wrist[0], sign, shoulder, joint, hand, index == 0))

    for layer in arms:
        if layer[0] < 0:
            draw_arm(canvas, layer)
    for z, sign, root, joint, heel, step in sorted(legs):
        near = z >= 0 or not forward
        fabric(canvas, (root, joint, heel), near)
        boot(canvas, heel, forward, depth, step, near)
    disk(canvas, hip, 10.9, 6.5, CLOTH)
    line(canvas, belt, neck, 17.5, INK)
    line(canvas, belt, neck, 15, SHADOW)
    texture, pivot = bodice('se' if runner else view)
    matrix = cv2.getRotationMatrix2D(pivot, -angle, .46 if runner else .42)
    matrix[:, 2] += np.subtract(point(belt), pivot)
    layer = cv2.warpAffine(texture, matrix, (SIZE, SIZE), flags=cv2.INTER_LINEAR)
    cv2.copyTo(layer, layer[:, :, 3], canvas)
    x, y = belt
    line(canvas, (x - 9, y), (x + 9, y), 3.9, INK)
    line(canvas, (x - 9, y - 1), (x + 9, y - 1), 1, RIDGE)
    if depth > 0 or runner:
        x += forward * 5
        line(canvas, (x - 2.4, y), (x + 2.4, y), 3.9, (208, 183, 158))
        line(canvas, (x - 1.6, y), (x + 1.6, y), 2.2, INK)
        disk(canvas, (neck[0] + 3 * forward, neck[1] + 4.6), 1, 1.4, (219, 185, 143))
    for layer in arms:
        if layer[0] >= 0:
            draw_arm(canvas, layer)
    return Image.fromarray(canvas).resize((160, 160), Image.Resampling.BOX), neck


def project(direction, pose, cell, palette, airborne=False, runner=False):
    image, neck = body(direction, pose, runner)
    result = clean_raster(image, cell)
    face = portrait('se' if runner else MIRRORS.get(direction, direction), cell)
    x = round(neck[0] * cell / 160) - face.width // 2
    y = round((neck[1] + 1.2) * cell / 160) - face.height
    result.alpha_composite(face, (x, y))
    lift = 0 if airborne else round(min(step.clearance for step in pose.legs) * cell / 160)
    frame = finish(result, palette, lift)
    return ImageOps.mirror(frame) if direction in MIRRORS else frame
