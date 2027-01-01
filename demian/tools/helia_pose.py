from dataclasses import dataclass
from math import atan2, cos, hypot, pi, sin, sqrt

from PIL import Image, ImageChops, ImageDraw, ImageFilter

CELL = 200
GROUND = 188
HEIGHT = 140
DIRECTIONS = ('s', 'sw', 'w', 'nw', 'n', 'ne', 'e', 'se')
HEADING = dict(zip(DIRECTIONS, ((0, 1), (-.72, .72), (-1, 0), (-.72, -.72),
                                (0, -1), (.72, -.72), (1, 0), (.72, .72)), strict=True))
FRONT_ARM = dict(zip(DIRECTIONS, (0, 1, 1, 1, 1, 0, 0, 0), strict=True))


def clamp(value, lower, upper):
    return min(upper, max(lower, value))


def smooth(value):
    value = clamp(value, 0, 1)
    return value * value * (3 - 2 * value)


def mix(first, last, weight):
    return tuple(a + (b - a) * weight for a, b in zip(first, last, strict=True))


def rotate(point, angle):
    x, y = point
    return x * cos(angle) - y * sin(angle), x * sin(angle) + y * cos(angle)


def move(point, origin, destination, angle):
    x, y = rotate((point[0] - origin[0], point[1] - origin[1]), angle)
    return destination[0] + x, destination[1] + y


def translate(image, x, y):
    result = Image.new('RGBA', image.size)
    result.paste(image, (round(x), round(y)))
    return result


