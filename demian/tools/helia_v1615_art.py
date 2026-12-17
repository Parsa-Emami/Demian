from functools import lru_cache
from math import hypot, radians, sin
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps

from build_helia_v16 import breath, clean_raster
from build_helia_v16_rebuild import MIRRORS
from helia_motion_art import grounded
from helia_v1610_motion import SIZE, VIEWS, boot, disk, line, point, sole_depth, translate
from helia_v1612_motion import VIEWS_ON_SHEET
from helia_v1614_motion import body as action_body
from helia_v1615_motion import arm, leg

SHEET = Path(__file__).resolve().parents[1] / 'sources/helia-v1615/helia.webp'
INK = (15, 12, 16)
SHADOW = (25, 21, 25)
CLOTH = (39, 33, 36)
RIDGE = (55, 46, 47)
PINS = {'s': (621, 488), 'se': (847, 488), 'e': (1071, 488), 'n': (1304, 484)}


@lru_cache(maxsize=1)
def sheet():
    with Image.open(SHEET) as image:
        return np.array(image.convert('RGB'))


def sprite(rect):
    x, y, right, bottom = rect
    rgb = sheet()[y:bottom, x:right]
    light = ((rgb[:, :, 1] > 181) & (rgb[:, :, 2] > 163)).astype(np.uint8)
    _, labels = cv2.connectedComponents(light)
    outside = np.unique(np.concatenate((labels[0], labels[-1], labels[:, 0], labels[:, -1])))
    alpha = np.where(np.isin(labels, outside[outside > 0]), 0, 255).astype(np.uint8)
    return Image.fromarray(np.dstack((rgb, alpha)))


@lru_cache(maxsize=64)
def head(view, cell):
    key = 'n' if view == 'ne' else view
    x, y, right, bottom, pin = VIEWS_ON_SHEET[key]
    image = sprite((x, y, right, bottom))
    scale = .31 * cell / 160
    w, h = round(image.width * scale), round(image.height * scale)
    image = image.resize((w, h), Image.Resampling.LANCZOS)
    anchor = round((pin - x) * scale)
    if key in ('se', 'e'):
        image, anchor = ImageOps.mirror(image), w - anchor
    if view == 'ne':
        anchor += round(4 * cell / 160)
    return image, anchor


@lru_cache(maxsize=5)
def shirt(view):
    key = 'n' if view == 'ne' else view
    x, y = PINS[key]
    width = 30 if key == 'e' else 36
    cloth = sprite((x - width, y - 88, x + width, y + 8))
    if key in ('e', 'se'):
        cloth = ImageOps.mirror(cloth)
    return np.asarray(cloth), (width, 88)


def blend(a, b, t):
    return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t


def fabric(canvas, joints, near, sleeve=False):
    root, hinge, end = joints
    width = 10.4 if sleeve else 16.2
    outline, dark, base, edge = (INK, SHADOW, CLOTH, RIDGE) if near else (INK, (21, 17, 21), SHADOW, (40, 33, 36))
    a, b = blend(root, hinge, .68), blend(hinge, end, .32)
    curve = [blend(blend(a, hinge, t), blend(hinge, b, t), t) for t in (0, .25, .5, .75, 1)]
    if sleeve and near:
        base, edge = (43, 36, 40), (66, 53, 52)
    path = [root, *curve, end]
    for margin, color in ((0, outline), (2, dark), (4, base)):
        for i, (start, finish) in enumerate(zip(path, path[1:])):
            taper = (1.2 if sleeve else .6) if i >= 4 else 0
            line(canvas, start, finish, width - margin - taper, color)
    for i, (start, finish) in enumerate(((root, hinge), (hinge, end))):
        dx, dy = finish[0] - start[0], finish[1] - start[1]
        length = hypot(dx, dy)
        if length < 5:
            continue

        def at(t, inset):
            shift = width * inset / length
            return start[0] + t * dx - dy * shift, start[1] + t * dy + dx * shift

        line(canvas, at(.12, .21), at(.61, .25), 1.35, edge)
        line(canvas, at(.25, -.23), at(.65, -.16), 1.6, dark)
        line(canvas, at(.64, .3), at(.86, -.16), 1.5, dark)
        line(canvas, at(.64, .21), at(.76, -.07), 1, edge)
        if i:
            line(canvas, at(.87, -.32), at(.92, .32), 2.6, outline)
            line(canvas, at(.80, -.26), at(.86, .20), 1.2, edge)


def sleeve(canvas, layer):
    _, sign, shoulder, elbow, hand = layer
    cuff = blend(elbow, hand, .78)
    fabric(canvas, (shoulder, elbow, cuff), True, True)
    x, y = hand
    disk(canvas, hand, 4.5, 5, INK)
    disk(canvas, hand, 3.7, 4.1, (206, 117, 74))
    disk(canvas, (x, y - .7), 3.4, 3.2, (250, 172, 107))
    line(canvas, (x - 1.8, y - 2.4), (x + 1, y - 2.4), 1.4, (255, 205, 147))
    line(canvas, (x - sign * 3, y - 1), (x - sign * .5, y + .4), 1.4, (186, 95, 53))
    disk(canvas, (x - sign * 2.7, y - 1.4), 1.4, 1.6, (255, 184, 117))


