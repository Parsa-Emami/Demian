from dataclasses import dataclass
from math import atan2, cos, hypot, pi, sin, sqrt

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

CELL = 200
GROUND = 188
HEIGHT = 140
DIRECTIONS = ('s', 'sw', 'w', 'nw', 'n', 'ne', 'e', 'se')
SIDE = ('e', 'w')
HEADING = dict(zip(DIRECTIONS, ((0, 1), (-.72, .72), (-1, 0), (-.72, -.72),
                                (0, -1), (.72, -.72), (1, 0), (.72, .72)), strict=True))
JOINTS = {
    's':  ((88, 139, 89, 161, 88, 180, 86, 109, 81, 128, 79, 141),
           (110, 139, 111, 161, 112, 180, 113, 109, 118, 128, 121, 141)),
    'sw': ((88, 139, 87, 161, 85, 180, 86, 109, 80, 129, 80, 139),
           (108, 139, 109, 161, 110, 180, 111, 109, 116, 128, 118, 142)),
    'w':  ((94, 139, 97, 161, 96, 180, 95, 109, 94, 129, 93, 140),
           (99, 139, 99, 161, 99, 180, 100, 109, 96, 128, 94, 141)),
    'nw': ((88, 139, 88, 161, 88, 180, 88, 109, 84, 128, 82, 140),
           (108, 139, 109, 161, 109, 180, 111, 109, 115, 128, 117, 140)),
    'n':  ((89, 139, 89, 161, 88, 180, 87, 109, 83, 128, 81, 141),
           (111, 139, 111, 161, 112, 180, 113, 109, 117, 128, 121, 141)),
    'ne': ((89, 139, 89, 161, 88, 180, 89, 109, 84, 128, 83, 141),
           (108, 139, 109, 161, 109, 180, 110, 109, 117, 128, 120, 141)),
    'e':  ((98, 139, 97, 161, 97, 180, 99, 109, 101, 128, 104, 141),
           (103, 139, 101, 161, 101, 180, 103, 109, 103, 128, 105, 141)),
    'se': ((89, 139, 89, 161, 91, 180, 88, 109, 87, 128, 84, 141),
           (110, 139, 111, 161, 114, 180, 112, 109, 119, 128, 122, 141)),
}
FRONT_ARM = dict(zip(DIRECTIONS, (0, 1, 1, 1, 1, 0, 0, 0), strict=True))
EYES = {'s': [(91, 79), (108, 79)], 'sw': [(86, 79), (101, 79)], 'w': [(87, 81)],
        'e': [(113, 83)], 'se': [(101, 84), (115, 83)]}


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


NEUTRAL = Pose(neutral=True)


