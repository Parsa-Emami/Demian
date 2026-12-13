from functools import lru_cache
from math import pi, sin

import cv2
import numpy as np
from PIL import Image

from build_helia_v16 import clean_raster, read, sheet
from build_helia_v164 import visible_signature
from build_helia_v166_final import BRIDGES, bridge_frames
from build_helia_v165 import SPEC, sprint_pose
from build_helia_v16_rebuild import ART, LAYOUT, rows, with_mirrors
from helia_motion_art import PoseSpan, forward_lean, grounded, runner_motion, sample_keys
from helia_v169_slide import RISE, SLIDE, RunnerSlide

GAITS = ('walk', 'run', 'sprint')
SIDES = ('e', 'w')


@lru_cache(maxsize=1)
def runner_strides():
    layout = read(LAYOUT)['sheets']
    sheets = {name: sheet(spec, ART) for name, spec in layout.items() if name.startswith('runner-')}
    right, left = sheets['runner-east'], sheets['runner-west']
    output = {}
    for d, run, sprint, slides in (
        ('e', right[:12], sheets['runner-east-sprint'], sheets['runner-slide'][:8]),
        ('w', left[:12], left[12:24], sheets['runner-slide'][8:]),
    ):
        clips = runner_motion(sheets, d, run[0], run, run, sprint, slides)
        for state in ('run', 'sprint'):
            output[d, state] = clips[state]
    return output


def directional_gaits(direction, steps, gait):
    sign = {'e': 1, 'se': .7, 'ne': .7, 'w': -1, 'sw': -.7, 'nw': -.7}.get(direction, 0)
    contact, passing, extended_a, extended_b = (grounded(pose) for pose in gait)
    run_keys = [contact, passing, extended_b, PoseSpan(extended_a, passing).sample(.5)]
    sprint_keys = [extended_a, forward_lean(passing, sign * 5), extended_b,
                   forward_lean(PoseSpan(extended_b, contact).sample(.54), sign * 5)]
    run = sample_keys(run_keys, 32, loop=True)
    sprint = sample_keys(sprint_keys, 32, loop=True)
    for frames, height in ((run, 3), (sprint, 5)):
        for index, frame in enumerate(frames):
            phase = (index * 2 / len(frames)) % 1
            lift = round(height * max(0, sin((phase - .52) * pi / .48))) if phase > .52 else 0
            frames[index] = grounded(frame, lift)
    walk = sample_keys([grounded(pose) for pose in steps], 32, loop=True)
    return walk, run, sprint


@lru_cache(maxsize=1)
def native_strides():
    layout = read(LAYOUT)
    sheets = {name: sheet(layout['sheets'][name], ART) for name in ('world-walk', 'world-gait')}
    steps = with_mirrors(rows(sheets, layout, 'world-walk'))
    gait = rows(sheets, layout, 'world-gait')
    pitch = read(SPEC)['sprint']
    cycle = pitch['halfCycle']
    times = [key['exposure'] for key in cycle] + [8]
    def sample(channel, phase):
        return np.interp(phase, times, [key[channel] for key in cycle + cycle[:1]])

    output = runner_strides().copy()
    for d in steps:
        walk, run, sprint = directional_gaits(d, steps[d], gait[d])
        output[d, 'walk'] = walk
        if d in SIDES:
            continue
        output[d, 'run'] = run
        x, y = pitch['projection'][d]
        for i, frame in enumerate(sprint):
            phase = i / 2 % 8
            sway = (1 if i < 16 else -1) * np.sin(phase * np.pi / 8) * 2 if x or y else 0
            sprint[i] = sprint_pose(frame, round(x * sample('pitch', phase)), round(y * sample('compression', phase)), sway)
        output[d, 'sprint'] = sprint
    return output


def indexed_pose(pose, cell, palette):
    pixels = np.asarray(clean_raster(pose, cell))
    visible = pixels[:, :, 3] != 0
    output = np.zeros_like(pixels)
    _, nearest = cv2.batchDistance(pixels[visible], palette, cv2.CV_32S, normType=cv2.NORM_L2SQR, K=1)
    output[visible] = palette[nearest[:, 0]]
    return Image.fromarray(output)