@lru_cache(maxsize=1800)
def body(direction, pose, runner):
    mirror = direction in MIRRORS
    view = MIRRORS.get(direction, direction)
    forward, depth = VIEWS[view][:2]
    angle = pose.lean * forward
    side = -1 if mirror else 1
    hip = (80 + depth * side * pose.sway - .19 * angle, 149.5 - sole_depth(1, 0) - pose.height)
    belt = hip[0], hip[1] - 2
    neck = translate((2 * forward, -27.8 if runner else -24.6), (0, 0), belt, radians(angle))
    canvas = np.zeros((SIZE, SIZE, 4), np.uint8)
    legs, arms = [], []
    for sign, step in zip((side, -side), pose.legs, strict=True):
        knee, ankle = leg(pose.height, step)
        root = hip[0] + sign * depth * 5.5, hip[1]
        heel = (hip[0] + sign * depth * 7.5 + forward * ankle[0],
                149.5 - step.clearance - sole_depth(forward, step.roll))
        joint = (hip[0] + sign * depth * 6.5 + forward * knee[0],
                 hip[1] + knee[1] + (heel[1] - hip[1] - ankle[1]) * .5 + depth * knee[0] * .085)
        if pose.height < 26 and step.reach < 0:
            tuck = min(1, (26 - pose.height) / 14)
            joint = blend(joint, (hip[0] - 4, hip[1] + 5), tuck)
        legs.append((-sign * forward * 32 + depth * ankle[0], sign, root, joint, heel, step))
        elbow, wrist = arm(step)
        shoulder = neck[0] + depth * sign * 9.25 - forward * 2, neck[1] + 6.5
        out = max(0, sin(radians(step.shoulder + step.flexion)))
        joint = (shoulder[0] + forward * elbow[0] + depth * sign * 4.5,
                 shoulder[1] + elbow[1] - abs(depth) * elbow[0] * .10)
        hand = (shoulder[0] + forward * wrist[0] + depth * sign * (4.2 - 5 * out),
                shoulder[1] + wrist[1] - abs(depth) * wrist[0] * .11)
        arms.append((-sign * forward * 32 + depth * wrist[0], sign, shoulder, joint, hand))

    for layer in arms:
        if layer[0] < 0:
            sleeve(canvas, layer)
    for z, sign, root, joint, heel, step in sorted(legs):
        near = z >= 0 or not forward
        fabric(canvas, (root, joint, heel), near)
        boot(canvas, heel, forward, depth, step, near)
    disk(canvas, hip, 10.9, 6.5, CLOTH)
    line(canvas, belt, neck, 16.5, INK)
    line(canvas, belt, neck, 14, SHADOW)
    texture, pivot = shirt('se' if runner else view)
    matrix = cv2.getRotationMatrix2D(pivot, -angle, .67 if runner else .62)
    matrix[:, 2] += np.subtract(point(belt), pivot)
    layer = cv2.warpAffine(texture, matrix, (SIZE, SIZE), flags=cv2.INTER_LINEAR)
    cv2.copyTo(layer, layer[:, :, 3], canvas)
    x, y = belt
    line(canvas, (x - 9, y), (x + 9, y), 3.9, INK)
    line(canvas, (x - 9, y - 1), (x + 9, y - 1), 1, RIDGE)
    if depth > 0:
        x += forward * 6
        line(canvas, (x - 2.4, y), (x + 2.4, y), 3.9, (197, 174, 155))
        line(canvas, (x - 1.6, y), (x + 1.6, y), 2.2, INK)
        disk(canvas, (neck[0] + 3 * forward, neck[1] + 4.6), 1, 1.4, (203, 174, 142))
    for layer in arms:
        if layer[0] >= 0:
            sleeve(canvas, layer)
    return Image.fromarray(canvas).resize((160, 160), Image.Resampling.BOX), neck


def project(direction, pose, cell, palette, airborne=False, runner=False, *, action=False):
    image, neck = action_body(direction, pose) if action else body(direction, pose, runner)
    result = clean_raster(image, cell)
    face, pin = head('se' if runner else MIRRORS.get(direction, direction), cell)
    x = round(neck[0] * cell / 160) - pin
    y = round((neck[1] + 1.2) * cell / 160) - face.height
    result.alpha_composite(face, (x, y))
    lift = 0 if airborne else round(min(step.clearance for step in pose.legs) * cell / 160)
    frame = finish(result, palette, lift)
    return ImageOps.mirror(frame) if direction in MIRRORS else frame


def finish(result, palette, lift=0):
    pixels = np.array(result)
    pixels[pixels[:, :, 3] < 48] = 0
    if palette is not None:
        mask = pixels[:, :, 3] > 0
        _, nearest = cv2.batchDistance(pixels[mask], palette, cv2.CV_32S, normType=cv2.NORM_L2SQR, K=1)
        pixels[mask] = palette[nearest[:, 0]]
    _, labels, stats, _ = cv2.connectedComponentsWithStats((pixels[:, :, 3] > 32).astype(np.uint8))
    pixels[labels != 1 + stats[1:, cv2.CC_STAT_AREA].argmax()] = 0
    return grounded(Image.fromarray(pixels), lift)


@lru_cache(maxsize=8)
def standing(direction):
    view = MIRRORS.get(direction, direction)
    key = 'n' if view == 'ne' else view
    x, y, right, _, pin = VIEWS_ON_SHEET[key]
    pixels = np.array(sprite((x, y, right, 664)))
    foot = pixels[646 - y:]
    foot[foot[:, :, 2] > 76] = 0
    cutout = Image.fromarray(pixels)
    if key in ('e', 'se'):
        cutout = ImageOps.mirror(cutout)
    if direction in MIRRORS:
        cutout = ImageOps.mirror(cutout)
    image = Image.new('RGBA', (544, 544))
    anchor = pin - x
    if (key in ('e', 'se')) != (direction in MIRRORS):
        anchor = cutout.width - anchor
    image.paste(cutout, (272 - anchor, 511 - cutout.height))
    return image


def idle(direction, tick, cell, palette):
    lift = (0, 2, 4, 3, 1, -2, -4, -3)[tick]
    image = standing(direction)
    if lift:
        image = breath(image, lift)
    return finish(clean_raster(image, cell), palette)
