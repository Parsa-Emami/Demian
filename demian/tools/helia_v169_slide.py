from math import atan2, cos, hypot, pi, radians, sin, sqrt

import cv2
import numpy as np
from PIL import Image, ImageOps

from helia_motion_art import box, offset


HIP = (46, 65)
NECK = (52, 46)
ANKLE = (59, 84)
KNEE = (55, 73)
REAR_KNEE = (41, 75)
REAR_ANKLE = (29, 80)
GROUND = 90


def segment(image, vertices):
    layer = np.array(image)
    mask = np.zeros(layer.shape[:2], dtype=np.uint8)
    cv2.fillPoly(mask, [np.array(vertices, np.int32)], 1)
    layer[mask == 0] = 0
    return layer


def angle(a, b):
    return atan2(b[1] - a[1], b[0] - a[0])


def translate(point, start, end, turn):
    x, y = point[0] - start[0], point[1] - start[1]
    return end[0] + x * cos(turn) - y * sin(turn), end[1] + y * cos(turn) + x * sin(turn)


def rotate(layer, pivot, destination, turn):
    matrix = cv2.getRotationMatrix2D(pivot, -turn * 180 / pi, 1)
    matrix[:, 2] += np.subtract(destination, pivot)
    return Image.fromarray(cv2.warpAffine(layer, matrix, (96, 96), flags=cv2.INTER_NEAREST))


def bend(root, end, proximal, distal):
    dx, dy = np.subtract(end, root)
    distance = hypot(dx, dy)
    if distance > proximal + distal + 1e-6 or distance < abs(proximal - distal):
        raise ValueError(f'Unreachable leg target {root} to {end}')
    along = (proximal ** 2 - distal ** 2 + distance ** 2) / (2 * distance)
    arc = sqrt(max(0, proximal ** 2 - along ** 2))
    return (root[0] + (along * dx + arc * dy) / distance,
            root[1] + (along * dy - arc * dx) / distance)


class RunnerSlide:
    def __init__(self, contact, slide, facing):
        self.west = facing == 'w'
        s = slide
        self.fold = segment(s, [(30,78), (38,70), (47,77), (49,84), (43,91), (22,91), (23,79)])
        self.palm = segment(s, [(50,68), (55,68), (55,85), (61,87), (61,90), (50,90)])
        src = ImageOps.mirror(contact) if self.west else contact
        self.head = segment(src, [(28, 14), (76, 14), (76, 46), (56, 46), (53, 44), (50, 44), (48, 46), (29, 46)])
        self.body = segment(src, [(44, 47), (50, 45), (54, 45), (57, 55), (52, 61), (52, 67),
                                  (41, 68), (42, 58), (44, 54)])
        self.arm = segment(src, [(44, 48), (48, 49), (46, 53), (42, 56), (39, 65), (31, 65), (31, 48)])
        self.fist = segment(src, [(54, 52), (59, 55), (67, 47), (72, 48), (72, 63), (56, 63), (52, 57)])
        self.thigh = segment(src, [(42, 60), (50, 61), (59, 71), (59, 75), (51, 77), (40, 69)])
        self.shin = segment(src, [(51, 70), (57, 69), (65, 81), (55, 85), (50, 76)])
        self.boot = segment(src, [(55, 84), (63, 79), (73, 79), (73, 92), (54, 92)])
        self.back = segment(src, [(41, 60), (50, 65), (43, 78), (35, 74)])
        self.calf = segment(src, [(28, 77), (39, 69), (44, 75), (30, 85)])
        self.shoe = segment(src, [(20, 75), (28, 75), (32, 85), (31, 91), (20, 91)])

    def pose(self, hip, lean, reach, heel, sweep, rear):
        result = Image.new('RGBA', (96, 96))
        pitch = radians(lean)
        def place(layer, root, end, turn):
            result.alpha_composite(rotate(layer, root, end, turn))

        def leg(a, b, knee, foot, target):
            joint = bend(hip, target, hypot(*np.subtract(knee, HIP)), hypot(*np.subtract(foot, knee)))
            place(a, HIP, hip, angle(hip, joint) - angle(HIP, knee))
            place(b, knee, joint, angle(joint, target) - angle(knee, foot))

        turn = radians(heel)
        shoe = rotate(self.boot, ANKLE, ANKLE, turn)
        front = (hip[0] + reach, ANKLE[1] + GROUND - box(shoe)[3])
        if lean >= 34:
            place(self.fold, (39, 78), (hip[0]-2,78), 0)
        else:
            back = (hip[0] + rear[0], rear[1])
            leg(self.back, self.calf, REAR_KNEE, REAR_ANKLE, back)
            place(self.shoe, REAR_ANKLE, back, radians(rear[2]))
        shoulder = translate((53, 54), HIP, hip, pitch)
        if lean < 34:
            place(self.fist, (53, 54), shoulder, radians(sweep))
        else:
            arm = translate((44, 52), HIP, hip, pitch)
            place(self.arm, (45, 50), arm, radians(sweep-28))
        place(self.body, HIP, hip, pitch)
        leg(self.thigh, self.shin, KNEE, ANKLE, front)
        place(self.boot, ANKLE, front, turn)
        arm = translate((44, 52), HIP, hip, pitch)
        if lean >= 34:
            place(self.palm, (52, 89), (hip[0] + 11, 89), 0)
        else:
            place(self.arm, (45, 51), arm, radians(-lean * .64))
        neck = tuple(round(q) for q in translate(NECK, HIP, hip, pitch))
        place(self.head, NECK, neck, 0)
        result = offset(result, 0, GROUND - box(result)[3])
        return ImageOps.mirror(result) if self.west else result


SLIDE = (
    ((39, 79), 38, 18, -10, 58, None),
    ((38, 79), 40, 20, -14, 60, None),
    ((38, 79), 45, 22, -20, 63, None),
    ((38, 80), 49, 23, -25, 65, None),
    ((38, 80), 51, 23, -28, 66, None),
    ((38, 80), 48, 23, -25, 64, None),
    ((38, 79), 44, 22, -22, 60, None),
    ((39, 79), 40, 20, -16, 58, None),
)

RISE = (
    ((40, 78), 35, 18, -18, 55, None),
    ((40, 77), 34, 17, -12, 50, None),
    ((42, 76), 28, 14, -7, 41, (-11, 84, 42)),
    ((43, 74), 22, 12, -5, 34, (-13, 83, 38)),
    ((44, 72), 18, 11, -3, 27, (-15, 82, 28)),
    ((45, 70), 13, 11, -2, 20, (-16, 81, 20)),
    ((46, 68), 8, 12, -1, 13, (-17, 80, 12)),
    ((46, 66), 4, 13, 0, 6, (-17, 80, 6)),
)
