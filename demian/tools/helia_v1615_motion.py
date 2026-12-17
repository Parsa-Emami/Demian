from dataclasses import replace
from functools import lru_cache
from math import cos, hypot, pi, radians, sin, sqrt

from helia_v1610_motion import sole_depth
from helia_v1611_motion import IDLE, sequence
from helia_v1613_motion import ABSORB, LOAD, join, routes as historical
from stride_cycle import Pose, Step, sample

SUPPORT = {
    'walk': (16, 3.4, 23.0, 35.45, 1.55, 4, 23, 25),
    'run': (9, 6.0, 23.7, 34.25, 2.25, 13, 40, 60),
    'sprint': (8, 6.4, 23.5, 34.0, 2.65, 21, 51, 73),
}
SWING = {
    'walk': ((18, -29, 2, 37), (21, -20, 6, 37), (24, -3, 8, 22),
             (28, 18, 6, -4), (30, 25.5, 3.5, -12)),
    'run': ((12, -33, 8, 59), (16, -27, 17, 78), (20, -13, 12, 63),
            (24, 5, 10, 33), (28, 23, 10, 3), (30, 28, 6, -6)),
    'sprint': ((11, -34, 10, 59), (15, -31, 19, 80), (19, -17, 12, 65),
               (23, 3, 10, 40), (27, 23, 14, 17), (30, 29, 8, -4)),
}


@lru_cache(maxsize=3)
def foot_path(gait):
    end, distance, plant, *_ = SUPPORT[gait]
    speed = distance * 160 * .7 / (3.75 * 32)
    heel = {'walk': -10, 'run': -6, 'sprint': -3}[gait]
    stance = [(t, plant - speed * t, 0, roll) for t, roll in
              ((0, heel), (3, 0), (end - 3, 3), (end, 34))]
    return (*stance, *SWING[gait], (32, plant, 0, heel))


def stride(gait, tick):
    tick %= 32
    end, distance, plant, height, bounce, pitch, swing, bend = SUPPORT[gait]
    phase = tick % 16 * pi / 16
    lean = pitch + 1.5 * sin(2 * phase)
    steps = []
    for offset in (0, 16):
        t = (tick + offset) % 32
        x, lift, roll = sample(foot_path(gait), t)
        if t <= end:
            x = plant - distance * 160 * .7 * t / (3.75 * 32)
        drive = -cos((t - 1.4) * pi / 16)
        shoulder = swing * drive - .38 * bend
        elbow = bend * (1 + .18 * drive) + 3 * sin((t - 2) * pi / 16)
        steps.append(Step(x + .19 * (lean - pitch), lift, roll, shoulder, elbow))
    return Pose(height - bounce * cos(2 * phase - .82), lean,
                (2 if end == 16 else 1.3) * sin(tick * pi / 16 + .4), tuple(steps))


def leg(height, step):
    x = step.reach
    y = height - step.clearance - (sole_depth(1, step.roll) - sole_depth(1, 0))
    distance = hypot(x, y)
    if distance < 14:
        raise ValueError(f'Overfolded knee at {step}')
    if distance > 41:
        extension = 41 + .55 * (1 - .55 / (distance - 41 + .55))
        x = (1 if x >= 0 else -1) * sqrt(max(0, extension ** 2 - y ** 2))
        distance = hypot(x, y)
    arc = sqrt(21 ** 2 - distance ** 2 / 4) / distance
    return (x / 2 + y * arc, y / 2 - x * arc), (x, y)


def arm(step):
    upper, lower = radians(step.shoulder), radians(step.shoulder + step.flexion)
    elbow = 15 * sin(upper), 15 * cos(upper)
    return elbow, (elbow[0] + 14 * sin(lower), elbow[1] + 14 * cos(lower))


def routes():
    clips = historical()
    for gait in SUPPORT:
        clips[gait] = [stride(gait, t) for t in range(32)]
        clips['land-' + gait] = [*clips['land'][:2], *sequence(ABSORB, clips[gait][0], 5)]
    clips['turn'] = join(clips['walk'][0], LOAD, clips['walk'][2], 3, 4)
    clips['dash'] = [replace(p, lean=p.lean + 4) for p in clips['sprint'][::2]]
    for i, suffix in ((0, ''), (16, '-b')):
        for gait in SUPPORT:
            start = 'start' if gait == 'walk' else gait + '-start'
            stop = 'stop' if gait == 'walk' else gait + '-stop'
            if not i:
                clips[start] = list(sequence(IDLE, clips[gait][i], 6))
            clips[stop + suffix] = list(sequence(clips[gait][i], IDLE, len(clips[stop + suffix])))
        for a, b in (('walk', 'run'), ('walk', 'sprint'), ('run', 'sprint')):
            clips[a + '-to-' + b + suffix] = list(sequence(clips[a][i], clips[b][i], 6))
    return clips


def slides():
    for index in range(8):
        phase = pi * index / 4
        front = Step(34 + 2 * sin(phase), 0, -18 - 6 * sin(phase), -106, 45)
        rear = Step(-18, 0, 0, -113, 32)
        yield Pose(10 + .7 * cos(phase), 59 + 3 * sin(phase), 0, (front, rear))
