from dataclasses import replace
from functools import lru_cache
from math import cos, pi, radians, sin, sqrt
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps

from build_helia_v16_rebuild import MIRRORS
from helia_motion_art import grounded
from helia_v169_motion import indexed_pose
from helia_v1610_motion import (
    INK, PANTS, SHADE, SIZE, VIEWS, arm, boot, costume, disk, line, place, sole_depth, tailoring, translate,
)
from helia_v1611_motion import ABSORB, IDLE, LOAD, actions, sequence, stride as previous_stride
from stride_cycle import solve_leg

SHEET = Path(__file__).resolve().parents[1] / 'sources/helia-v1612/helia.webp'
VIEWS_ON_SHEET = {
    's': (532, 271, 706, 411, 621),
    'se': (772, 272, 950, 411, 844),
    'e': (1005, 272, 1177, 411, 1069),
    'n': (1218, 271, 1390, 411, 1304),
}
SUPPORT = {'walk': (16, 3.4, 22, .965), 'run': (10, 6, 22, .85), 'sprint': (8, 6.4, 23, 1)}


@lru_cache(maxsize=1)
def parts():
    layers = costume().copy()
    with Image.open(SHEET) as source:
        sheet = np.asarray(source.convert('RGB'))
    for view, (x, y, right, bottom, pin) in VIEWS_ON_SHEET.items():
        rgb = sheet[y:bottom, x:right]
        matte = ((rgb[:, :, 1] > 181) & (rgb[:, :, 2] > 163)).astype(np.uint8)
        _, regions = cv2.connectedComponents(matte)
        background = np.unique(np.concatenate((regions[0], regions[-1], regions[:, 0], regions[:, -1])))
        alpha = np.where(np.isin(regions, background[background > 0]), 0, 255).astype(np.uint8)
        tile = np.dstack([rgb, alpha])
        neck_x, neck_y = VIEWS[view][3]
        scale = 46 / (bottom - y)
        sx = -scale if view in ('se', 'e') else scale
        transform = np.float32([[sx, 0, neck_x - sx * (pin - x)], [0, scale, neck_y - 45]])
        head = cv2.warpAffine(tile, transform, (160, 160), flags=cv2.INTER_NEAREST)
        layers[view] = head, layers[view][1]
    return layers


def stride(gait, tick):
    end, length, contact, grip = SUPPORT[gait]
    pose = previous_stride(gait, tick % 32)
    advance = length * 160 * .7 / (3.75 * 32)
    steps = []
    for i, step in enumerate(pose.legs):
        t = (tick + i * 16) % 32
        anchor = min(t, end) if t < (end + 32) / 2 else 0
        distance = min(abs(t - anchor), 32 - abs(t - anchor))
        weight = .5 + .5 * cos(pi * min(1, distance / 5))
        at = previous_stride(gait, anchor)
        x = contact - grip * advance * anchor + .19 * (at.lean - previous_stride(gait, 0).lean)
        reach = step.reach + weight * (x - at.legs[0].reach)
        y = pose.height - step.clearance - 8 * sin(radians(max(0, step.roll)))
        limit = sqrt(41.85 ** 2 - y ** 2)
        reach = max(-limit, min(limit, reach))
        drive = sin((t - 1) * pi / 16)
        steps.append(replace(step, reach=reach, shoulder=step.shoulder + 3 * drive,
                             flexion=step.flexion + (3 if gait == 'walk' else 6) * drive))
    return replace(pose, legs=tuple(steps))