def assign(clip, direction, names):
    clip['framesByDirection'][direction] = names
    if direction == 'e':
        clip['fps'] *= len(names) / len(clip['frames'])
        clip['frames'] = names


def set_contacts(atlas, art, d):
    clips = atlas['animations']
    def route(name):
        return clips[name]['framesByDirection'][d]

    for transition, bridge in atlas['motion']['transitionClips'].items():
        before, after = transition.split(':')
        for index, suffix in ((0, ''), (16, '-b')):
            if suffix and before == 'idle':
                continue
            name = bridge + suffix
            names = route(name).copy()
            names[0] = route(before)[0 if before == 'idle' else index]
            names[-1] = route(after)[0 if after == 'idle' else index]
            if name in BRIDGES and len({visible_signature(art[k]) for k in names}) < len(names):
                a, i, b, j = BRIDGES[name]
                keys = [names[0], route(a)[2 * i], route(b)[2 * j], names[-1]]
                fill = bridge_frames([art[key] for key in keys], len(names))
                art.update(zip(names[1:-1], fill[1:-1], strict=True))
            assign(clips[name], d, names)
    for gait in GAITS:
        landing = 'land-' + gait
        assign(clips[landing], d, [*route(landing)[:-1], route(gait)[0]])


def world_routes(atlas, art, original):
    clips = atlas['animations']
    cell = atlas['meta']['frameSize']['w']
    original.apply_transparency()
    colors = np.asarray(original.getpalette('RGBA'), dtype=np.uint8).reshape(-1, 4)
    palette = colors[colors[:, 3] > 0]
    for d in clips['walk']['framesByDirection']:
        for gait in GAITS:
            clip = clips[gait]
            names = clip['framesByDirection'][d]
            master = native_strides()[d, gait]
            frames = [indexed_pose(pose, cell, palette) if i % 2 or (d in SIDES and gait != 'walk')
                      else art[names[i // 2]] for i, pose in enumerate(master)]
            for i in (0, 16):
                frames[i] = grounded(frames[i])
                if gait == 'sprint' and frames[i] == art[clips['run']['framesByDirection'][d][i]]:
                    frames[i] = grounded(indexed_pose(master[i], cell, palette))
                    if frames[i] == frames[i + 1]:
                        frames[i] = sprint_pose(frames[i], 0, 1, 0)
            ids = [f'world_{d}_{gait}-v169-{i:02d}' for i in range(32)]
            art.update(zip(ids, frames, strict=True))
            assign(clip, d, ids)
            clip['contactFrames'] = [0, 16]
            if d in SIDES:
                side = atlas['sideViewAnimations'][gait]
                assign(side, d, ids)
                side['contactFrames'] = [0, 16]
        assign(clips['salute'], d, clips['wave']['framesByDirection'][d])
        set_contacts(atlas, art, d)


def runner_routes(atlas, art):
    clips = atlas['animations']
    original = art[clips['slide']['framesByDirection']['e'][0]]
    for d in SIDES:
        def store(state, frames):
            names = [f'side_{state}_{d}_v169_{i:03d}' for i in range(len(frames))]
            art.update(zip(names, frames, strict=True))
            assign(clips[state], d, names)

        keys = clips['walk']['framesByDirection'][d]
        walking = [clean_raster(pose, 96) if i % 2 else art[keys[i // 2]]
                   for i, pose in enumerate(native_strides()[d, 'walk'])]
        store('walk', walking)
        clips['walk']['contactFrames'] = [0, 16]
        start = clips['run-start']['framesByDirection'][d]
        assign(clips['ready'], d, [clips['idle']['framesByDirection'][d][0], start[1],
                                    clips['crouch']['framesByDirection'][d][0], start[2]])
        run = art[clips['run']['framesByDirection'][d][0]]
        rig = RunnerSlide(run, original, d)
        slides = [rig.pose(*key) for key in SLIDE]
        store('slide', slides)
        store('slide-enter', slides[:4])
        recovery = [rig.pose(*key) for key in RISE]
        deep = rig.pose((39, 79), 42, 20, -20, 60, None)
        for state, start in zip(atlas['motion']['slideExitClips'], slides, strict=True):
            first = deep if start.getbbox()[1] >= 46 else recovery[0]
            store(state, [start, first, *recovery[1:], run])
            clips[state]['uniformExposures'] = True
