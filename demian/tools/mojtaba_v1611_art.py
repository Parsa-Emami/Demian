"""Mojtaba's own pixel body on the Helia 16.11 stride. No Helia pixels are copied."""
from math import cos, radians, sin

import cv2
import numpy as np
from PIL import Image, ImageOps

from build_helia_v16_rebuild import MIRRORS
from helia_motion_art import grounded
from stride_cycle import solve_leg

VIEWS = {
    's': (0.0, 1.0),
    'se': (0.7071, 0.7071),
    'e': (1.0, 0.0),
    'ne': (0.7071, -0.7071),
    'n': (0.0, -1.0),
}
SKIN = (196, 142, 104)
SKIN_LIGHT = (228, 184, 146)
SKIN_SHADE = (146, 96, 66)
HAIR = (24, 16, 18)
HAIR_LIGHT = (58, 36, 34)
INK = (16, 12, 14)
SHIRT = (34, 32, 38)
SHIRT_SHADE = (22, 20, 26)
PANTS = (24, 24, 30)
PANTS_SHADE = (14, 14, 18)
SHOE = (28, 28, 32)
SOLE = (236, 230, 218)
STRIPE = (248, 248, 252)
GLASS = (18, 16, 20)
WATCH = (186, 190, 198)
WING = ((255, 214, 78), (255, 112, 28), (196, 36, 118))
SPIRIT = (176, 96, 255)
SPIRIT_HOT = (236, 196, 255)


def point(scale, p):
    return int(round(p[0] * scale)), int(round(p[1] * scale))


def disk(canvas, scale, center, rx, ry, color):
    cv2.ellipse(canvas, point(scale, center), point(scale, (max(rx, 0.4), max(ry, 0.4))),
                0, 0, 360, (*color, 255), -1, cv2.LINE_8)


def stroke(canvas, scale, a, b, width, color):
    cv2.line(canvas, point(scale, a), point(scale, b), (*color, 255),
             max(1, int(round(width * scale))), cv2.LINE_8)


def limb(canvas, scale, a, b, width, fill, shade):
    stroke(canvas, scale, a, b, width + 1.4, INK)
    stroke(canvas, scale, a, b, width, shade)
    stroke(canvas, scale, a, b, max(1.2, width - 3.2), fill)


def wing(canvas, scale, root, sign, phase, power):
    feathers = ((16, -8, 7, 12), (28, -24, 6, 14), (18, -36, 5, 13), (34, -16, 5, 11))
    for index, (dx, dy, rx, ry) in enumerate(feathers):
        flicker = sin(phase * 0.65 + index + sign) * 1.8
        tip = (root[0] + sign * (dx + power * 3), root[1] + dy + flicker)
        color = WING[index % 3]
        disk(canvas, scale, ((root[0] + tip[0]) / 2, (root[1] + tip[1]) / 2), rx, ry, color)
        disk(canvas, scale, tip, rx * 0.7, ry * 0.55, WING[0] if index % 2 else WING[1])


def curls(canvas, scale, center, facing):
    rings = ((0, -8, 9.2), (-8, -3, 6.2), (8, -3, 6.2), (-4, -12, 5.4),
             (4, -12, 5.4), (0, -14, 4.2), (-10, 2, 4.4), (10, 2, 4.4))
    if facing < 0:
        rings = ((0, -9, 9.4), (-3, -13, 5.2), (4, -4, 6.4), (-9, 1, 5.2), (9, 0, 4.6), (0, -2, 7.2))
    elif facing > 0:
        rings = ((-2, -9, 8.4), (-8, -2, 5.6), (4, -6, 4.8), (-1, -14, 4.4), (-9, 3, 4.2))
    for x, y, radius in rings:
        disk(canvas, scale, (center[0] + x, center[1] + y), radius, radius * 0.9, HAIR)
        disk(canvas, scale, (center[0] + x * 0.65, center[1] + y - 1.4), radius * 0.24, radius * 0.18, HAIR_LIGHT)


def glasses(canvas, scale, eye, facing):
    if facing < 0:
        return
    wide = 4.4 if facing == 0 else 3.6
    disk(canvas, scale, eye, wide, 3.3, GLASS)
    disk(canvas, scale, eye, wide - 1.5, 1.9, SKIN)
    if facing > 0:
        stroke(canvas, scale, eye, (eye[0] - 6, eye[1] - 1), 1.3, GLASS)


