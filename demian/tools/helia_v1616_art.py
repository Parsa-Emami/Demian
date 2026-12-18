from functools import lru_cache
from math import hypot, radians, sin
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps

from build_helia_v16 import clean_raster
from build_helia_v16_rebuild import MIRRORS
from helia_v1610_motion import SIZE, VIEWS, boot, disk, line, point, sole_depth, translate
from helia_v1615_art import SHEET, blend, finish
from helia_v1616_motion import arm, leg

TURNAROUND = Path(__file__).resolve().parents[1] / 'sources/helia-v1616/turnaround.webp'
INK = (14, 11, 16)
SHADE = (26, 22, 27)
BASE = (42, 36, 40)
RIM = (74, 61, 58)
SKIN = (255, 180, 118)
BRONZE = (177, 86, 51)
SILVER = (221, 193, 159)
VIEWSHEET = {'s': (0, .51), 'se': (1, .53), 'e': (2, .5), 'ne': (3, .48),
             'n': (4, .5), 'joy': (5, .53)}


@lru_cache(maxsize=64)
def head(view, cell):
    slot, pin = VIEWSHEET[view]
    x, y = slot % 3 * 192, slot // 3 * 160
    with Image.open(TURNAROUND) as source:
        face = source.crop((x, y, x + 192, y + 160)).convert('RGBA')
    size = round(47 * cell / 160), round(39 * cell / 160)
    return face.resize(size, Image.Resampling.LANCZOS), round(pin * size[0])


def polygon(canvas, color, *vertices):
    cv2.fillPoly(canvas, [np.array([point(v) for v in vertices], np.int32)], (*color, 255))


def fabric(canvas, root, hinge, end, near, sleeve=False):
    width = 10.2 if sleeve else 15.6
    base = BASE if near else (32, 27, 33)
    rim = RIM if near else (50, 42, 43)
    a, b = blend(root, hinge, .68), blend(hinge, end, .30)
    path = [root, *[blend(blend(a, hinge, t), blend(hinge, b, t), t)
                    for t in (0, .25, .5, .75, 1)], end]
    for margin, color in ((0, INK), (2, SHADE), (4, base)):
        for i, (start, stop) in enumerate(zip(path, path[1:])):
            taper = (1.3 if sleeve else .6) if i >= 4 else 0
            line(canvas, start, stop, width - margin - taper, color)
    for lower, (start, stop) in enumerate(((root, hinge), (hinge, end))):
        dx, dy = stop[0] - start[0], stop[1] - start[1]
        length = hypot(dx, dy)
        if length < 4:
            continue

        def at(t, across):
            offset = across * width / length
            return start[0] + t * dx - dy * offset, start[1] + t * dy + dx * offset

        polygon(canvas, rim, at(.04, .22), at(.23, .30), at(.73, .13), at(.31, .19))
        polygon(canvas, SHADE, at(.17, -.29), at(.82, -.07), at(.94, -.26))
        polygon(canvas, INK, at(.67, .27), at(.86, -.24), at(.84, -.03))
        line(canvas, at(.68, .21), at(.81, -.07), 1.1, rim)
        if lower:
            line(canvas, at(.93, -.34), at(.96, .34), 3.2, INK)
            line(canvas, at(.86, -.32), at(.89, .32), 1.9, rim)
            line(canvas, at(.89, -.03), at(.92, .30), 1.4, base)


def sleeve(canvas, layer):
    z, sign, shoulder, elbow, hand = layer
    near = z >= 0
    cuff = blend(elbow, hand, .75)
    line(canvas, cuff, hand, 6.8, INK)
    line(canvas, cuff, hand, 4.7, SKIN if near else BRONZE)
    fabric(canvas, shoulder, elbow, cuff, near, True)
    x, y = hand
    disk(canvas, hand, 4.6, 4.9, INK)
    disk(canvas, hand, 3.7, 4, BRONZE)
    disk(canvas, (x, y - .8), 3.5, 3.1, SKIN if near else (235, 149, 90))
    line(canvas, (x - 1.8, y - 2.5), (x + .8, y - 2.5), 1.4, (255, 212, 151))
    line(canvas, (x - sign * 2.6, y - 1), (x - sign * .5, y + .5), 1.3, BRONZE)
    disk(canvas, (x - sign * 2.7, y - 1.3), 1.4, 1.6, SKIN)


