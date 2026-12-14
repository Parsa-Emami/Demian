from functools import lru_cache
from math import cos, hypot, radians, sin, sqrt

import cv2
import numpy as np
from PIL import Image, ImageOps

from build_helia_v16 import read, sheet
from build_helia_v16_rebuild import ART, LAYOUT, MIRRORS, rows
from helia_v169_slide import segment, translate
from stride_cycle import solve_leg

SCALE = 2
SIZE = 160 * SCALE
DIAGONAL = sqrt(.5)
VIEWS = {
    's': (0, 1, (81, 105), (81, 79), (70, 92)),
    'se': (DIAGONAL, DIAGONAL, (80, 105), (82, 79), (70, 90)),
    'e': (1, 0, (80, 105), (82, 81), (71, 90)),
    'ne': (DIAGONAL, -DIAGONAL, (80, 105), (80, 83), (70, 90)),
    'n': (0, -1, (80, 102), (80, 78), (69, 92)),
}
INK = (20, 14, 15)
PANTS = (52, 42, 42)
SHADE = (33, 26, 27)
LIGHT = (69, 55, 52)


@lru_cache(maxsize=1)
def costume():
    layout = read(LAYOUT)
    key = 'world-walk'
    poses = rows({key: sheet(layout['sheets'][key], ART)}, layout, key)
    parts = {}
    for d, (_, _, waist, neck, (left, right)) in VIEWS.items():
        original = poses[d][0]
        y, hip = neck[1], waist[1]
        head = segment(original, [(32, 20), (125, 20), (125, y), (32, y)])
        torso = segment(original, [(left, y - 2), (right, y - 2), (right, hip + 3), (left, hip + 3)])
        parts[d] = head, torso
    return parts


def point(p):
    return tuple(round(x * SCALE) for x in p)


def line(canvas, a, b, width, color):
    cv2.line(canvas, point(a), point(b), (*color, 255), max(1, round(width * SCALE) - 1))


def disk(canvas, p, w, h, color):
    cv2.ellipse(canvas, point(p), point((w, h)), 0, 0, 360, (*color, 255), -1)


def place(canvas, part, pivot, dest, angle):
    matrix = cv2.getRotationMatrix2D(pivot, -angle, SCALE)
    matrix[:, 2] += np.subtract(point(dest), pivot)
    layer = cv2.warpAffine(part, matrix, (SIZE, SIZE), flags=cv2.INTER_NEAREST)
    cv2.copyTo(layer, layer[:, :, 3], canvas)


def tailoring(canvas, a, b, width, near, sleeve=False):
    dx, dy = b[0] - a[0], b[1] - a[1]
    length = max(.001, hypot(dx, dy))

    def at(t, v):
        return (a[0] + dx * t - dy * v / length, a[1] + dy * t + dx * v / length)

    base, shine = (PANTS, LIGHT) if near else (SHADE, PANTS)
    if sleeve:
        base, shine = (44, 36, 36), (61, 49, 46)
    line(canvas, a, b, width, INK)
    line(canvas, a, b, width - 2, SHADE if near else (28, 21, 22))
    line(canvas, at(.01, .8), at(.92, .8), width - 4, base)
    if length > 4:
        line(canvas, at(.04, width * .23), at(.57, width * .25), 1.6, shine)
        line(canvas, at(.71, width * .26), at(.92, -width * .14), 1.5, SHADE)
        line(canvas, at(.84, width * .2), at(.93, -.3), 1, shine)
    if sleeve:
        line(canvas, at(.93, -4.4), at(.93, 4.4), 2.6, INK)
        line(canvas, at(.87, -2.2), at(.87, 3.6), 1.5, shine)
    else:
        line(canvas, at(.76, -6.6), at(.81, 6.6), 3.8, SHADE)
        line(canvas, at(.62, -4), at(.81, 5.2), 2.6, base)
        line(canvas, at(.76, 4.4), at(.68, -1), 1.1, shine)


def sole_depth(forward, roll):
    angle = radians(roll * forward)
    toe = 7.5 * forward
    outsole = 4.5 * cos(angle) + max(-5 * sin(angle), (toe + 4.5) * sin(angle)) + 2.7
    upper = .8 * cos(angle) + max(-sin(angle), toe * sin(angle)) + 7.5 - 1.1 * forward
    return max(outsole, upper)