def beard(canvas, scale, chin, facing):
    if facing < 0:
        return
    if facing == 0:
        disk(canvas, scale, (chin[0], chin[1] + 3), 7.4, 3.6, HAIR)
        disk(canvas, scale, (chin[0] - 5.5, chin[1] + 1), 2.4, 3.2, HAIR)
        disk(canvas, scale, (chin[0] + 5.5, chin[1] + 1), 2.4, 3.2, HAIR)
        disk(canvas, scale, (chin[0], chin[1] - 1.2), 4.2, 2.2, SKIN)
        disk(canvas, scale, (chin[0], chin[1] - 3.4), 3.6, 1.15, HAIR)
        return
    disk(canvas, scale, (chin[0] + 1.5, chin[1] + 2), 4.2, 3.6, HAIR)
    disk(canvas, scale, (chin[0] + 2.4, chin[1] - 1), 2.1, 1.5, SKIN)
    disk(canvas, scale, (chin[0] + 3.2, chin[1] - 3.2), 2.5, 1.0, HAIR)


def shoe(canvas, scale, heel, view, sign):
    if view in ('s', 'n'):
        disk(canvas, scale, (heel[0], heel[1] - 1), 5.4, 3.1, SHOE)
        disk(canvas, scale, (heel[0], heel[1] + 2.2), 6.0, 1.7, SOLE)
        disk(canvas, scale, (heel[0], heel[1] - 2.2), 3.2, 0.8, STRIPE)
        return
    direction = 1 if view in ('e', 'se', 'ne') else -1
    toe = (heel[0] + direction * 8, heel[1] - 1)
    stroke(canvas, scale, (heel[0] - direction * 2, heel[1] + 3), (toe[0] + direction, heel[1] + 3), 4.0, SOLE)
    stroke(canvas, scale, heel, toe, 5.0, INK)
    stroke(canvas, scale, heel, toe, 3.4, SHOE if sign > 0 else PANTS_SHADE)
    stroke(canvas, scale, (heel[0] + direction, heel[1] - 1), (toe[0] - direction, heel[1] - 2), 1.4, STRIPE)


def spirit(canvas, scale, anchor, phase, power):
    bob = sin(phase * 0.7) * 2.2
    center = (anchor[0], anchor[1] + bob)
    disk(canvas, scale, center, 4.2 + power, 5.2 + power, SPIRIT_HOT if power else SPIRIT)
    disk(canvas, scale, (center[0], center[1] + 3), 2.2, 2.4, SPIRIT)
    disk(canvas, scale, (center[0] - 1.4, center[1] - 1), 0.7, 0.9, (255, 255, 255))
    disk(canvas, scale, (center[0] + 1.4, center[1] - 1), 0.7, 0.9, (255, 255, 255))


def fingers(canvas, scale, hand, kind):
    if kind == 'peace':
        stroke(canvas, scale, hand, (hand[0] - 1, hand[1] - 8), 1.5, SKIN_LIGHT)
        stroke(canvas, scale, hand, (hand[0] + 3, hand[1] - 8), 1.5, SKIN_LIGHT)
    elif kind == 'wave':
        stroke(canvas, scale, hand, (hand[0] + 4, hand[1] - 3), 1.4, SKIN_LIGHT)


