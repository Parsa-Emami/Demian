from dataclasses import astuple, dataclass
from math import cos, hypot, pi, radians, sin, sqrt


@dataclass(frozen=True)
class Gait:
    contact: int
    hip: float
    bounce: float
    lean: float
    swing: float
    flexion: float
    path: tuple


GAITS = {
    'walk': Gait(16, 37.5, 1.9, 3, 26, 20, (
        (0, 19, 0, -12), (4, 10, 0, 0), (10, -4, 0, 0), (16, -18, 0, 24),
        (18, -21, 1, 37), (21, -15, 6, 42), (24, -3, 7, 23),
        (28, 15, 5, -5), (30, 20, 3, -14), (32, 19, 0, -12))),
    'run': Gait(11, 35.7, 2.4, 13, 47, 65, (
        (0, 19, 0, -7), (5, 0, 0, 0), (9, -16, 0, 14), (11, -23, 0, 36),
        (14, -29, 12, 63), (17, -26, 18, 81), (20, -15, 15, 78),
        (24, 3, 12, 42), (28, 20, 9, 6), (30, 23, 6, -8), (32, 19, 0, -7))),
    'sprint': Gait(9, 34.7, 3.4, 23, 62, 79, (
        (0, 21, 0, -4), (4, 1, 0, 4), (7, -14, 0, 15), (9, -23, 0, 32),
        (12, -33, 11, 56), (15, -34, 18, 78), (18, -25, 18, 90),
        (21, -10, 13, 78), (24, 5, 13, 52), (27, 22, 13, 16),
        (30, 27, 8, -8), (32, 21, 0, -4))),
}


def mix(a, b, weight):
    return a + (b - a) * weight


def sample(path, tick):
    index = next(i for i in range(len(path) - 1) if tick < path[i + 1][0])
    a, b = path[index:index + 2]
    span = b[0] - a[0]
    t = (tick - a[0]) / span

    def tangent(i, channel):
        i %= len(path) - 1
        before = path[i - 1 if i else -2]
        key, after = path[i:i + 2]
        left = (key[channel] - before[channel]) / ((key[0] - before[0]) % 32)
        right = (after[channel] - key[channel]) / (after[0] - key[0])
        return 2 * left * right / (left + right) if left * right > 0 else 0

    return tuple(mix(a[k], b[k], t * t * (3 - 2 * t))
                 + t * (1 - t) * span * ((1 - t) * tangent(index, k) - t * tangent(index + 1, k))
                 for k in (1, 2, 3))


@dataclass(frozen=True)
class Step:
    reach: float
    clearance: float
    roll: float
    shoulder: float
    flexion: float


@dataclass(frozen=True)
class Pose:
    height: float
    lean: float
    sway: float
    legs: tuple


def cycle(gait, tick):
    if gait == 'idle':
        return Pose(40, 0, 0, (Step(0, 0, 0, -5, 12),) * 2)
    spec = GAITS[gait]
    phase = tick * pi / 16
    height = spec.hip - spec.bounce * cos(2 * phase - (0.6 if gait == 'walk' else 1.5))
    steps = []
    for offset in (0, 16):
        t = (tick + offset) % 32
        arm = -cos((t - 1) * pi / 16)
        steps.append(Step(*sample(spec.path, t), spec.swing * arm - spec.flexion * .33,
                          spec.flexion * (1 + .25 * arm)))
    return Pose(height, spec.lean + 1.4 * sin(2 * phase - .8), 1.6 * sin(phase + .5), tuple(steps))


def between(a, b, weight):
    def blend(first, last):
        return (mix(x, y, weight) for x, y in zip(first, last, strict=True))
    legs = tuple(Step(*blend(astuple(left), astuple(right))) for left, right in zip(a.legs, b.legs, strict=True))
    return Pose(*blend((a.height, a.lean, a.sway), (b.height, b.lean, b.sway)), legs)


def solve_leg(height, step, length=21):
    x = step.reach
    y = height - step.clearance - 8 * sin(radians(max(0, step.roll)))
    distance = hypot(x, y)
    if not 0 < distance <= 2 * length:
        raise ValueError(f'Unreachable ankle {x}, {y}')
    arc = sqrt(length ** 2 - distance ** 2 / 4) / distance
    return (x / 2 + y * arc, y / 2 - x * arc), (x, y)
