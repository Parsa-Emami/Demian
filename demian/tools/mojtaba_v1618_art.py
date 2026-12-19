from functools import lru_cache
from math import cos, radians, sin

import cv2
import numpy as np
from PIL import Image, ImageOps

from audit_playable_human_animation import ROOT
from build_helia_v16 import clean_raster
from build_helia_v16_rebuild import MIRRORS
from helia_v1610_motion import SCALE, SIZE, VIEWS, disk, line, point, sole_depth, translate
from helia_v1615_art import blend, fabric, finish
from helia_v1617_motion import arm, lower_chain

SOURCE = ROOT / 'sources/mojtaba-v1618'
SHEET = SOURCE / 'mojtaba.webp'
INK = (14, 11, 16)
EDGE = (62, 54, 53)
SKIN = (226, 150, 88)
CURLS = {
    's': ((556, 264, 664, 379), (612, 375)),
    'se': ((792, 264, 898, 379), (846, 375)),
    'e': ((1003, 265, 1112, 379), (1054, 375)),
    'n': ((1238, 264, 1345, 379), (1293, 375)),
}
WING_SHAPE = [(1300, 397), (1311, 380), (1325, 378), (1347, 361), (1351, 316), (1355, 289),
              (1360, 310), (1371, 277), (1385, 281), (1381, 299), (1404, 313), (1394, 333),
              (1422, 356), (1415, 368), (1426, 404), (1416, 394), (1426, 438), (1419, 432),
              (1419, 474), (1409, 463), (1407, 507), (1398, 522), (1384, 551), (1387, 575),
              (1371, 564), (1363, 549), (1361, 497), (1354, 488), (1346, 472), (1318, 445)]


@lru_cache(maxsize=1)
def source():
    with Image.open(SHEET) as im:
        if im.size != (1448, 1086):
            raise ValueError('Mojtaba reference size changed')
        return np.asarray(im.convert('RGB'))


def cut(rect, polygon=None, background_seeds=()):
    x, y, right, bottom = rect
    rgb = source()[y:bottom, x:right]
    light = ((rgb[:, :, 1] > 172) & (rgb[:, :, 2] > 147)).astype('uint8')
    _, labels = cv2.connectedComponents(light)
    interior = [labels[py - y, px - x] for px, py in background_seeds]
    outer = np.unique(np.concatenate((labels[0], labels[-1], labels[:, 0], labels[:, -1], interior)))
    mask = np.where(np.isin(labels, outer[outer > 0]), 0, 255).astype('uint8')
    if polygon:
        mask &= cv2.fillPoly(np.zeros_like(mask), [np.int32(polygon) - [x, y]], 255)
    return np.dstack((rgb, mask))


@lru_cache(maxsize=5)
def head(view):
    key = 'n' if view == 'ne' else view
    rect, (x, y) = CURLS[key]
    part = cut(rect)
    x, y = x - rect[0], y - rect[1]
    if view == 'e':
        part[85:, 82:, 3] = 0
    if view in ('se', 'e', 'ne'):
        part = cv2.flip(part, 1)
        x = part.shape[1] - x
    if view == 'ne':
        part = cv2.resize(part, (100, part.shape[0]), interpolation=cv2.INTER_AREA)
        x = 48
    return part, (x, y)


@lru_cache(maxsize=1)
def feathers():
    return cut((1299, 275, 1428, 577), WING_SHAPE)


def place(canvas, part, pin, dest, rotation, sx, sy):
    angle = radians(rotation)
    a, b = cos(angle), sin(angle)
    matrix = np.array([[a * sx, -b * sy, 0], [b * sx, a * sy, 0]]) * SCALE
    matrix[:, 2] = np.subtract(point(dest), matrix[:, :2] @ pin)
    h, w = part.shape[:2]
    corners = matrix @ np.array([[0, w, w, 0], [0, 0, h, h], [1, 1, 1, 1]])
    x, y = np.maximum(0, np.floor(corners.min(axis=1)).astype(int))
    u, v = np.minimum(SIZE, np.ceil(corners.max(axis=1)).astype(int))
    if u <= x or v <= y:
        return
    matrix[:, 2] -= x, y
    layer = cv2.warpAffine(part, matrix, (int(u - x), int(v - y)), flags=cv2.INTER_NEAREST)
    cv2.copyTo(layer, layer[:, :, 3], canvas[y:v, x:u])


def wings(canvas, neck, forward, depth, pose, behind):
    if (depth >= 0) != behind:
        return
    fold = min(1, max(0, (34 - pose.height) / 17))
    lift = min(1, (pose.legs[0].clearance + pose.legs[1].clearance) / 38)
    beat = 2.4 * pose.sway + 5.2 * lift
    for side in (-1, 1):
        if forward == 1 and side == 1:
            continue
        width = .30 - .04 * forward + .074 * fold * forward
        width *= 1 - forward * (.58 if side == 1 else .02)
        anchor = neck[0] - forward * (5 + 8 * fold) + side * abs(depth) * 2, neck[1] + 8 - 4 * fold
        angle = -side * (2 + beat - 4 * fold) + 10 * forward + fold * forward * 32
        place(canvas, feathers(), (2, 121), anchor, angle, side * width, .266 - .146 * fold)


