from functools import lru_cache
from math import cos, pi, sin

import cv2
import numpy as np
from PIL import Image, ImageOps


cv2.setNumThreads(1)


def box(image):
    return image.getchannel('A').point([0] * 33 + [255] * 223).getbbox()


def offset(image, x, y):
    result = Image.new('RGBA', image.size)
    result.paste(image, (round(x), round(y)))
    return result


def grounded(image, lift=0):
    return offset(image, 0, round(image.height * .94) - lift - box(image)[3])


def head_anchor(image):
    _, top, _, _ = box(image)
    left, _, right, _ = box(image.crop((0, top, image.width, top + 28)))
    return np.array(((left + right) / 2, top), dtype=np.float32)


def align_standing(idle, passing):
    left, top, right, bottom = box(idle)
    center = (left + right) / 2
    idle_head = box(idle.crop((0, top, idle.width, top + 32)))
    walk_top = box(passing)[1]
    walk_head = box(passing.crop((0, walk_top, passing.width, walk_top + 32)))
    scale = np.clip((walk_head[2] - walk_head[0]) / (idle_head[2] - idle_head[0]), 1, 1.28)
    coordinates = grid(idle.width).copy()
    y = coordinates[:, :, 1]
    head_weight = np.clip((top + 59 - y) / 20, 0, 1)
    coordinates[:, :, 0] = center + (coordinates[:, :, 0] - center) / (1 + (scale - 1) * head_weight)
    anchors = [0, top, top + 35, top + 63, bottom, idle.height]
    target = [0, top, top + 35 * (1 + (scale - 1) * .75), top + 65, bottom, idle.height]
    coordinates[:, :, 1] = np.interp(y, target, anchors)
    return grounded(warp(np.asarray(idle), coordinates))


def release_pose(idle, passing):
    root, top = head_anchor(idle)
    source_root, source_top = head_anchor(passing)
    arms = offset(passing, root - source_root, 0)
    shoulder = round(top + 43)
    thigh = round(max(top, source_top) + 77)
    prepared = idle.copy()
    prepared.paste(arms.crop((0, shoulder, idle.width, thigh)), (0, shoulder))
    return prepared


def compress(pose, amount):
    coordinates = grid(pose.width).copy()
    bottom = box(pose)[3]
    coordinates[:, :, 1] = bottom + (coordinates[:, :, 1] - bottom) / (1 - amount)
    return grounded(warp(np.asarray(pose), coordinates))


def motion_luminance(pixels):
    gray = cv2.cvtColor(pixels, cv2.COLOR_RGBA2GRAY)
    return np.clip(gray * .72 + pixels[:, :, 3] * .28, 0, 255).astype(np.uint8)


@lru_cache(maxsize=4)
def grid(size):
    return np.indices((size, size), dtype=np.float32)[::-1].transpose(1, 2, 0).copy()


def warp(pixels, coordinates):
    values = cv2.remap(pixels, coordinates, None, cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT)
    return Image.fromarray(values)


class PoseSpan:
    def __init__(self, first, last):
        self.keys = first, last
        self.coordinates = grid(first.width)
        self.pixels = tuple(np.asarray(image) for image in self.keys)
        self.light = tuple(motion_luminance(image) for image in self.pixels)
        self.heads = tuple(head_anchor(image) for image in self.keys)
        self.ground = tuple(box(image)[3] for image in self.keys)
        self.paths = {}

    def path(self, side):
        if side not in self.paths:
            first, last = self.light[side], self.light[1 - side]
            flow = cv2.calcOpticalFlowFarneback(first, last, None, .5, 4, 25, 5, 7, 1.5, 0)
            head, destination = self.heads[side], self.heads[1 - side]
            displacement = destination - head
            head_mask = np.clip((head[1] + 47 - self.coordinates[:, :, 1]) / 12, 0, 1)[:, :, None]
            body = displacement + np.clip(flow - displacement, -24, 24)
            self.paths[side] = body * (1 - head_mask) + displacement * head_mask
        return self.paths[side]

    def sample(self, phase):
        if phase <= 0:
            return self.keys[0]
        if phase >= 1:
            return self.keys[1]
        side = int(phase > .5)
        weight = phase if side == 0 else 1 - phase
        result = warp(self.pixels[side], self.coordinates - self.path(side) * np.float32(weight))
        baseline = round(self.ground[0] * (1 - phase) + self.ground[1] * phase)
        return offset(result, 0, baseline - box(result)[3])


def sample_keys(keys, count, *, loop=False, ease=False):
    ends = [*keys[1:], keys[0]] if loop else keys[1:]
    spans = [PoseSpan(first, last) for first, last in zip(keys, ends)]
    intervals = count if loop else count - 1
    frames = []
    for index in range(intervals):
        position = index * len(spans) / intervals
        span = int(position)
        phase = position - span
        if ease:
            phase = phase * phase * (3 - 2 * phase)
        frames.append(spans[span].sample(phase))
    return frames if loop else [*frames, keys[-1]]


def breathe(idle, count=8):
    coordinates = grid(idle.width)
    _, top, _, bottom = box(idle)
    height = bottom - top
    torso = np.clip((top + .75 * height - coordinates[:, :, 1]) / (.43 * height), 0, 1)
    result = [idle]
    for index in range(1, count):
        phase = index * 2 * pi / count
        displacement = np.stack((1.6 * sin(phase) * torso, (1 - cos(phase)) * 1.05 * torso), axis=-1)
        result.append(warp(np.asarray(idle), (coordinates - displacement).astype(np.float32)))
    return result