def normalize(image, height=HEIGHT):
    scaled = image.resize((round(image.width * height / image.height), height), Image.Resampling.LANCZOS)
    alpha = scaled.getchannel('A').point([0] * 128 + [255] * 128)
    scaled.putalpha(alpha)
    result = Image.new('RGBA', (CELL, CELL))
    result.paste(scaled, ((CELL - scaled.width) // 2, GROUND - height), alpha)
    return result


def masked(image, points):
    mask = Image.new('L', image.size)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    result = image.copy()
    result.putalpha(ImageChops.multiply(image.getchannel('A'), mask))
    return result


def region(image, left, top, right, bottom):
    return masked(image, [(left, top), (right, top), (right, bottom), (left, bottom)])


def skin_masks(image):
    stream = iter(image.tobytes())
    values = bytes(255 if a and r > 115 and r > g + 19 and g > b + 12 else 0
                   for r, g, b, a in zip(stream, stream, stream, stream, strict=True))
    skin = Image.frombytes('L', image.size, values).filter(ImageFilter.MaxFilter(3))
    cloth, hands = image.copy(), image.copy()
    cloth.putalpha(ImageChops.subtract(image.getchannel('A'), skin))
    hands.putalpha(ImageChops.multiply(image.getchannel('A'), skin))
    return cloth, hands


def limb(image, start, end, radius, overlap):
    dx, dy = end[0] - start[0], end[1] - start[1]
    distance = hypot(dx, dy)
    ux, uy = dx / distance, dy / distance
    base = (start[0] - overlap * ux, start[1] - overlap * uy)
    tip = (end[0] + overlap * ux, end[1] + overlap * uy)
    return masked(image, [(x - side * radius * uy, y + side * radius * ux)
                          for (x, y), side in ((base, 1), (tip, 1), (tip, -1), (base, -1))])


def rotate_layer(image, source, target, angle):
    c, s = cos(angle), sin(angle)
    transform = (c, s, source[0] - c * target[0] - s * target[1],
                 -s, c, source[1] + s * target[0] - c * target[1])
    return image.transform(image.size, Image.Transform.AFFINE, transform, Image.Resampling.NEAREST)


def orient(image, old_start, old_end, new_start, new_end):
    old_angle = atan2(old_end[1] - old_start[1], old_end[0] - old_start[0])
    new_angle = atan2(new_end[1] - new_start[1], new_end[0] - new_start[0])
    return rotate_layer(image, old_start, new_start, new_angle - old_angle)


def chain(start, requested, upper, lower, sign):
    dx, dy = requested[0] - start[0], requested[1] - start[1]
    distance = hypot(dx, dy) or .001
    reach = clamp(distance, abs(upper - lower) + .1, upper + lower - .08)
    vx, vy = dx / distance, dy / distance
    along = (upper * upper - lower * lower + reach * reach) / (2 * reach)
    away = sign * sqrt(max(0, upper * upper - along * along))
    return ((start[0] + vx * along + vy * away, start[1] + vy * along - vx * away),
            (start[0] + vx * reach, start[1] + vy * reach))


def capsule(draw, first, last, width, color):
    draw.line((first, last), fill=color, width=width)
    radius = (width - 1) / 2
    for x, y in (first, last):
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=color)


@dataclass(frozen=True)
class Pose:
    body: tuple = (0, 0, 0)
    feet: tuple = ((0, 0, 0), (0, 0, 0))
    hands: tuple = ((0, 0), (0, 0))
    clearance: float = 0
    blink: bool = False
    neutral: bool = False

    def tween(self, other, weight):
        if weight <= 0:
            return self
        if weight >= 1:
            return other
        return Pose(mix(self.body, other.body, weight),
                    tuple(mix(a, b, weight) for a, b in zip(self.feet, other.feet, strict=True)),
                    tuple(mix(a, b, weight) for a, b in zip(self.hands, other.hands, strict=True)),
                    self.clearance + (other.clearance - self.clearance) * weight)


def step(phase, stance, stride, lift):
    if phase < stance:
        return stride * (1 - 2 * phase / stance), 0, -.18 + .56 * smooth(phase / stance)
    swing = (phase - stance) / (1 - stance)
    return stride * (2 * smooth(swing) - 1), -lift * sin(pi * swing), .38 * cos(pi * swing)


def gait(direction, state, phase, runner=False):
    heading, depth = HEADING[direction]
    stride, swing, stance, lean, arm = {
        'walk': (12, 9, .61, .06, 13), 'run': (25, 16, .43, .18, 23), 'sprint': (31, 21, .37, .27, 29),
    }[state]
    if runner:
        stride *= 1.14
        swing *= 1.08
        lean *= 1.13
    half = (phase * 2) % 1
    fast = state != 'walk'
    feet, hands = [], []
    for index in range(2):
        local = (phase + index / 2) % 1
        travel, lift, angle = step(local, stance, stride, swing)
        feet.append((travel * heading - (1 - abs(heading)) * (2 * index - 1) * lift * .21,
                     lift + depth * travel * .17, angle * heading))
        arm_phase = cos(2 * pi * (local - .08))
        hands.append((-heading * arm * arm_phase + (2 * index - 1) * (1 - abs(heading)) * 3 * arm_phase,
                      -(14 if fast else 4) * (1 + arm_phase * depth * .64) - 4 * abs(arm_phase)))
    clearance = 0 if not fast or half <= stance else (3 if state == 'run' else 5) * sin(pi * (half - stance) / (1 - stance))
    return Pose((1.8 * sin(phase * 2 * pi), 2.5 + (3.2 if fast else 1.6) * cos(4 * pi * (phase - .08)), lean * heading),
                tuple(feet), tuple(hands), clearance)


def compact(direction, amount=1, *, mode='crouch', phase=0):
    heading, depth = HEADING[direction]
    if mode == 'slide':
        facing = heading or .27 * depth
        return Pose((8 * facing * amount, 32 * amount, -1.22 * facing * amount),
                    ((facing * (38 + phase * 4) * amount, -2, -.22 * facing),
                     (-facing * (4 + phase * 5) * amount, -22 * amount, .33 * facing)),
                    ((-facing * 22 * amount, -7 * amount), (facing * 21 * amount, -5)), 0)
    if mode == 'crawl':
        facing = heading or .38 * depth
        swing = sin(2 * pi * phase)
        support = cos(2 * pi * phase)
        return Pose((-8 * facing + 2 * support, (33 + 1.4 * support) * amount, (1.14 + .04 * support) * facing * amount),
                    ((-facing * (20 + swing * 12), -8 - 7 * max(swing, 0), facing * .50),
                     (-facing * (20 - swing * 12), -8 - 7 * max(-swing, 0), facing * .50)),
                    ((facing * (14 - swing * 15), -13 - 4 * max(-support, 0)),
                     (facing * (14 + swing * 15), -13 - 4 * max(support, 0))))
    return Pose((0, (21 + phase * 2) * amount, .20 * heading * amount),
                ((-6 * amount, -1, 0), (6 * amount, 0, 0)),
                ((7 * heading * amount - 5, -12 * amount), (7 * heading * amount + 5, -13 * amount)))


def airborne(direction, extension, tuck, brace):
    heading, depth = HEADING[direction]
    return Pose((3 * heading, 7 * brace - 3 * extension, .15 * heading * extension),
                ((heading * (8 + 14 * extension), -3 - 27 * tuck - 3 * depth, -.25 * heading),
                 (-heading * (7 + 7 * extension), -4 - 15 * tuck + 3 * depth, .32 * heading)),
                ((heading * (10 + 12 * extension) - 4, -10 - 13 * brace),
                 (heading * (8 - 10 * extension) + 4, -13 - 9 * brace)), 0)


def social(direction, phase, win=False):
    heading, _ = HEADING[direction]
    ease = smooth(min(phase, 1 - phase) * 4)
    wave = sin(phase * pi * 10) * ease
    return Pose((1.5 * wave, 2 * sin(2 * pi * phase), .05 * wave),
                hands=((-17 * ease - 5 * wave, -36 * ease),
                       ((17 + 3 * heading) * ease, -33 * ease) if win else (2 * wave, -4 * ease)))


def sampled(count, function, *, loop=False):
    return [function(index / (count if loop else count - 1)) for index in range(count)]


def sequence(keys, count):
    def sample(phase):
        at = phase * (len(keys) - 1)
        index = min(int(at), len(keys) - 2)
        return keys[index].tween(keys[index + 1], smooth(at - index))
    return sampled(count, sample)