def sneaker(canvas, heel, forward, step, near):
    def at(x, y):
        return translate((x, y), (0, 0), heel, radians(step.roll * forward))
    toe = 7.5 * forward
    line(canvas, at(-1, .6), at(toe, .6), 13.6 - 1.8 * forward, INK)
    line(canvas, at(-1, -.2), at(toe, .2), 10.3, (34, 30, 30) if near else (23, 19, 20))
    line(canvas, at(-5, 4.5), at(toe + 4.5, 4.5), 5.4, INK)
    line(canvas, at(-5, 4.5), at(toe + 4.5, 4.5), 3.5, (238, 210, 170) if near else (174, 147, 127))
    line(canvas, at(toe - 3, -2.6), at(toe + 1, -2), 1.4, (197, 176, 150))
    line(canvas, at(-4, 0), at(-.5, 1.9), 1.4, (130, 102, 80))


def sleeve(canvas, layer, gesture):
    z, sign, root, elbow, hand, left = layer
    near = z >= 0
    cuff = blend(root, elbow, .80)
    line(canvas, root, elbow, 9.5, INK)
    line(canvas, elbow, hand, 8.6, INK)
    line(canvas, root, elbow, 7.9, SKIN if near else (174, 101, 63))
    line(canvas, elbow, hand, 6.6, (204, 121, 71) if near else (153, 85, 55))
    line(canvas, elbow, hand, 4.9, SKIN if near else (191, 118, 72))
    line(canvas, root, cuff, 13.3, INK)
    line(canvas, root, cuff, 11.6, (35, 32, 38) if near else (23, 19, 26))
    line(canvas, (root[0] - 3, root[1]), (cuff[0] - 3, cuff[1]), 1.1, EDGE)
    x, y = hand
    if gesture == 'peace' and not left:
        for tip in [(x - 3.8, y - 9), (x + 2.5, y - 9.5)]:
            line(canvas, hand, tip, 4.3, INK)
            line(canvas, hand, tip, 2.5, SKIN)
    if gesture == 'spirit' and not left:
        for i, color in enumerate(((91, 28, 155), (187, 90, 237), (246, 165, 255))):
            disk(canvas, (x + 9, y - 2), 8 - i * 1.8, 7 - i * 1.7, color)
            line(canvas, (x + 7, y - 5), (x + 4, y - 12 + i * 2), 5 - i, color)
        for dx in (7, 12):
            line(canvas, (x + dx, y - 4), (x + dx, y - 1), 2, INK)
    if gesture == 'fire':
        for offset, size, color in [(0, 6.6, (183, 33, 62)), (-1, 5.4, (255, 108, 19)), (-1, 4.5, (255, 222, 90))]:
            disk(canvas, (x, y + offset), size, size, color)
            line(canvas, (x - 3, y), (x - 6, y - size * 1.38), size * .58, color)
    disk(canvas, hand, 4.4, 4.5, INK)
    disk(canvas, hand, 3.5, 3.55, SKIN if near else (183, 106, 65))
    line(canvas, (x - sign * 2.8, y - 1), (x, y + 1), 1.25, (145, 83, 58))
    line(canvas, (x - 1.8, y - 2.3), (x + .85, y - 2.2), 1.2, (255, 196, 128))
    if left:
        wrist = blend(elbow, hand, .67)
        disk(canvas, wrist, 4.35, 3.65, (9, 8, 13))
        disk(canvas, wrist, 2.35, 2.35, (137, 130, 123))
        disk(canvas, wrist, 1.45, 1.45, (39, 38, 42))
        disk(canvas, (wrist[0] - .8, wrist[1] - .75), .55, .55, (245, 227, 188))


