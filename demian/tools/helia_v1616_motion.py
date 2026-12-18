from dataclasses import replace
from functools import lru_cache
from math import cos, hypot, pi, radians, sin, sqrt

from helia_v1610_motion import sole_depth
from helia_v1611_motion import sequence
from helia_v1613_motion import join
from stride_cycle import Pose, Step, between, sample


REST = Pose(39.2, 1, 0, (Step(5, 0, -2, -15, 30), Step(-4, 0, 0, -14, 28)))
LOAD = Pose(29, 21, .5, (Step(13, 0, -4, -61, 26), Step(-16, 0, 19, -25, 30)))
PUSH = Pose(37, 17, .4, (Step(16, 13, 14, -60, 53), Step(-18, 0, 43, 26, 82)))
DRIVE = Pose(32, 19, 0, (Step(24, 21, 6, -68, 61), Step(-23, 12, 65, 34, 84)))
FLOAT = Pose(31, 14, -.6, (Step(25, 18, -15, -48, 69), Step(-19, 17, 66, 22, 86)))
REACH = Pose(36, 8, 0, (Step(17, 0, -10, -39, 29), Step(-15, 6, 25, 16, 47)))
ABSORB = Pose(25, 25, 1, (Step(16, 0, -3, -40, 35), Step(-13, 0, 17, -11, 67)))
BRACE = Pose(20, 33, 1, (Step(17, 0, -1, -32, 48), Step(-14, 0, 17, 6, 50)))
SUPPORT = {
    'walk': (16, 3.4, 23.1, 35.6, 1.65, 4, 24, 27),
    'run': (9, 6., 23.8, 33.65, 2.45, 14, 44, 64),
    'sprint': (8, 6.4, 23.6, 33.4, 2.85, 23, 57, 78),
}
FLIGHT = {
    'walk': ((18, -29, 2, 36), (21, -19, 6, 33), (25, 2, 8, 13),
             (28, 19, 5, -6), (30, 25, 3, -13)),
    'run': ((12, -34, 7, 54), (16, -28, 18, 76), (20, -13, 11, 58),
            (24, 5, 9, 30), (28, 24, 11, 5), (30, 29, 6, -7)),
    'sprint': ((11, -35, 10, 62), (15, -31, 20, 82), (19, -18, 11, 61),
               (23, 3, 10, 33), (27, 24, 16, 10), (30, 30, 8, -5)),
}


def arm(step):
    flex = radians(min(135, max(6, step.flexion)))
    angle = radians(step.shoulder)
    elbow = 15 * sin(angle), 15 * cos(angle)
    return elbow, (elbow[0] + 14 * sin(angle + flex), elbow[1] + 14 * cos(angle + flex))


def leg(height, step):
    x = step.reach
    y = height - step.clearance - sole_depth(1, step.roll) + sole_depth(1, 0)
    distance = hypot(x, y)
    if distance > 41:
        limit = 41 + .65 * (1 - .65 / (distance - 41 + .65))
        x = (-1 if x < 0 else 1) * sqrt(max(0, limit * limit - y * y))
    elif distance < 13:
        y = sqrt(169 - x * x)
    distance = hypot(x, y)
    bend = sqrt(21 ** 2 - distance ** 2 / 4) / distance
    return (x / 2 + bend * y, y / 2 - bend * x), (x, y)


def speed(gait):
    return SUPPORT[gait][1] * 160 * .7 / (3.75 * 32)


@lru_cache(maxsize=3)
def trajectory(gait):
    end, _, plant, *_ = SUPPORT[gait]
    heel = {'walk': -10, 'run': -6, 'sprint': -3}[gait]
    stance = tuple((t, plant - speed(gait) * t, 0, roll)
                   for t, roll in ((0, heel), (3, 0), (end - 3, 4), (end, 33)))
    return *stance, *FLIGHT[gait], (32, plant, 0, heel)


@lru_cache(maxsize=96)
def stride(gait, tick):
    end, _, plant, height, drop, pitch, swing, flex = SUPPORT[gait]
    phase = (tick % 16) * pi / 8
    lean = pitch + 1.75 * sin(phase - .3)
    steps = []
    for offset in (0, 16):
        t = (tick + offset) % 32
        reach, lift, roll = sample(trajectory(gait), t)
        if t <= end:
            reach = plant - speed(gait) * t
        drive = -cos((t - 1.7) * pi / 16)
        shoulder = swing * drive - .4 * flex
        elbow = flex * (1 + .21 * drive) + 4 * sin((t - 3) * pi / 16)
        steps.append(Step(reach + .2 * (lean - pitch), lift, roll, shoulder, elbow))
    sway = (2.1 if end == 16 else 1.4) * sin((tick + 2) * pi / 16)
    return Pose(height - drop * cos(phase - .87) - .16 * cos(2 * phase - 1), lean, sway, tuple(steps))


def hands(pose, near, far):
    return replace(pose, legs=tuple(replace(step, shoulder=a, flexion=b)
                                    for step, (a, b) in zip(pose.legs, (far, near), strict=True)))