def forward_lean(pose, amount):
    coordinates = grid(pose.width)
    _, top, _, bottom = box(pose)
    upper = np.clip((bottom - coordinates[:, :, 1]) / ((bottom - top) * .68), 0, 1)
    coordinates = coordinates.copy()
    coordinates[:, :, 0] -= amount * upper
    return warp(np.asarray(pose), coordinates)


def world_gaits(direction, steps, gait):
    sign = {'e': 1, 'se': .7, 'ne': .7, 'w': -1, 'sw': -.7, 'nw': -.7}.get(direction, 0)
    contact, passing, extended_a, extended_b = (grounded(pose) for pose in gait)
    run_keys = [contact, passing, extended_b, PoseSpan(extended_a, passing).sample(.5)]
    sprint_keys = [extended_a, forward_lean(passing, sign * 5), extended_b,
                   forward_lean(PoseSpan(extended_b, contact).sample(.54), sign * 5)]
    run = sample_keys(run_keys, 16, loop=True)
    sprint = sample_keys(sprint_keys, 16, loop=True)
    for frames, height in ((run, 3), (sprint, 5)):
        for index, frame in enumerate(frames):
            phase = (index * 2 / len(frames)) % 1
            lift = round(height * max(0, sin((phase - .52) * pi / .48))) if phase > .52 else 0
            frames[index] = grounded(frame, lift)
    walk = sample_keys([grounded(pose) for pose in steps], 16, loop=True)
    return walk, run, sprint


def grounded_bridge(first, last, count, key=None):
    route = [grounded(first), grounded(last)] if key is None else [grounded(first), grounded(key), grounded(last)]
    return sample_keys(route, count)


def world_transitions(idle, walk, run, sprint):
    release = release_pose(idle, walk[3])
    clips = {
        'start': sample_keys([idle, release, walk[3], walk[0]], 6),
        'run-start': sample_keys([idle, release, walk[3], run[0]], 6),
        'sprint-start': sample_keys([idle, release, walk[3], sprint[0]], 6),
    }
    for suffix, contact in (('', 0), ('-b', 8)):
        clips.update({
            'stop' + suffix: grounded_bridge(walk[contact], idle, 6),
            'run-stop' + suffix: grounded_bridge(run[contact], idle, 6, release),
            'sprint-stop' + suffix: grounded_bridge(sprint[contact], idle, 8, run[contact]),
            'walk-to-run' + suffix: grounded_bridge(walk[contact], run[contact], 6),
            'walk-to-sprint' + suffix: grounded_bridge(walk[contact], sprint[contact], 6, run[contact]),
            'run-to-sprint' + suffix: grounded_bridge(run[contact], sprint[contact], 6),
        })
    return clips


def airborne(prepare, launch, apex, descend, impact, settle, comeback):
    exit_takeoff = PoseSpan(launch, apex).sample(.32)
    exit_apex = PoseSpan(apex, descend).sample(.30)
    return {
        'takeoff': sample_keys([prepare, launch, exit_takeoff], 6),
        'jump': sample_keys([exit_takeoff, apex, exit_apex], 8),
        'fall': sample_keys([exit_apex, descend, impact], 8),
        'land': grounded_bridge(impact, comeback, 8, settle),
        'hard-landing': sample_keys([impact, compress(impact, .09), settle, comeback], 8),
    }


def world_air(air_keys, idle, walk, run, sprint):
    prepare, launch, apex, impact = air_keys
    descend = PoseSpan(apex, impact).sample(.63)
    brace = PoseSpan(impact, idle).sample(.60)
    clips = airborne(prepare, launch, apex, descend, impact, brace, idle)
    for state, gait in (('walk', walk), ('run', run), ('sprint', sprint)):
        recovery = PoseSpan(impact, gait[3]).sample(.62)
        clips['land-' + state] = grounded_bridge(impact, gait[0], 7, recovery)
    return clips


def runner_air(sheets, direction):
    east = sheets['runner-east'][12:18]
    if direction == 'e':
        return east
    west = sheets['runner-west'][24:28]
    _, _, rise, apex, descend, _ = (ImageOps.mirror(pose) for pose in east)
    return west[0], west[1], rise, apex, descend, west[3]


def runner_motion(sheets, direction, idle, walk, run, sprint, slides, *, air_keys=None):
    prepare, launch, rise, apex, descend, impact = air_keys or runner_air(sheets, direction)
    run, sprint = (sample_keys([grounded(pose) for pose in stream], 32, loop=True) for stream in (run, sprint))
    for frames in (run, sprint):
        for index, frame in enumerate(frames):
            phase = (index * 2 / len(frames)) % 1
            lift = round(3 * max(0, sin((phase - .5) * 2 * pi))) if phase > .5 else 0
            frames[index] = grounded(frame, lift)
    slide_recovery = {f'slide-exit-{index}': grounded_bridge(pose, run[0], 6, prepare)
                      for index, pose in enumerate(slides[:-1])}
    clips = airborne(prepare, launch, apex, descend, impact, prepare, run[0])
    clips['takeoff'] = sample_keys([prepare, launch, rise, clips['jump'][0]], 6)
    clips.update({
        'idle': breathe(idle), 'walk': walk, 'run': run, 'sprint': sprint,
        'run-start': sample_keys([idle, release_pose(idle, walk[3]), walk[3], run[0]], 6),
        'slide': slides, 'slide-enter': slides[:4],
        'slide-exit': grounded_bridge(slides[-1], run[0], 6, prepare), **slide_recovery,
        'run-to-sprint': grounded_bridge(run[0], sprint[0], 6),
        'run-to-sprint-b': grounded_bridge(run[16], sprint[16], 6),
    })
    return clips
