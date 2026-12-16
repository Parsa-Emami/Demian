from dataclasses import replace
from math import cos, pi, sin

from stride_cycle import Pose, Step, between, cycle, sample

PATHS = {
    'walk': (
        (0, 20, 0, -11), (3, 13, 0, -1), (10, -5, 0, 0), (13, -13, 0, 5),
        (16, -20, 0, 28), (18, -21, 2, 37), (22, -11, 7, 32),
        (25, 4, 7, 11), (28, 16, 5, -8), (30, 21, 3, -13), (32, 20, 0, -11)),
    'run': (
        (0, 21, 0, -6), (4, 4, 0, 0), (7, -9, 0, 5), (10, -22, 0, 31),
        (12, -28, 6, 53), (15, -29, 16, 78), (18, -22, 19, 83),
        (21, -10, 14, 63), (25, 10, 12, 27), (29, 24, 7, -5),
        (30, 24, 5, -9), (32, 21, 0, -6)),
    'sprint': (
        (0, 22, 0, -3), (3, 5, 0, 1), (6, -12, 0, 12), (8, -23, 0, 34),
        (11, -32, 10, 57), (14, -34, 18, 77), (17, -28, 20, 88),
        (20, -14, 13, 66), (23, 2, 11, 44), (26, 19, 13, 23),
        (29, 27, 10, 0), (30, 27, 7, -6), (32, 22, 0, -3)),
}

TUNING = {
    'walk': (36.2, 1.9, 2.3, 28, 21, 1.85),
    'run': (35.2, 2.3, 12, 49, 64, 1.3),
    'sprint': (34.1, 2.95, 22, 64, 78, 1.05),
}


def stride(gait, tick):
    height, rebound, pitch, swing, flex, transfer = TUNING[gait]
    angle = tick * pi / 16
    compression = cos(2 * angle - (1 if gait == 'walk' else 1.5))
    steps = []
    for offset in (0, 16):
        t = (tick + offset) % 32
        theta = (t - 1) * pi / 16
        drive = -cos(theta)
        bend = flex * (1 - .19 * cos(theta - .53))
        steps.append(Step(*sample(PATHS[gait], t), swing * drive - .34 * flex, bend))
    return Pose(height - rebound * compression, pitch + 1.65 * sin(2 * angle - .52),
                transfer * sin(angle + .25), tuple(steps))


def sequence(first, last, count):
    for i in range(count):
        t = i / (count - 1)
        yield between(first, last, t * t * (3 - 2 * t))


IDLE = cycle('idle', 0)
LOAD = Pose(29, 18, .8, (Step(13, 0, -4, -53, 31), Step(-14, 0, 19, 20, 53)))
EXTEND = Pose(37, 12, .3, (Step(13, 11, 15, -62, 40), Step(-16, 0, 38, 44, 68)))
TUCK = Pose(32, 16, 0, (Step(20, 18, 13, -49, 49), Step(-18, 11, 68, 53, 78)))
FLOAT = Pose(31, 10, -.8, (Step(15, 15, 1, -25, 43), Step(-13, 14, 47, 36, 55)))
REACH = Pose(36, 4, .2, (Step(14, 0, -9, -41, 17), Step(-8, 2, 17, 23, 22)))
ABSORB = Pose(26, 23, 1.4, (Step(14, 0, 0, -27, 39), Step(-9, 0, 6, 33, 35)))


def actions():
    return {
        'takeoff': [*sequence(LOAD, EXTEND, 4), *list(sequence(EXTEND, TUCK, 3))[1:]],
        'jump': list(sequence(TUCK, FLOAT, 8)),
        'fall': list(sequence(FLOAT, REACH, 8)),
        'land': [*sequence(REACH, ABSORB, 3), *list(sequence(ABSORB, IDLE, 6))[1:]],
        'hard-landing': [*sequence(REACH, replace(ABSORB, height=22, lean=29), 4),
                         *list(sequence(replace(ABSORB, height=22, lean=29), IDLE, 5))[1:]],
        'turn': [*sequence(stride('walk', 0), LOAD, 3),
                 *list(sequence(LOAD, stride('walk', 2), 4))[1:]],
    }