class Darya:
    def __init__(self, sprite, direction):
        self.heading, self.depth = HEADING[direction]
        self.near = FRONT_ARM[direction]
        self.sprite = normalize(sprite)
        self.joints = [tuple(zip(row[::2], row[1::2], strict=True)) for row in JOINTS[direction]]
        x = (self.joints[0][0][0] + self.joints[1][0][0]) / 2
        self.root = (x, 138)
        profile = direction in SIDE
        self.neck = (x + 2 * self.heading, 103 if profile else 105)
        left, right = (x - 8, x + 8) if profile else (self.joints[0][3][0], self.joints[1][3][0])
        self.layers = []
        cloth, arms = skin_masks(self.sprite)
        for index, (hip, knee, ankle, shoulder, elbow, hand) in enumerate(self.joints):
            flank = (0, round(x)) if index == 0 else (round(x), CELL - 1)
            half = cloth if profile else region(cloth, flank[0], 130, flank[1], CELL)
            trousers = region(half, 0, 136, CELL, 181)
            shoe_source = self.sprite if profile else region(self.sprite, flank[0], 170, flank[1], CELL)
            shoes = region(shoe_source, 0, 175, CELL, CELL)
            sleeve = region(self.sprite, 0, 106, CELL, 132)
            forearm = region(arms, 0, 120, CELL, 146)
            tone = .81 if index != self.near and self.heading else 1
            self.layers.append(tuple(ImageEnhance.Brightness(layer).enhance(tone) for layer in (
                limb(trousers, hip, knee, 11, 4), limb(trousers, knee, ankle, 10, 5), shoes,
                limb(sleeve, shoulder, elbow, 7, 2), limb(forearm, elbow, hand, 6, 4),
            )))
        self.head = region(self.sprite, 0, 0, CELL, 110)
        self.torso = masked(cloth, [(left - 7, 102), (right + 7, 102), (right + 2, 118),
                                    (right, 142), (left, 142), (left - 2, 118)])
        self.closed = self.head.copy()
        draw = ImageDraw.Draw(self.closed)
        for x, y in EYES.get(direction, ()):
            skin = self.head.getpixel((x, y + 10))
            if skin[3] and skin[0] > skin[2] + 35:
                draw.rounded_rectangle((x - 4, y - 2, x + 4, y + 4), 2, skin)
                draw.line((x - 3, y + 1, x, y + 2, x + 4, y), fill=(51, 30, 22, 255))

    def bend(self, index):
        return (1 if self.heading > 0 else -1) if self.heading else (2 * index - 1)

    def render(self, pose):
        if pose.neutral:
            return self.sprite
        shift, drop, tilt = pose.body
        root = self.root[0] + shift, self.root[1] + drop
        canvas = Image.new('RGBA', self.sprite.size)
        for index in (1 - self.near, self.near):
            hip, knee, ankle, *_ = self.joints[index]
            thigh, shin, shoe, *_ = self.layers[index]
            joint = (hip[0] + shift * .73, hip[1] + drop)
            dx, dy, angle = pose.feet[index]
            middle, foot = chain(joint, (ankle[0] + dx, ankle[1] + dy),
                                 hypot(knee[0] - hip[0], knee[1] - hip[1]),
                                 hypot(ankle[0] - knee[0], ankle[1] - knee[1]), self.bend(index))
            draw = ImageDraw.Draw(canvas)
            capsule(draw, joint, middle, 15, (52, 47, 42, 255))
            capsule(draw, middle, foot, 12, (54, 51, 44, 255))
            canvas.alpha_composite(orient(thigh, hip, knee, joint, middle))
            canvas.alpha_composite(orient(shin, knee, ankle, middle, foot))
            canvas.alpha_composite(rotate_layer(shoe, ankle, foot, angle))

        def arm(index):
            _, _, _, shoulder, elbow, hand = self.joints[index]
            _, _, _, upper, fore = self.layers[index]
            joint = move(shoulder, self.root, root, tilt)
            dx, dy = pose.hands[index]
            hx, hy = move(hand, self.root, root, tilt)
            middle, wrist = chain(joint, (hx + dx, hy + dy),
                                  hypot(elbow[0] - shoulder[0], elbow[1] - shoulder[1]),
                                  hypot(hand[0] - elbow[0], hand[1] - elbow[1]), -self.bend(index))
            draw = ImageDraw.Draw(canvas)
            capsule(draw, joint, middle, 9, (30, 29, 34, 255))
            shade = (218, 150, 99, 255) if index == self.near else (149, 91, 57, 255)
            capsule(draw, middle, wrist, 6, shade)
            canvas.alpha_composite(orient(upper, shoulder, elbow, joint, middle))
            canvas.alpha_composite(orient(fore, elbow, hand, middle, wrist))

        arm(1 - self.near)
        canvas.alpha_composite(rotate_layer(self.torso, self.root, root, tilt))
        arm(self.near)
        neck = move(self.neck, self.root, root, tilt)
        canvas.alpha_composite(rotate_layer(self.closed if pose.blink else self.head, self.neck,
                                           neck, clamp(.84 * tilt, -.34, .34)))
        bottom = canvas.getchannel('A').getbbox()[3]
        return translate(canvas, 0, GROUND - bottom - pose.clearance)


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