@lru_cache(maxsize=2900)
def draw(direction, pose, gesture):
    side = -1 if direction in MIRRORS else 1
    view = MIRRORS.get(direction, direction)
    forward, depth = VIEWS[view][:2]
    angle = pose.lean * forward
    hip = (80 + depth * side * pose.sway - .19 * angle, 149.5 - sole_depth(1, 0) - pose.height)
    belt = hip[0], hip[1] - 2
    neck = translate((forward * 2, -30.5), (0, 0), belt, radians(angle))
    canvas = np.zeros((SIZE, SIZE, 4), np.uint8)
    wings(canvas, neck, forward, depth, pose, True)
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
        legs.append((-sign * forward * 32 + depth * ankle[0], root, joint, heel, step))
        elbow, wrist = arm(step)
        lift = max(0, min(1, (step.shoulder - 43) / 34))
        advance = 3.4 * sin(radians(step.shoulder))
        shoulder = neck[0] + depth * sign * 10 + forward * (advance - 2), neck[1] + 7
        out = max(0, sin(radians(step.shoulder + step.flexion)))
        joint = (shoulder[0] + forward * elbow[0] + depth * sign * (4.5 + 6 * lift),
                 shoulder[1] + elbow[1] - abs(depth) * elbow[0] * .1)
        hand = (shoulder[0] + forward * wrist[0] + depth * sign * (4.2 - 5 * out + 18 * lift),
                shoulder[1] + wrist[1] - abs(depth) * wrist[0] * .11)
        if gesture == 'pockets':
            joint = neck[0] + depth * sign * 17 - forward * 4, neck[1] + 20
            hand = hip[0] + depth * sign * 11 + forward * 3, hip[1] - 1
        if gesture in ('raise', 'peace') and index == 1:
            salute = shoulder[0] - depth * 12 + forward * 12, shoulder[1] - 9
            amount = 1 if gesture == 'peace' else .5
            joint = blend(joint, salute, amount)
            hand = blend(hand, (salute[0] - depth * 9 + forward * 7, salute[1] - 12), amount)
        arms.append((-sign * forward * 32 + depth * wrist[0], sign, shoulder, joint, hand, index == 0))
    for layer in arms:
        if layer[0] < 0:
            sleeve(canvas, layer, gesture)
    for z, root, joint, heel, step in sorted(legs):
        near = z >= 0 or not forward
        fabric(canvas, (root, joint, heel), near)
        sneaker(canvas, heel, forward, step, near)
    disk(canvas, hip, 12.5, 7, INK)
    line(canvas, belt, neck, 22.2, INK)
    disk(canvas, neck, 7, 7.4, (161, 89, 49))
    shoulder = blend(neck, belt, .28)
    line(canvas, shoulder, belt, 25.7, INK)
    line(canvas, shoulder, belt, 23.8, (30, 27, 33))
    line(canvas, shoulder, blend(shoulder, belt, .68), 22, (36, 33, 39))
    for i in (0, 4):
        x, y = belt
        line(canvas, (x - 9, y - i), (x - 2, y + 2 - i), 1.3, (55, 48, 47))
        line(canvas, (x - 2, y + 2 - i), (x + 8, y - i), 1.2, (21, 17, 22))
    for layer in arms:
        if layer[0] >= 0:
            sleeve(canvas, layer, gesture)
    wings(canvas, neck, forward, depth, pose, False)
    part, pin = head(view)
    place(canvas, part, pin, neck, 0, .357, .357)
    return Image.fromarray(canvas).resize((160, 160), Image.Resampling.BOX)


@lru_cache(maxsize=1)
def swatches():
    image = Image.fromarray(source()[268:665, 495:1428]).quantize(208)
    colors = [INK, EDGE, SKIN, (23, 19, 26), (35, 32, 38), (238, 210, 170), (55, 48, 47),
              (187, 90, 237), (246, 165, 255), (91, 28, 155), (30, 27, 33), (36, 33, 39)]
    image.putpalette(image.getpalette()[:624] + [v for color in colors for v in color])
    return image


def project(direction, pose, cell, airborne=False, gesture='', *, runner=False):
    source = ImageOps.expand(draw(direction, pose, gesture), border=0 if runner else 4)
    lift = 0 if airborne else round(min(step.clearance for step in pose.legs) * cell / 160)
    frame = finish(clean_raster(source, cell), None, lift)
    if cell <= 128:
        indexed = frame.convert('RGB').quantize(palette=swatches(), dither=Image.Dither.NONE)
        alpha = frame.getchannel('A').point([round(i / 51) * 51 for i in range(256)])
        frame = indexed.convert('RGBA')
        frame.putalpha(alpha)
        frame.paste((0, 0, 0, 0), mask=alpha.point([255] + [0] * 255))
    return ImageOps.mirror(frame) if direction in MIRRORS else frame


def lobby_preview():
    x, y = 491, 263
    layer = cut((x, y, 736, 670), background_seeds=((613, 605),))
    soles = [
        [(561, 624), (605, 624), (607, 652), (605, 654), (590, 657), (576, 662), (568, 663),
         (548, 663), (540, 660), (538, 656), (538, 650), (543, 644), (559, 637)],
        [(631, 624), (674, 624), (675, 636), (682, 646), (683, 657), (681, 661), (673, 664),
         (657, 664), (646, 663), (633, 654)],
    ]
    feet = cv2.fillPoly(np.zeros(layer.shape[:2], np.uint8), [np.int32(row) - [x, y] for row in soles], 255)
    layer[625 - y:, :, 3] = feet[625 - y:]
    _, labels, stats, _ = cv2.connectedComponentsWithStats((layer[:, :, 3] > 32).astype(np.uint8))
    layer[labels != 1 + stats[1:, cv2.CC_STAT_AREA].argmax()] = 0
    panel = Image.new('RGBA', (448, 448))
    panel.paste(Image.fromarray(layer), (101, 14))
    return panel.resize((224, 224), Image.Resampling.LANCZOS)