def henley(canvas, belt, neck, angle, forward, depth):
    def at(x, y):
        return translate((x, y), (0, 0), belt, radians(angle))

    w = 11.7 - 2.1 * forward
    disk(canvas, at(0, 3), w, 6.5, SHADE)
    for inset, color in ((0, INK), (1.5, BASE)):
        r = w - inset
        polygon(canvas, color, at(-r, 1), at(-r + 1, -8), at(-r - 1, -18), at(-r + 2, -24),
                at(0, -26), at(r, -23), at(r + 2, -14), at(r - 1, -6), at(r, 1))
    polygon(canvas, SHADE, at(-w, -20), at(-2, -5), at(w - 3, -9), at(w - 1, -3), at(-w, -1))
    line(canvas, at(-w + 1, -19), at(-w + 2, -12), 1.3, RIM)
    line(canvas, at(-w + 2, -4), at(4, -7), 1, (59, 49, 49))
    line(canvas, at(0, -22), neck, 11, INK)
    if depth > 0:
        front = forward * 6
        line(canvas, at(front * .4, -22), neck, 8, BRONZE)
        polygon(canvas, SKIN, at(front - 6, -24), at(front + 4, -24), at(front + .6, -18))
        line(canvas, at(front, -18), at(front, -11), 2.5, INK)
        for y in (-16, -12):
            disk(canvas, at(front, y), .65, .65, (152, 124, 99))
        for dx in (-6, 4):
            line(canvas, at(front + dx, -23), at(front, -20), 1.3, INK)
        disk(canvas, at(front, -19.5), 1.9, 2.1, INK)
        disk(canvas, at(front, -19.5), 1, 1.3, SILVER)
    line(canvas, at(-w + 1, -.4), at(w - 1, -.4), 4.9, INK)
    line(canvas, at(-w + 1, -1.9), at(w - 1, -1.9), 1.2, RIM)
    for x in (-w + 3, w - 3):
        line(canvas, at(x, -2.6), at(x, 1.5), 2, BASE)
    if depth > 0:
        x = forward * 6
        line(canvas, at(x - 2.4, -.4), at(x + 2.4, -.4), 4.1, SILVER)
        line(canvas, at(x - 1.8, -.4), at(x + 1.8, -.4), 2.3, INK)


@lru_cache(maxsize=2200)
def body(direction, pose):
    view = MIRRORS.get(direction, direction)
    forward, depth = VIEWS[view][:2]
    side = -1 if direction in MIRRORS else 1
    angle = pose.lean * forward
    hip = (80 + depth * side * pose.sway - .2 * angle, 149.5 - sole_depth(1, 0) - pose.height)
    belt = hip[0], hip[1] - 2
    neck = translate((forward * 1.8, -26), (0, 0), belt, radians(angle))
    canvas = np.zeros((SIZE, SIZE, 4), np.uint8)
    legs, arms = [], []
    for sign, step in zip((side, -side), pose.legs, strict=True):
        knee, ankle = leg(pose.height, step)
        root = hip[0] + sign * depth * 5.2, hip[1]
        heel = (hip[0] + sign * depth * 7.3 + forward * ankle[0],
                149.5 - step.clearance - sole_depth(forward, step.roll))
        joint = (hip[0] + sign * depth * 6.1 + forward * knee[0],
                 hip[1] + knee[1] + (heel[1] - hip[1] - ankle[1]) * .5 + depth * knee[0] * .10)
        tuck = min(1, max(0, (27 - pose.height) / 14)) * min(1, max(0, -step.reach / 10))
        if tuck:
            joint = blend(joint, (hip[0] - forward * 5 + sign * depth * 10, hip[1] + 4), tuck)
        legs.append((-sign * forward * 32 + depth * ankle[0], root, joint, heel, step))
        elbow, wrist = arm(step)
        drive = sin(radians(step.shoulder))
        spread = min(1, max(0, (step.shoulder - 43) / 46))
        shoulder = neck[0] + depth * sign * 9.5 + forward * (2.9 * drive - 2), neck[1] + 6.7
        out = max(0, sin(radians(step.shoulder + step.flexion)))
        joint = (shoulder[0] + forward * elbow[0] + depth * sign * (4.3 + 7 * spread),
                 shoulder[1] + elbow[1] - depth * elbow[0] * .11)
        hand = (shoulder[0] + forward * wrist[0] + depth * sign * (3 - 5 * out + 18 * spread),
                shoulder[1] + wrist[1] - depth * wrist[0] * .14)
        arms.append((-sign * forward * 32 + depth * 16, sign, shoulder, joint, hand))

    for layer in arms:
        if layer[0] < 0:
            sleeve(canvas, layer)
    for z, root, joint, heel, step in sorted(legs):
        near = z >= 0 or not forward
        fabric(canvas, root, joint, heel, near)
        boot(canvas, heel, forward, depth, step, near)
    henley(canvas, belt, neck, angle, forward, depth)
    for layer in arms:
        if layer[0] >= 0:
            sleeve(canvas, layer)
    foreground = None
    for layer in arms:
        if layer[0] >= 0 and layer[-1][1] < neck[1] + 2:
            overlay = np.zeros_like(canvas)
            sleeve(overlay, layer)
            foreground = Image.fromarray(overlay)
    return Image.fromarray(canvas), neck, foreground


def project(direction, pose, cell, palette, airborne=False, runner=False, joy=False):
    image, neck, foreground = body(direction, pose)
    result = clean_raster(image, cell)
    view = 'se' if runner else MIRRORS.get(direction, direction)
    if joy and view in ('s', 'se', 'e'):
        view = 'joy'
    face, pin = head(view, cell)
    x = round(neck[0] * cell / 160) - pin
    y = round((neck[1] + .7) * cell / 160) - face.height
    result.alpha_composite(face, (x, y))
    if foreground is not None:
        result.alpha_composite(clean_raster(foreground, cell))
    lift = 0 if airborne else round(min(step.clearance for step in pose.legs) * cell / 160)
    frame = finish(result, palette, lift)
    return ImageOps.mirror(frame) if direction in MIRRORS else frame