def routes():
    clips = {gait: [stride(gait, i) for i in range(32)] for gait in SUPPORT}
    clips.update(actions())
    clips['turn'] = [*sequence(stride('walk', 0), LOAD, 3), *list(sequence(LOAD, stride('walk', 2), 4))[1:]]
    for gait in SUPPORT:
        clips['land-' + gait] = [*clips['land'][:2], *sequence(ABSORB, clips[gait][0], 5)]
    clips['dash'] = [*[replace(clips['sprint'][i * 2], lean=lean) for i, lean in enumerate((26, 29, 28, 25))],
                     *clips['sprint'][8::2]]
    for index, suffix in [(0, ''), (16, '-b')]:
        walk, run, sprint = (clips[gait][index] for gait in SUPPORT)
        load = list(sequence(IDLE, walk, 6))
        build = list(sequence(walk, run, 6))
        drive = list(sequence(run, sprint, 6))
        run_up = [*load[:3], load[4], build[2], run]
        burst = [*run_up, drive[3], sprint]
        if not suffix:
            clips.update({'start': load, 'run-start': run_up, 'sprint-start': [burst[i] for i in (0, 2, 3, 4, 5, 7)]})
        clips['stop' + suffix] = load[::-1]
        clips['run-stop' + suffix] = run_up[::-1]
        clips['sprint-stop' + suffix] = burst[::-1]
        clips['walk-to-run' + suffix] = build
        clips['run-to-sprint' + suffix] = drive
        clips['walk-to-sprint' + suffix] = [walk, build[2], build[4], drive[1], drive[3], sprint]
    return clips


@lru_cache(maxsize=1550)
def render(direction, pose):
    mirror = direction in MIRRORS
    view = MIRRORS.get(direction, direction)
    forward, depth, waist, neck, _ = VIEWS[view]
    head, torso = parts()[view]
    side = -1 if mirror else 1
    angle = pose.lean * forward
    hip = (80 + depth * pose.sway * side - .19 * angle, 143 - pose.height)
    belt = hip[0], hip[1] - 2
    pivot = translate(neck, waist, belt, radians(angle))
    canvas = np.zeros((SIZE, SIZE, 4), np.uint8)
    legs, arms = [], []
    for sign, step in zip((side, -side), pose.legs, strict=True):
        knee, ankle = solve_leg(pose.height, step)
        root = hip[0] + sign * depth * 5.8, hip[1] + 1
        joint = (hip[0] + sign * depth * 6.7 + forward * knee[0],
                 hip[1] + knee[1] + depth * knee[0] * .12)
        heel = (hip[0] + sign * depth * 7 + forward * ankle[0],
                149.5 - step.clearance - sole_depth(forward, step.roll))
        z = -sign * forward * 18 + depth * (knee[0] + ankle[0]) * .5
        legs.append((z, sign, root, joint, heel, step))
        shoulder = (pivot[0] + depth * sign * 10 - forward * 2, pivot[1] + 7)
        arms.append((-sign * forward * 14 + depth * 12 * sin(radians(step.shoulder)), sign, shoulder, step))

    def sleeve(layer):
        _, sign, shoulder, step = layer
        arm(canvas, shoulder, step, sign, forward, depth)

    sleeve(min(arms))
    for layer, (_, _, root, joint, heel, step) in enumerate(sorted(legs)):
        tailoring(canvas, root, joint, 16.5, layer)
        tailoring(canvas, joint, heel, 15.5, layer)
        disk(canvas, joint, 6, 5.8, PANTS if layer else SHADE)
        boot(canvas, heel, forward, depth, step, layer)
    disk(canvas, hip, 10.6, 5.5, PANTS)
    place(canvas, torso, waist, belt, angle)
    x, y = belt
    line(canvas, (x - 9, y), (x + 9, y), 3.6, INK)
    if depth > 0:
        x += 7 * forward
        line(canvas, (x - 2.3, y), (x + 2.3, y), 3.8, (185, 163, 142))
        line(canvas, (x - 1.5, y), (x + 1.5, y), 2, INK)
        pendant = (pivot[0] + 4 * forward, pivot[1] + 5)
        disk(canvas, pendant, 1.6, 2, INK)
        disk(canvas, pendant, .9, 1.2, (207, 179, 151))
    sleeve(max(arms))
    place(canvas, head, neck, tuple(round(v) + .5 for v in pivot), round(angle / 10) * 2)
    image = Image.fromarray(canvas).resize((160, 160), Image.Resampling.BOX)
    return ImageOps.mirror(image) if mirror else image


def project(direction, pose, cell, palette, airborne):
    pixels = np.array(indexed_pose(render(direction, pose), cell, palette))
    _, labels, stats, _ = cv2.connectedComponentsWithStats((pixels[:, :, 3] > 0).astype(np.uint8))
    pixels[labels != 1 + stats[1:, cv2.CC_STAT_AREA].argmax()] = 0
    lift = 0 if airborne else round(min(step.clearance for step in pose.legs) * cell / 160)
    return grounded(Image.fromarray(pixels), lift)