def render(direction, pose, cell, gesture='stride', phase=0, blink=False, power=0.0):
    mirrored = direction in MIRRORS
    view = MIRRORS.get(direction, direction)
    forward, depth = VIEWS[view]
    facing = 0 if view == 's' else -1 if view == 'n' else 1
    scale = cell / 160
    canvas = np.zeros((cell, cell, 4), np.uint8)
    sway = depth * pose.sway * (-1 if mirrored else 1)
    hip = (80 + sway - forward * pose.lean * 0.18, 150 - pose.height)
    chest = (hip[0] - forward * pose.lean * 0.22, hip[1] - 18)
    neck = (chest[0] - forward * 1.4, chest[1] - 13)
    head = (neck[0], neck[1] - 9)
    wing(canvas, scale, (chest[0] - forward * 3, chest[1] - 2), -1, phase, power)
    wing(canvas, scale, (chest[0] - forward * 3, chest[1] - 2), 1, phase + 1.7, power)

    limbs = []
    for index, step in enumerate(pose.legs):
        sign = (1 if index == 0 else -1) * (-1 if mirrored else 1)
        try:
            knee, ankle = solve_leg(pose.height, step)
        except ValueError:
            knee, ankle = solve_leg(pose.height, step.__class__(step.reach * 0.6, step.clearance, step.roll, step.shoulder, step.flexion))

        def place(local, spread):
            return (hip[0] + sign * depth * spread + forward * local[0],
                    hip[1] + local[1] + abs(depth) * local[0] * 0.08)

        origin = place((0, 2), 5.2)
        joint = place(knee, 6.0)
        heel = (place(ankle, 6.4)[0], 150 - step.clearance)
        shoulder = step.shoulder
        flexion = step.flexion
        hand_kind = None
        if gesture == 'pockets':
            shoulder, flexion = 24, 78
        elif gesture == 'focus':
            shoulder, flexion = -36, 24
        elif gesture in ('wave', 'peace', 'punch') and index == 0:
            shoulder = -132 if gesture != 'punch' else -70
            flexion = 16 if gesture != 'punch' else 8
            hand_kind = 'peace' if gesture == 'peace' else 'wave' if gesture == 'wave' else None
        upper = radians(shoulder)
        lower = upper + radians(flexion)
        root = (neck[0] + sign * depth * 9 - forward * 2, neck[1] + 5)
        elbow = (root[0] + forward * sin(upper) * 13 + sign * depth * 5,
                 root[1] + cos(upper) * 13)
        hand = (elbow[0] + forward * sin(lower) * 12 + sign * depth * 2,
                elbow[1] + cos(lower) * 12)
        z = -sign * forward * 20 + depth * sign * 8
        limbs.append((z, origin, joint, heel, root, elbow, hand, step, hand_kind, sign))

    def draw_leg(item, near):
        _, origin, joint, heel, *_ = item
        step = item[7]
        limb(canvas, scale, origin, joint, 7.2, PANTS if near else PANTS_SHADE, PANTS_SHADE)
        limb(canvas, scale, joint, heel, 6.4, PANTS if near else PANTS_SHADE, PANTS_SHADE)
        shoe(canvas, scale, heel, view, item[9])

    def draw_arm(item):
        *_, root, elbow, hand, _, kind, sign = item
        if gesture == 'pockets':
            pocket_point = (hip[0] + sign * depth * 4 - forward * 2, hip[1] - 1)
            limb(canvas, scale, root, pocket_point, 5.4, SHIRT, SHIRT_SHADE)
            if sign > 0 and view != 'n':
                disk(canvas, scale, pocket_point, 2.4, 1.8, INK)
                disk(canvas, scale, pocket_point, 1.4, 1.0, WATCH)
            return
        limb(canvas, scale, root, elbow, 5.6, SHIRT, SHIRT_SHADE)
        limb(canvas, scale, elbow, hand, 4.6, SKIN, SKIN_SHADE)
        disk(canvas, scale, hand, 3.3, 3.6, SKIN)
        if kind:
            fingers(canvas, scale, hand, kind)
        if sign > 0 and view != 'n':
            disk(canvas, scale, elbow, 2.5, 1.9, INK)
            disk(canvas, scale, elbow, 1.5, 1.1, WATCH)

    limbs.sort()
    if limbs:
        draw_leg(limbs[0], False)
        draw_arm(limbs[0])
    disk(canvas, scale, hip, 10.2, 5.4, PANTS)
    disk(canvas, scale, chest, 12.4, 14.2, INK)
    disk(canvas, scale, chest, 11.0, 12.8, SHIRT_SHADE if view == 'n' else SHIRT)
    disk(canvas, scale, (chest[0], chest[1] + 7), 9.0, 3.6, SHIRT)
    if view == 'n':
        disk(canvas, scale, (chest[0], chest[1] - 2), 2.2, 1.4, HAIR_LIGHT)
    for item in limbs[1:]:
        draw_leg(item, True)
        draw_arm(item)
    curls(canvas, scale, head, facing)
    disk(canvas, scale, head, 8.4, 9.2, SKIN_SHADE if view == 'n' else SKIN)
    if facing >= 0:
        eye_y = head[1] - 1
        eyes = [head] if facing else [(head[0] - 3.4, eye_y), (head[0] + 3.4, eye_y)]
        for eye in eyes:
            glasses(canvas, scale, eye, facing)
            if blink:
                stroke(canvas, scale, (eye[0] - 2, eye[1]), (eye[0] + 2, eye[1]), 1.2, INK)
            else:
                disk(canvas, scale, eye, 1.3, 1.5, (250, 250, 252))
                disk(canvas, scale, eye, 0.7, 0.8, INK)
        if facing == 0:
            stroke(canvas, scale, (head[0] - 3.4, head[1] - 1), (head[0] + 3.4, head[1] - 1), 1.2, GLASS)
        beard(canvas, scale, (head[0] + forward * 2, head[1] + 5), facing)
        if facing:
            disk(canvas, scale, (head[0] + forward * 7, head[1] + 1), 1.5, 2.2, SKIN_LIGHT)
    else:
        curls(canvas, scale, head, -1)
    spirit_anchor = (hip[0] - 24, chest[1] + 4)
    spirit(canvas, scale, spirit_anchor, phase, power)
    image = Image.fromarray(canvas)
    lift = min(step.clearance for step in pose.legs)
    planted = grounded(image, round(lift * cell / 160))
    return ImageOps.mirror(planted) if mirrored else planted
