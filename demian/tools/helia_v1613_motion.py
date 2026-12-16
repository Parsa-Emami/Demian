from dataclasses import replace
from functools import lru_cache
from math import cos, pi, radians, sin, sqrt

from helia_v1611_motion import IDLE, sequence, stride as cycle
from stride_cycle import Pose, Step, between


SUPPORT = {
    'walk': (16, 3.4, 23.74, .986),
    'run': (10, 6, 24.6, .918),
    'sprint': (8, 6.4, 23.9, 1),
}
WEIGHT = {
    'walk': (35.6, 1.95, 4.8, 23, 27, 2.5),
    'run': (34.6, 2.35, 14.2, 43, 59, 1.85),
    'sprint': (33.75, 2.75, 23.0, 57, 76, 1.35),
}


@lru_cache(maxsize=96)
def stride(gait, tick):
    tick %= 32
    end, length, plant, grip = SUPPORT[gait]
    hip, drop, pitch, swing, flex, transfer = WEIGHT[gait]
    rate = length * 160 * .7 / (3.75 * 32)
    phase = (tick % 16) * pi / 8
    load = cos(phase - .98)
    height = hip - drop * load - .26 * cos(2 * phase - 1.2)
    lean = pitch + 2.2 * sin(phase - .45)
    sway = transfer * sin((tick + 2) * pi / 16)
    steps = []
    for offset in (0, 16):
        t = (tick + offset) % 32
        base = cycle(gait, t).legs[0]
        anchor = min(t, end) if t < (32 + end) / 2 else 0
        distance = min(abs(t - anchor), 32 - abs(t - anchor))
        weight = .5 + .5 * cos(pi * min(1, distance / 5))
        rest = cycle(gait, anchor).legs[0]
        target = plant - rate * grip * anchor + .19 * (lean - pitch + 2.2 * sin(.45))
        x = base.reach + weight * (target - rest.reach)
        y = height - base.clearance - 8 * sin(radians(max(0, base.roll)))
        limit = sqrt(41.85 ** 2 - y ** 2)
        shoulder = (t - 1.55) * pi / 16
        steps.append(replace(base, reach=max(-limit, min(limit, x)),
                             shoulder=-swing * cos(shoulder) - .43 * flex,
                             flexion=flex * (1 - .23 * cos(shoulder - .54))))
    return Pose(height, lean, sway, tuple(steps))


LOAD = Pose(28, 24, 1.1, (Step(12, 0, -4, -59, 31), Step(-15, 0, 18, 8, 55)))
EXTEND = Pose(37, 19, .45, (Step(16, 14, 18, -71, 48), Step(-18, 0, 47, 34, 70)))
DRIVE = Pose(32, 24, .1, (Step(23, 19, 16, -76, 57), Step(-24, 10, 73, 29, 82)))
APEX = Pose(30, 19, -.7, (Step(20, 16, -6, -59, 52), Step(-18, 18, 74, 18, 69)))
REACH = Pose(35, 9, .4, (Step(18, 0, -12, -43, 28), Step(-15, 5, 26, 14, 42)))
ABSORB = Pose(25, 26, 1.55, (Step(14, 0, -2, -32, 41), Step(-11, 0, 14, 28, 41)))
BRACE = Pose(21, 32, 1.85, (Step(16, 0, 0, -22, 40), Step(-12, 0, 16, 32, 34)))


def join(a, b, c, first, second):
    return [*sequence(a, b, first), *list(sequence(b, c, second))[1:]]


def routes():
    clips = {g: [stride(g, i) for i in range(32)] for g in SUPPORT}
    clips.update({
        'takeoff': join(LOAD, EXTEND, DRIVE, 4, 3),
        'jump': list(sequence(DRIVE, APEX, 8)),
        'fall': [between(APEX, REACH, (i / 7) ** 1.45) for i in range(8)],
        'land': join(REACH, ABSORB, IDLE, 3, 6),
        'hard-landing': join(REACH, BRACE, IDLE, 4, 5),
        'turn': join(stride('walk', 0), LOAD, stride('walk', 2), 3, 4),
        'dash': [*[replace(stride('sprint', i * 2), lean=v) for i, v in enumerate((26, 29, 28, 25))],
                 *clips['sprint'][8::2]],
    })
    for gait in SUPPORT:
        clips['land-' + gait] = [*clips['land'][:2], *sequence(ABSORB, clips[gait][0], 5)]
    for index, suffix in ((0, ''), (16, '-b')):
        walk, run, sprint = (clips[gait][index] for gait in SUPPORT)
        settle = list(sequence(IDLE, walk, 6))
        drive = list(sequence(walk, run, 6))
        extend = list(sequence(run, sprint, 6))
        accelerate = [*settle[:3], settle[4], drive[2], run]
        burst = [*accelerate, extend[3], sprint]
        if not suffix:
            clips.update({'start': settle, 'run-start': accelerate,
                          'sprint-start': [burst[i] for i in (0, 2, 3, 4, 5, 7)]})
        clips['stop' + suffix] = settle[::-1]
        clips['run-stop' + suffix] = accelerate[::-1]
        clips['sprint-stop' + suffix] = burst[::-1]
        clips['walk-to-run' + suffix] = drive
        clips['run-to-sprint' + suffix] = extend
        clips['walk-to-sprint' + suffix] = [walk, drive[2], drive[4], extend[1], extend[3], sprint]
    return clips
