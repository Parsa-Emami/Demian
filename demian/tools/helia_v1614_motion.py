from dataclasses import replace
from functools import lru_cache
from math import cos, pi, radians, sin, sqrt

import cv2
import numpy as np
from PIL import Image, ImageOps

from build_helia_v16 import clean_raster
from build_helia_v16_rebuild import MIRRORS
from helia_motion_art import grounded
from helia_v169_motion import indexed_pose
from helia_v1610_motion import (
    INK, PANTS, SHADE, SIZE, VIEWS, boot, disk, line, place, sole_depth, tailoring, translate,
)
from helia_v1612_motion import parts
from helia_v1613_motion import ABSORB, BRACE, DRIVE, IDLE, LOAD, REACH, join, routes, sequence
from stride_cycle import Pose, Step, between, solve_leg


def gesture(pose, near, far):
    return replace(pose, legs=tuple(replace(step, shoulder=angle, flexion=bend)
                                    for step, (angle, bend) in zip(pose.legs, (far, near), strict=True)))


def clips(runner):
    poses = routes()
    rest = []
    for i in range(8):
        t = i * pi / 4
        chest = .5 - .5 * cos(t)
        rest.append(gesture(replace(IDLE, height=38 + 1.45 * chest, sway=.8 * sin(t), lean=1.6 * sin(t)),
                            (-5 + 6 * sin(t), 12 + 10 * chest), (-5 - 4 * sin(t), 12 + 4 * chest)))
    for name in ('start', 'run-start', 'sprint-start'):
        poses[name][0] = rest[0]
    for name in ('stop', 'stop-b', 'run-stop', 'run-stop-b', 'sprint-stop', 'sprint-stop-b', 'land', 'hard-landing'):
        poses[name][-1] = rest[0]
    salute = gesture(replace(IDLE, height=39, lean=-4), (68, 61), (-15, 20))
    cheer = gesture(replace(IDLE, height=41, lean=-6), (126, 16), (-23, 24))
    raised = gesture(replace(cheer, lean=4, height=38), (104, 34), (40, 58))
    low = gesture(BRACE, (15, 42), (-45, 54))
    slide = Pose(9, 58, 0, (Step(37, 0, -24, 55, 53), Step(10, 0, 20, -76, 15)))
    glide = gesture(replace(slide, height=8, lean=69, sway=3), (-91, 24), (71, 41))
    slides = [between(slide, glide, t) for t in (0, .19, .45, .73, 1, .9, .62, .32)]
    poses.update(idle=rest, blink=rest, breathe=rest, ready=rest, tiptoe=poses['walk'][::2],
                 hop=poses['jump'], hover=poses['jump'], slide=slides,
                 skid=list(sequence(LOAD, low, 8)), crouch=list(sequence(IDLE, low, 6)),
                 dodge=join(LOAD, glide, REACH, 4, 5))
    if runner:
        run = poses['run'][0]
        for name in ('land', 'hard-landing'):
            poses[name][-4:] = list(sequence(poses[name][-5], run, 5))[1:]
        poses.update({'ready': poses['run-start'][:4], 'crouch': poses['crouch'][::2] + [low],
                      'dash': poses['dash'][::2], 'slide-enter': slides[:4],
                      'obstacle-hit': join(run, replace(LOAD, lean=-17), low, 4, 5),
                      'stumble': join(LOAD, BRACE, ABSORB, 4, 5),
                      'recover': list(sequence(low, run, 8)),
                      'defeat': join(run, ABSORB, slide, 5, 8),
                      'record-break': join(run, cheer, raised, 8, 9)})
        for i, pose in enumerate(slides):
            poses['slide-exit' + (f'-{i}' if i < 7 else '')] = join(pose, ABSORB, run, 5, 6)
    else:
        wave = join(IDLE, salute, gesture(salute, (95, 48), (-8, 15)), 5, 4)
        crawl = []
        for i in range(8):
            t = i * pi / 4
            legs = tuple(Step(10 * sin(t + phase) + 10, max(0, 4 * cos(t + phase)), 42,
                              -34 * sin(t + phase), 17) for phase in (0, pi))
            crawl.append(Pose(15 + 2 * sin(2 * t), 44 + 5 * cos(2 * t), 2 * cos(t), legs))
        poses.update({'wave': wave, 'salute': wave, 'celebrate': join(IDLE, LOAD, cheer, 4, 9),
                      'win': join(IDLE, cheer, raised, 7, 6), 'crawl': crawl,
                      'crawl-idle': list(sequence(crawl[0], crawl[2], 4))})
    if runner:
        def running(p):
            if p.height > 37 or p.height < 30:
                return p
            height = p.height + 2.7
            def plant(step):
                y = height - step.clearance - 8 * sin(radians(max(0, step.roll)))
                limit = sqrt(41.85 ** 2 - y ** 2)
                return replace(step, reach=max(-limit, min(limit, step.reach)))
            return replace(p, height=height, legs=tuple(plant(step) for step in p.legs))
        for name in ('run', 'sprint', 'run-to-sprint', 'run-to-sprint-b', 'run-start', 'land', 'hard-landing',
                     *[k for k in poses if k.startswith('slide-exit')]):
            poses[name] = [running(p) for p in poses[name]]
    return poses