def arena():
    guard = hands(replace(ABSORB, height=34, lean=7), (4, 107), (21, 73))
    brace = hands(replace(guard, height=31, lean=-8), (-39, 111), (39, 63))
    wind = hands(replace(guard, height=29, lean=-6), (-52, 94), (34, 75))
    poses = {'guard': list(sequence(REST, guard, 5)), 'recoil': join(guard, brace, guard, 2, 3)}
    for name, pose in {
        'jab': hands(replace(guard, height=33, lean=19), (86, 7), (-20, 107)),
        'cross': hands(replace(guard, height=31, lean=27), (-24, 103), (82, 9)),
        'power': hands(replace(guard, height=27, lean=34), (71, 13), (-50, 67)),
        'aerial': hands(DRIVE, (55, 11), (-52, 48)),
    }.items():
        start, end = (DRIVE, FLOAT) if name == 'aerial' else (wind, guard)
        poses[name] = join(start, pose, end, 5, 6)
    for name, amount, angle in [('vertical', 0, 2), ('backward', -12, -13)]:
        path = [*sequence(LOAD, DRIVE, 6), *sequence(FLOAT, REACH, 6)]
        poses[name] = [replace(p, lean=angle + .24 * p.lean, legs=tuple(
            replace(s, reach=.6 * s.reach + amount * sin(i * pi / 11)) for s in p.legs))
            for i, p in enumerate(path)]
    return poses


def routes(runner, exits):
    poses = {name: [stride(name, t) for t in range(32)] for name in SUPPORT}
    run = poses['run'][0]
    idle, crawl, slide = [], [], []
    for t in range(8):
        phase = t * pi / 4
        inhale = sin(phase)
        idle.append(replace(REST, lean=1 + 1.1 * (1 - cos(phase)), height=39.2 + 1.1 * inhale,
                            sway=.7 * (1 - cos(phase))))
        limbs = tuple(Step(11 * sin(phase + k) + 8, max(0, 5 * cos(phase + k)), 37,
                           -32 * sin(phase + k), 20) for k in (0, pi))
        crawl.append(Pose(16 + 1.7 * sin(2 * phase), 51 + 4 * cos(phase), 2 * inhale, limbs))
        slide.append(Pose(10 + .6 * cos(phase), 61 + 2 * inhale, 0, (
            Step(35 + 2 * inhale, 0, -16 - 4 * inhale, -100, 46),
            Step(-18, 0, 0, -114 + 6 * inhale, 33))))
    crouch = hands(BRACE, (16, 49), (-45, 56))
    settle = run if runner else REST
    poses.update(idle=idle, ready=idle, breathe=idle, blink=idle, tiptoe=poses['walk'][::2],
                 turn=join(poses['walk'][0], LOAD, poses['walk'][2], 3, 4),
                 takeoff=join(LOAD, PUSH, DRIVE, 4, 3), jump=list(sequence(DRIVE, FLOAT, 8)),
                 fall=[between(FLOAT, REACH, (i / 7) ** 1.55) for i in range(8)],
                 land=join(REACH, ABSORB, settle, 3, 6), slide=slide,
                 crouch=list(sequence(REST, crouch, 4 if runner else 6)),
                 skid=list(sequence(LOAD, crouch, 8)), dodge=join(LOAD, slide[2], REACH, 4, 5),
                 dash=[replace(p, lean=p.lean + 5) for p in poses['sprint'][::4 if runner else 2]])
    poses.update({'hop': poses['jump'], 'hover': poses['jump'], 'hard-landing': join(REACH, BRACE, settle, 4, 5)})
    for gait in SUPPORT:
        poses['land-' + gait] = join(REACH, ABSORB, poses[gait][0], 3, 5)
        start = 'start' if gait == 'walk' else gait + '-start'
        stop = 'stop' if gait == 'walk' else gait + '-stop'
        poses[start] = list(sequence(REST, poses[gait][0], 6))
        for t, suffix in ((0, ''), (16, '-b')):
            poses[stop + suffix] = list(sequence(poses[gait][t], REST, 8 if gait == 'sprint' else 6))
            for target in list(SUPPORT)[list(SUPPORT).index(gait) + 1:]:
                poses[f'{gait}-to-{target}{suffix}'] = list(sequence(poses[gait][t], poses[target][t], 6))
    cheer = hands(replace(REST, lean=-7, height=40), (127, 17), (-21, 25))
    raised = hands(replace(REST, lean=4, height=38), (110, 28), (38, 54))
    if runner:
        poses.update({'ready': poses['run-start'][:4], 'slide-enter': slide[:4],
                      'obstacle-hit': join(run, replace(LOAD, lean=-19), crouch, 4, 5),
                      'stumble': join(LOAD, BRACE, ABSORB, 4, 5), 'recover': list(sequence(crouch, run, 8)),
                      'defeat': join(run, ABSORB, slide[2], 5, 8), 'record-break': join(run, cheer, raised, 8, 9)})
        for name, first in zip(exits, slide, strict=True):
            poses[name] = join(first, ABSORB, run, 5, 6)
    else:
        salute = hands(replace(REST, lean=-4), (67, 63), (-15, 21))
        poses.update({'wave': join(REST, salute, hands(salute, (97, 44), (-9, 15)), 5, 4),
                      'salute': join(REST, salute, hands(REST, (-11, 34), (-14, 30)), 5, 4), 'celebrate': join(REST, LOAD, cheer, 4, 9),
                      'win': join(REST, cheer, raised, 7, 6), 'crawl': crawl,
                      'crawl-idle': list(sequence(crawl[0], crawl[2], 4))})
        poses.update({'arena-' + key: values for key, values in arena().items()})
    return poses