def motions(direction, *, runner=False):
    clips = {state: sampled(count, lambda p: gait(direction, state, p, runner), loop=True)
             for state, count in (('walk', 16 if runner else 12), ('run', 24 if runner else 16),
                                  ('sprint', 24 if runner else 16))}
    walk, run, sprint = (clips[key] for key in ('walk', 'run', 'sprint'))
    prepare = compact(direction, .40)
    contact = compact(direction, .38)
    soft = compact(direction, .14)
    rise = airborne(direction, .77, .39, .7)
    apex = airborne(direction, .18, .88, .64)
    fall = airborne(direction, .39, .71, .35)
    brace = airborne(direction, .10, .24, .41)
    end = run[0] if runner else NEUTRAL
    breathe = sampled(8, lambda p: Pose((sin(2 * pi * p), 1.7 * (1 - cos(2 * pi * p)), .025 * sin(2 * pi * p))), loop=True)
    clips.update({
        'idle': [NEUTRAL, *breathe[1:]], 'takeoff': sequence([prepare, airborne(direction, 1, .10, .85), rise], 6),
        'jump': sequence([rise, apex, fall], 8), 'fall': sequence([fall, brace, contact], 8),
        'land': sequence([contact, soft, end], 8),
        'hard-landing': sequence([contact, compact(direction, .77), soft, end], 8),
        'crouch': sequence([compact(direction, .85), compact(direction, .94, phase=1), compact(direction, .85)], 5),
        'blink': [NEUTRAL, Pose(blink=True), Pose(blink=True), NEUTRAL],
        'run-start': sequence([NEUTRAL, prepare, run[0]], 6),
        'turn': sequence([NEUTRAL, prepare, soft, NEUTRAL], 6),
    })
    if runner:
        slides = sampled(8, lambda p: compact(direction, .96 + .04 * smooth(2 * p), mode='slide', phase=p))
        impact = compact(direction, .80, mode='slide', phase=.8)
        clips.update({'slide': slides, 'slide-enter': slides[:4],
                      'obstacle-hit': sequence([run[0], brace, impact], 8),
                      'stumble': sequence([impact, contact, soft], 6), 'recover': sequence([contact, soft, run[0]], 8),
                      'defeat': sequence([contact, impact, slides[-1]], 8),
                      'record-break': sampled(12, lambda p: social(direction, p, True))})
        for index, pose in enumerate(slides):
            name = 'slide-exit' if index == len(slides) - 1 else f'slide-exit-{index}'
            clips[name] = sequence([pose, contact, run[0]], 6)
    else:
        clips.update({'start': sequence([NEUTRAL, soft, walk[0]], 6),
                      'sprint-start': sequence([NEUTRAL, prepare, sprint[0]], 6),
                      'slide': sequence([compact(direction, .36), compact(direction, .82, mode='slide'),
                                         compact(direction, .87, mode='slide', phase=1), compact(direction, .36)], 9),
                      'crawl': sampled(8, lambda p: compact(direction, mode='crawl', phase=p), loop=True),
                      'crawl-idle': [compact(direction, mode='crawl')],
                      'wave': sampled(8, lambda p: social(direction, p)),
                      'win': sampled(12, lambda p: social(direction, p, True))})
        for key, poses in (('walk', walk), ('run', run), ('sprint', sprint)):
            clips['land-' + key] = sequence([contact, soft, poses[0]], 7)
    for suffix, index in (('', 0), ('-b', 1)):
        walk_pose, run_pose, sprint_pose = (poses[index * len(poses) // 2] for poses in (walk, run, sprint))
        clips['run-to-sprint' + suffix] = sequence([run_pose, sprint_pose], 6)
        if not runner:
            clips.update({'stop' + suffix: sequence([walk_pose, soft, NEUTRAL], 6),
                          'run-stop' + suffix: sequence([run_pose, walk_pose, NEUTRAL], 6),
                          'sprint-stop' + suffix: sequence([sprint_pose, run_pose, soft, NEUTRAL], 8),
                          'walk-to-run' + suffix: sequence([walk_pose, run_pose], 6),
                          'walk-to-sprint' + suffix: sequence([walk_pose, run_pose, sprint_pose], 6)})
    return clips
