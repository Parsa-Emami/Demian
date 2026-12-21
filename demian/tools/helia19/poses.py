import json
import sys
from dataclasses import fields, is_dataclass
from math import cos, hypot, radians, sin, sqrt
from pathlib import Path

TOOLS = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(TOOLS), str(TOOLS / 'combat')]

from build_helia_v1618 import read_lift, world_poses
from combat_reference_poses import poses_for, sample_keys
from helia_v1610_motion import VIEWS, sole_depth, translate
from helia_v1615_art import blend
from helia_v1615_motion import arm
from helia_v1616_art import lower_chain
from helia_v1617_motion import MIRRORS
from pack_directional_jump import KEYS, contract as air_rules
from pack_reference_characters import contract

ROOT = TOOLS.parent
STRIDES = {'walk', 'run', 'sprint'}
FACES = {'n': 'back', 's': 'front', 'e': 'side', 'ne': 'away', 'se': 'three'}


def between(a, b, c, d):
    if is_dataclass(b):
        return type(b)(*(between(*(getattr(p, f.name) for p in (a, b, c, d))) for f in fields(b)))
    if isinstance(b, tuple):
        return tuple(between(*v) for v in zip(a, b, c, d))
    value = (9 * (b + c) - a - d) / 16
    return min(max(b, c), max(min(b, c), value))


def midpoint(poses, i, loop):
    def at(j):
        return poses[j % len(poses) if loop else min(len(poses) - 1, max(0, j))]
    return between(at(i - 1), at(i), at(i + 1), at(i + 2))


def world(direction, pose, clip, tick):
    side = -1 if direction in MIRRORS else 1
    view = MIRRORS.get(direction, direction)
    forward, depth, waist, neck, _ = VIEWS[view]

    angle = pose.lean * forward
    hip = (80 + depth * side * pose.sway - .19 * angle, 149.5 - sole_depth(1, 0) - pose.height)
    belt = hip[0], hip[1] - 2
    pivot = translate(neck, waist, belt, radians(angle))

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
        legs.append((-sign * forward * 32 + depth * ankle[0], sign, root, joint, heel, radians(step.roll * forward)))
        elbow, wrist = arm(step)
        lift = max(0, min(1, (step.shoulder - 43) / 34))
        advance = 3.4 * sin(radians(step.shoulder))
        shoulder = pivot[0] + depth * sign * 9.5 + forward * (advance - 2), pivot[1] + 6.5
        out = max(0, sin(radians(step.shoulder + step.flexion)))
        joint = (shoulder[0] + forward * elbow[0] + depth * sign * (4.5 + 6 * lift),
                 shoulder[1] + elbow[1] - abs(depth) * elbow[0] * .1)
        hand = (shoulder[0] + forward * wrist[0] + depth * sign * (4.2 - 5 * out + 18 * lift),
                shoulder[1] + wrist[1] - abs(depth) * wrist[0] * .11)
        arms.append((-sign * forward * 32 + depth * wrist[0], sign, shoulder, joint, hand, index == 0))
    face = FACES[view]
    if view == 'e' and clip.startswith('arena-') and clip != 'arena-victory':
        face = 'hurt' if clip in ('arena-recoil', 'arena-defeat') else 'fight'
    if clip in ('win', 'celebrate', 'arena-victory') and view in ('se', 'e'):
        face = 'joy'
    return dict(view=view, mirror=side < 0, face=face, hip=hip, neck=pivot,
                angle=radians(angle), arms=arms, legs=legs,
                blink=clip == 'blink' and tick in (2, 3, 4), floor=150 - min(s.clearance for s in pose.legs))


def chain(start, end, length, bend):
    x, y = end[0] - start[0], end[1] - start[1]
    reach = max(.01, hypot(x, y))
    dx, dy = x / reach, y / reach
    span = min(reach, 2 * length)
    arc = bend * sqrt(max(0, length ** 2 - (span / 2) ** 2))
    return ((start[0] + dx * span / 2 + dy * arc, start[1] + dy * span / 2 - dx * arc),
            (start[0] + dx * span, start[1] + dy * span))


def combat(pose, clip, left):
    shift, drop, tilt = pose.body
    hip = (80 + shift * .80, 104 + drop * .8)

    def local(x, y):
        return hip[0] + x * cos(tilt) - y * sin(tilt), hip[1] + x * sin(tilt) + y * cos(tilt)

    pivot = local(2, -26)
    arms, legs = [], []
    for i, sign in enumerate((1, -1)):
        z = -sign * 32
        x, y, roll = pose.feet[i]
        root = local(sign * 2.4, 0)
        knee, ankle = chain(root, (80 + sign * 2.6 + x * .8, 142.5 + y * .8), 20.25, 1)
        legs.append((z, sign, root, knee, ankle, roll))
        x, y = pose.hands[i]
        shoulder = local(sign * 3, -20)
        rest = local(sign * 3, 4)
        elbow, fist = chain(shoulder, (rest[0] + x * .83, rest[1] + y * .83), 15, -1)
        arms.append((z, sign, shoulder, elbow, fist, bool(i) == left))
    hurt = clip in ('hit-reaction', 'heavy-hit-reaction', 'defeat', 'knockdown', 'knockback', 'guard-break')
    face = 'hurt' if hurt else 'joy' if clip == 'victory' else 'fight'
    return dict(view='e', mirror=left, face=face, hip=hip, neck=pivot, angle=tilt,
                arms=arms, legs=legs, floor=150 - pose.clearance * .8, combat=True)


def world_routes():
    base = ROOT.parent / 'playable/assets/characters/helia'
    poses = world_poses(read_lift(base))
    atlas = json.loads((base / 'helia-atlas-v16-detail.json').read_text())
    for name in sorted(atlas['frames']):
        key, index = name.split('-v1618-')
        _, direction, clip = key.split('_', 2)
        samples = poses[clip]
        i = int(index)
        yield name, world(direction, samples[i], clip, i)
        if clip in STRIDES:
            yield name + '~', world(direction, midpoint(samples, i, True), clip, i + .5)


def combat_routes():
    for clip, rule in contract()['clips'].items():
        yield 'combat', clip, list(poses_for(clip, rule['phaseFrames'])), rule['frameDurations'], rule['loop']
    durations = air_rules()['durations']
    for clip, keys in KEYS.items():
        yield 'jump', clip, list(sample_keys(keys, len(durations))), durations, False


def library():
    packs = {'world': dict(world_routes()), 'combat': {}, 'jump': {}}
    for group, clip, poses, durations, loop in combat_routes():
        for direction in ('left', 'right'):
            poses_by_id = packs[group].setdefault(direction, {})
            for i, pose in enumerate(poses):
                name = f'{clip}_{i}'
                poses_by_id[name] = combat(pose, clip, direction == 'left')
                if durations[i] > 1 and (loop or i + 1 < len(poses)):
                    poses_by_id[name + '~'] = combat(midpoint(poses, i, loop), clip, direction == 'left')
    return packs


if __name__ == '__main__':
    json.dump(library(), sys.stdout, separators=(',', ':'), allow_nan=False)
