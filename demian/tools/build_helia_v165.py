import argparse
from pathlib import Path

import numpy as np

from build_helia_v16 import read
from build_helia_v164 import build as build_refinement, distinct_keys, revise_routes, sample, signature
from build_helia_v16_rebuild import ART
from helia_motion_art import box, grid, warp


SPEC = ART / 'v16.5.json'


def sprint_pose(pose, forward, drop, sway):
    _, top, _, ground = box(pose)
    height = ground - top
    coordinates = grid(pose.width)
    row = coordinates[:, :, 1]
    weight = np.clip((top + .78 * height - row) / (.40 * height), 0, 1)
    weight = weight * weight * (3 - 2 * weight)
    hips = np.clip(1 - np.abs((row - top) / height - .64) / .16, 0, 1)
    x = coordinates[:, :, 0] - forward * weight - sway * hips
    y = row - drop * weight
    pitched = warp(np.asarray(pose), np.stack((x, y), axis=-1).astype(np.float32))
    head_bottom = top + round(.28 * height)
    foot_top = top + round(.83 * height)
    assert pitched.crop((0, foot_top, pose.width, pose.height)).tobytes() == pose.crop(
        (0, foot_top, pose.width, pose.height)).tobytes()
    assert pitched.crop((forward, top + drop, pose.width + forward, head_bottom + drop)).tobytes() == pose.crop(
        (0, top, pose.width, head_bottom)).tobytes()
    assert box(pitched)[3] == ground
    return pitched


def apply_motion(atlas, artwork, motion):
    modified = revise_routes(atlas, artwork)
    if atlas['meta']['variant'] == 'runner':
        return modified
    animations = atlas['animations']
    directions = animations['sprint']['framesByDirection']
    phases = motion['halfCycle']
    exposures = [key['exposure'] for key in phases]
    assert exposures == [0, 2, 4, 5, 7] and set(directions) == set(motion['projection'])
    cell_scale = atlas['meta']['frameSize']['w'] / 160
    xs = [*exposures, 8]
    pitch, compression = ([*(key[channel] for key in phases), phases[0][channel]]
                          for channel in ('pitch', 'compression'))

    def poses(state, direction):
        return [artwork[name] for name in animations[state]['framesByDirection'][direction]]

    def replace(state, direction, frames):
        clip = animations[state]
        names = clip['framesByDirection'][direction]
        if len(frames) != len(names):
            names = [f'world_{direction}_{state}-{index:02d}' for index in range(len(frames))]
            clip['framesByDirection'][direction] = names
        artwork.update(zip(names, frames, strict=True))
        modified.setdefault(state, {})[direction] = len(distinct_keys(frames))

    for direction in directions:
        run, source = (poses(state, direction) for state in ('run', 'sprint'))
        x, y = motion['projection'][direction]
        sprint = []
        for index, frame in enumerate(source):
            phase = index % 8
            forward = round(x * cell_scale * np.interp(phase, xs, pitch))
            drop = round(y * cell_scale * np.interp(phase, xs, compression))
            sway = (1 if index < 8 else -1) * cell_scale * np.sin(phase * np.pi / 8) * 2 if x or y else 0
            sprint.append(sprint_pose(frame, forward, drop, sway))
        assert len(distinct_keys(sprint)) == len(source), (direction, atlas['meta']['variant'])
        assert sum(signature(a) != signature(b) for a, b in zip(run, sprint, strict=True)) >= 14, direction
        replace('sprint', direction, sprint)

        def reanchor(state, index, clip, exposure):
            route = animations[state]
            names = list(route['framesByDirection'][direction])
            names[index] = animations[clip]['framesByDirection'][direction][exposure]
            route['framesByDirection'][direction] = names
            modified.setdefault(state, {})[direction] = len(distinct_keys(poses(state, direction)))

        for suffix, contact in (('', 0), ('-b', 8)):
            for gait in ('walk', 'run'):
                state = gait + '-to-sprint' + suffix
                reanchor(state, 0, gait, contact)
                reanchor(state, -1, 'sprint', contact)
            reanchor('sprint-stop' + suffix, 0, 'sprint', contact)
            reanchor('sprint-stop' + suffix, -1, 'idle', 0)
        for route in ('sprint-start', 'land-sprint'):
            reanchor(route, -1, 'sprint', 0)

        crawl = poses('crawl', direction)
        frames = sample(crawl, len(crawl) * 2, loop=True)
        frames[::2] = crawl
        replace('crawl', direction, frames)

    for state in modified:
        clip = animations[state]
        clip['fps'] *= len(clip['framesByDirection']['e']) / len(clip['frames'])
        clip['frames'] = clip['framesByDirection']['e']
    return modified


def build(output):
    motion = read(SPEC)['sprint']
    build_refinement(output, spec_path=SPEC, refine=lambda atlas, artwork: apply_motion(atlas, artwork, motion))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path)
    build(parser.parse_args().out)