def boot(canvas, anchor, forward, depth, step, near):
    angle = radians(step.roll * forward)

    def at(x, y):
        return translate((x, y), (0, 0), anchor, angle)

    toe = 7.5 * forward
    radius = 7 - 1.1 * forward
    line(canvas, at(-1, .8), at(toe, .8), radius * 2 + 1, INK)
    line(canvas, at(-1, .4), at(toe, .4), radius * 2 - 1, (49, 38, 34))
    line(canvas, at(-5, 4.5), at(toe + 4.5, 4.5), 5.4, INK)
    line(canvas, at(-5, 4.5), at(toe + 4.5, 4.5), 2.6, (60, 46, 42))
    line(canvas, at(-5, 2.3), at(toe + 4.8, 2.3), 1.4, (105, 80, 64))
    line(canvas, at(-2, -.4), at(toe + 2, -.4), 2, (76, 58, 47))
    if near:
        line(canvas, at(toe - 2, -1.3), at(toe + 2, -1.3), 1.3, (139, 108, 86))
    if depth * step.roll < -5:
        disk(canvas, at(toe, 2), 6 * abs(depth), min(6, 2 + step.roll * -.05 * depth), (36, 28, 26))


def arm(canvas, root, step, sign, forward, depth):
    upper = radians(step.shoulder)
    lower = upper + radians(step.flexion)

    def joint(origin, angle, length, outward):
        reach = sin(angle) * length
        return (origin[0] + forward * reach + sign * depth * outward,
                origin[1] + length * cos(angle) - abs(depth) * max(0, reach) * .15)

    elbow = joint(root, upper, 15, 6)
    hand = joint(elbow, lower, 14, -1 - 6 * max(0, sin(lower)) * step.flexion / 90)
    line(canvas, elbow, hand, 8.4, INK)
    line(canvas, elbow, hand, 6.5, (221, 145, 98))
    line(canvas, elbow, hand, 4.5, (250, 190, 135))
    tailoring(canvas, root, elbow, 11, True, True)
    x, y = hand
    disk(canvas, hand, 5, 5.7, INK)
    disk(canvas, hand, 4.1, 4.6, (209, 126, 81))
    disk(canvas, (x, y - 1), 3.9, 3.9, (252, 193, 137))
    line(canvas, (x - 1.8, y - 3), (x + 1, y - 3), 1.8, (255, 219, 161))
    line(canvas, (x - sign * 3, y - 1), (x - sign, y + 1), 1.2, (200, 123, 80))
    disk(canvas, (x - sign * 3, y - 1.5), 1.6, 1.7, (253, 188, 125))


def render(direction, pose):
    mirrored = direction in MIRRORS
    view = MIRRORS.get(direction, direction)
    forward, depth, waist, neck, _ = VIEWS[view]
    head, torso = costume()[view]
    angle = pose.lean * forward
    hip = (80 + depth * pose.sway * (-1 if mirrored else 1) - forward * pose.lean * .19,
           143 - pose.height)
    belt = (hip[0], hip[1] - 2)
    pivot = translate(neck, waist, belt, radians(angle))
    canvas = np.zeros((SIZE, SIZE, 4), np.uint8)
    legs, arms = [], []
    for index, step in enumerate(pose.legs):
        sign = (1 if index == 0 else -1) * (-1 if mirrored else 1)
        knee, ankle = solve_leg(pose.height, step)

        def project(p, spread):
            return (hip[0] + sign * depth * spread + forward * p[0],
                    hip[1] + p[1] + depth * p[0] * .12)

        origin = project((0, 1), 5.8)
        joint = project(knee, 6.7)
        heel = (project(ankle, 7)[0], 149.5 - step.clearance - sole_depth(forward, step.roll))
        z = -sign * forward * 18 + depth * (knee[0] + ankle[0]) * .5
        legs.append((z, index, origin, joint, heel, step))
        root = (pivot[0] + depth * sign * 10 - forward * 2, pivot[1] + 7)
        arms.append((-sign * forward * 14 + depth * 12 * sin(radians(step.shoulder)), sign, root, step))

    arms.sort()

    def draw_arm(item):
        _, sign, root, step = item
        arm(canvas, root, step, sign, forward, depth)

    draw_arm(arms[0])
    for layer, (_, _, origin, joint, heel, step) in enumerate(sorted(legs)):
        near = bool(layer)
        tailoring(canvas, origin, joint, 16.5, near)
        tailoring(canvas, joint, heel, 15.5, near)
        disk(canvas, joint, 6, 5.8, PANTS if near else SHADE)
        boot(canvas, heel, forward, depth, step, near)
    disk(canvas, hip, 10.6, 5.5, PANTS)
    place(canvas, torso, waist, belt, angle)
    draw_arm(arms[1])
    place(canvas, head, neck, tuple(round(x) + .5 for x in pivot), round(angle / 10) * 2)
    result = Image.fromarray(canvas).resize((160, 160), Image.Resampling.BOX)
    return ImageOps.mirror(result) if mirrored else result