def arena_clips():
    guard = gesture(replace(REACH, height=33, lean=6), (7, 98), (26, 72))
    wind = gesture(replace(LOAD, lean=-5), (-54, 90), (50, 51))
    jab = gesture(replace(LOAD, height=32, lean=23), (85, 6), (-25, 88))
    cross = gesture(replace(LOAD, height=30, lean=30), (-26, 86), (82, 9))
    heavy = gesture(replace(BRACE, height=26, lean=36), (69, 13), (-45, 58))
    aerial = gesture(DRIVE, (50, 8), (-54, 52))
    poses = {'guard': list(sequence(IDLE, guard, 5)), 'recoil': list(sequence(guard, wind, 4))}
    for name, pose in [('jab', jab), ('cross', cross), ('power', heavy), ('aerial', aerial)]:
        prepare = DRIVE if name == 'aerial' else wind
        poses[name] = join(prepare, pose, DRIVE if name == 'aerial' else guard, 5, 6)
    for name, shift, pitch in [('vertical', 0, 3), ('backward', -13, -12)]:
        poses[name] = [replace(p, lean=pitch + p.lean * .2, legs=tuple(
            replace(s, reach=s.reach * .57 + shift * sin(i * pi / 11)) for s in p.legs))
            for i, p in enumerate([*sequence(LOAD, DRIVE, 6), *sequence(replace(DRIVE, height=30, lean=14), REACH, 6)])]
    return poses


def sleeve(canvas, shoulder, step, sign, forward, depth, near):
    upper = radians(step.shoulder)
    lower = upper + radians(min(116, step.flexion))
    def joint(origin, angle, length, outward):
        reach = sin(angle) * length
        return (origin[0] + forward * reach + sign * depth * outward,
                origin[1] + length * cos(angle) - depth * reach * .14)
    raise_arm = min(1, max(0, (step.shoulder - 43) / 34))
    elbow = joint(shoulder, upper, 15, 5.3 + 7 * raise_arm)
    hand = joint(elbow, lower, 14, -1 - 4 * sin(lower) + 15 * raise_arm)
    cuff = tuple(a + .82 * (b - a) for a, b in zip(elbow, hand))
    tailoring(canvas, shoulder, elbow, 11, near, True)
    tailoring(canvas, elbow, cuff, 9, near, True)
    disk(canvas, elbow, 4.1, 4.2, (45, 36, 36) if near else SHADE)
    line(canvas, cuff, hand, 6.8, INK)
    x, y = hand
    disk(canvas, hand, 4.9, 5, INK)
    disk(canvas, hand, 4, 4.1, (199, 115, 73))
    disk(canvas, (x, y - .8), 3.7, 3.3, (252, 183, 120) if near else (231, 154, 102))
    line(canvas, (x - 1.5, y - 2.7), (x + 1, y - 2.7), 1.5, (255, 216, 160))
    line(canvas, (x - sign * 2.8, y - 1.4), (x - sign, y + .5), 1.3, (177, 97, 61))


@lru_cache(maxsize=2400)
def body(direction, pose):
    view = MIRRORS.get(direction, direction)
    forward, depth, waist, neck, _ = VIEWS[view]
    side = -1 if direction in MIRRORS else 1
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
        z = -sign * forward * 22 + depth * (knee[0] + ankle[0]) * .35
        legs.append((z, sign, root, joint, heel, step))
        if depth > 0 and max(p.shoulder for p in pose.legs) > 60:
            step = pose.legs[1 if sign == 1 else 0]
        protraction = 3.6 * sin(radians(step.shoulder))
        shoulder = (pivot[0] + depth * sign * 10 + forward * (protraction - 2), pivot[1] + 7)
        arms.append((-sign * forward * 17 + depth * 12 * sin(radians(step.shoulder)), sign, shoulder, step))

    def arm(layer, near):
        _, sign, shoulder, step = layer
        sleeve(canvas, shoulder, step, sign, forward, depth, near)

    arm(min(arms), False)
    for layer, (_, _, root, joint, heel, step) in enumerate(sorted(legs)):
        tailoring(canvas, root, joint, 16, layer)
        tailoring(canvas, joint, heel, 15, layer)
        disk(canvas, joint, 6, 5.8, PANTS if layer else SHADE)
        line(canvas, (joint[0] - 4, joint[1] - 1), (joint[0] + 2, joint[1] + 1), 1.5, SHADE)
        boot(canvas, heel, forward, depth, step, layer)
    disk(canvas, hip, 10.6, 5.5, PANTS)
    line(canvas, belt, pivot, 17.5, INK)
    disk(canvas, pivot, 6, 5, INK)
    place(canvas, parts()[view][1], waist, belt, angle)
    x, y = belt
    line(canvas, (x - 9, y), (x + 9, y), 3.6, INK)
    if depth > 0:
        x += 7 * forward
        line(canvas, (x - 2.3, y), (x + 2.3, y), 3.8, (185, 163, 142))
        line(canvas, (x - 1.5, y), (x + 1.5, y), 2, INK)
        pendant = (pivot[0] + 4 * forward, pivot[1] + 5)
        disk(canvas, pendant, 1.6, 2, INK)
        disk(canvas, pendant, .9, 1.2, (207, 179, 151))
    arm(max(arms), True)
    return Image.fromarray(canvas).resize((160, 160), Image.Resampling.BOX), pivot


def projector(cell, palette):
    def raster(img):
        return indexed_pose(img, cell, palette) if palette is not None else clean_raster(img, cell)

    heads = {v: raster(Image.fromarray(parts()[v][0])) for v in VIEWS}

    @lru_cache(maxsize=2800)
    def project(direction, pose, airborne):
        view = MIRRORS.get(direction, direction)
        torso, pivot = body(direction, pose)
        pixels = raster(torso)
        neck = VIEWS[view][3]
        delta = tuple(round((a - b) * cell / 160) for a, b in zip(pivot, neck))
        head = heads[view]
        pixels.paste(head, delta, head.getchannel('A').point([0] * 64 + [255] * 192))
        rgba = np.array(pixels)
        _, labels, stats, _ = cv2.connectedComponentsWithStats((rgba[:, :, 3] > 32).astype(np.uint8))
        rgba[labels != 1 + stats[1:, cv2.CC_STAT_AREA].argmax()] = 0
        lift = 0 if airborne else round(min(step.clearance for step in pose.legs) * cell / 160)
        frame = grounded(Image.fromarray(rgba), lift)
        return ImageOps.mirror(frame) if direction in MIRRORS else frame
    return project
