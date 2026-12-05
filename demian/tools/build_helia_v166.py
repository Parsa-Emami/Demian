import argparse
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from build_helia_v16 import digest, read
from build_helia_v164 import build as build_refinement, sample, visible_signature
from build_helia_v165 import SPEC as LOCOMOTION_SPEC, apply_motion, sprint_pose
from build_helia_v16_rebuild import ART, RUNTIME
from helia_motion_art import box, grid, grounded, warp


SPEC = ART / 'v16.6.json'
TARGETS = {'turn': 6, 'crouch': 6, 'crawl-idle': 4, 'slide': 8, 'dodge': 8, 'wave': 8, 'celebrate': 12, 'win': 12}
RUNNER_TARGETS = {'turn': 6, 'obstacle-hit': 8, 'defeat': 12, 'record-break': 16}
WAVE_SIDE = {'s': -1, 'se': -1, 'e': 1, 'ne': 1, 'n': 1, 'nw': -1, 'w': -1, 'sw': 1}


def load_action_keys(descriptor):
    path = ART / descriptor['path']
    if digest(path) != descriptor['sha256']:
        raise ValueError('Helia action key source differs from the recorded artwork')
    with Image.open(path) as source:
        width, height = descriptor['grid']
        assert source.size == (160 * width, 160 * height)
        return {
            direction: [source.crop((x * 160, y * 160, (x + 1) * 160, (y + 1) * 160)).convert('RGBA')
                        for x in range(width)]
            for y, direction in enumerate(descriptor['directions'])
        }


def match_palette(pose, palette):
    rgba = np.array(pose)
    mask = rgba[:, :, 3] != 0
    pixels, indices = np.unique(rgba[mask, :3], return_inverse=True, axis=0)
    distance = pixels[:, None, :].astype(np.int32) - palette[None, :, :3].astype(np.int32)
    rgba[mask] = palette[np.argmin(np.sum(distance ** 2, axis=2), axis=1)][indices]
    return Image.fromarray(rgba)


def wave_arc(pose, side, shift):
    left, top, right, bottom = box(pose)
    coordinates = grid(pose.width)
    x, y = coordinates[:, :, 0], coordinates[:, :, 1]
    width, height = right - left, bottom - top
    center = (left + right) / 2
    distance = side * (x - center)
    outside = np.clip((distance - width * .20) / (width * .20), 0, 1)
    upper = np.clip((top + .54 * height - y) / (.21 * height), 0, 1)
    motion = outside * upper
    return warp(np.asarray(pose), np.stack((x - side * shift * motion, y + shift * .72 * motion), axis=-1))


def visible_components(pose):
    alpha = (np.asarray(pose)[:, :, 3] > 32).astype(np.uint8)
    _, _, stats, _ = cv2.connectedComponentsWithStats(alpha, connectivity=8)
    areas = sorted(stats[1:, cv2.CC_STAT_AREA], reverse=True)
    return sum(areas[1:]), sum(areas)


def between(first, last):
    return sample([first, last], 3)[1]


def register_routes(atlas, artwork, direction, routes, targets, modified):
    variant = atlas['meta']['variant']
    animations = atlas['animations']
    for state, frames in routes.items():
        found = len({visible_signature(frame) for frame in frames})
        if len(frames) != targets[state] or found != targets[state]:
            raise ValueError(f'{variant}/{direction}/{state}: {found} distinct poses')
        for frame in frames:
            detached, pixels = visible_components(frame)
            if detached > max(3, round(pixels * .018)):
                raise ValueError(f'{variant}/{direction}/{state}: {detached} detached pixels')
        prefix = f'side_{state}_{direction}' if variant == 'runner' else f'world_{direction}_{state}'
        names = [f'{prefix}-v166-{index:02d}' for index in range(len(frames))]
        animations[state]['framesByDirection'][direction] = names
        artwork.update(zip(names, frames, strict=True))
        modified.setdefault(state, {})[direction] = found


def runner_actions(atlas, artwork, modified):
    animations = atlas['animations']
    unit = atlas['meta']['frameSize']['w'] / 160
    for direction, facing in (('e', 1), ('w', -1)):
        def poses(state):
            return [artwork[name] for name in animations[state]['framesByDirection'][direction]]

        def brace(pose, pitch=0, drop=0, sway=0):
            return sprint_pose(pose, facing * round(pitch * unit), round(drop * unit), facing * sway * unit)

        idle = poses('idle')
        crouch = poses('crouch')[0]
        contact = poses('run')[0]
        collision, *_, impact = poses('obstacle-hit')
        fist = poses('record-break')[8]
        recoil = brace(collision, -7, 4)
        accept = brace(crouch, -3, 5)
        compression = brace(impact, -5, 9)
        prepare = brace(idle[0], -3, 7)
        arm_drive = between(prepare, fist)
        release = between(brace(fist, 4, 3), idle[3])
        routes = {
            'turn': [idle[0], between(idle[0], crouch), crouch, brace(crouch, 4, 5),
                     between(crouch, contact), contact],
            'obstacle-hit': [collision, recoil, between(recoil, accept), accept,
                             compression, brace(impact, -3, 6), brace(impact, 0, 3), impact],
            'defeat': [collision, recoil, between(recoil, accept), accept, brace(impact, -6, 6),
                       compression, brace(impact, -4, 8), brace(impact, -2, 6), impact,
                       brace(impact, 1, 3), brace(impact, 2, 5), brace(impact, 0, 7)],
            'record-break': [idle[0], brace(idle[0], -2, 3), prepare, arm_drive,
                             between(arm_drive, fist), fist, brace(fist, 2, -3), brace(fist, 3, 1),
                             brace(fist, 1, 3), brace(fist, -3, 1), brace(fist, 4, 3), release,
                             between(release, idle[3]), brace(idle[3], 2, 4), idle[3], idle[5]],
        }
        register_routes(atlas, artwork, direction, routes, RUNNER_TARGETS, modified)
    for state in RUNNER_TARGETS:
        animations[state]['frames'] = animations[state]['framesByDirection']['e']
    return modified


def revise_actions(atlas, artwork, motion, action_keys):
    modified = apply_motion(atlas, artwork, motion)
    if atlas['meta']['variant'] == 'runner':
        return runner_actions(atlas, artwork, modified)
    animations = atlas['animations']
    directions = animations['idle']['framesByDirection']
    cell = atlas['meta']['frameSize']['w']
    unit = cell / 160
    with Image.open(RUNTIME / atlas['meta']['image']) as image:
        image.apply_transparency()
        palette = np.asarray(image.getpalette('RGBA'), dtype=np.uint8).reshape(-1, 4)
    palette = palette[palette[:, 3] == 255]

    def poses(state, direction):
        return [artwork[name] for name in animations[state]['framesByDirection'][direction]]

    def settle(pose, drop, sway=0):
        return sprint_pose(pose, 0, round(drop * unit), sway * unit)

    for direction in directions:
        idle = poses('idle', direction)[0]
        crouch_keys = poses('crouch', direction)
        crouch = crouch_keys[0]
        crawl = poses('crawl-idle', direction)[0]
        slide = poses('slide', direction)[1]
        turn = poses('turn', direction)
        wave = max(poses('wave', direction), key=lambda frame: box(frame)[2] - box(frame)[0])
        fist = poses('win', direction)[-3]
        reach, contact, recover, palm, fist_ready = (grounded(match_palette(
            pose.resize((cell, cell), Image.Resampling.NEAREST), palette)) for pose in action_keys[direction])
        wave_out = wave_arc(wave, WAVE_SIDE[direction], 9 * unit)
        wave_in = wave_arc(wave, WAVE_SIDE[direction], -7 * unit)
        dip = settle(idle, 9)
        rest_wave = poses('idle', direction)[-1]
        wave_frames = [idle, between(idle, palm), palm, wave_out, wave_in, wave,
                       between(wave_in, palm), rest_wave]
        if direction in ('ne', 'nw'):
            palm = wave_arc(wave, WAVE_SIDE[direction], -13 * unit)
            fist_ready = settle(idle, 6, 4)
            wave_frames = [idle, between(idle, wave), wave, wave_out, wave_in,
                           between(wave_in, wave_out), between(wave_in, idle), rest_wave]
        drive = settle(fist, 4, 3)
        peak = settle(fist, 0, -4)
        braced = settle(reach, 6, -2)
        routes = {
            'turn': [*turn[:3], settle(turn[2], 7, 3), turn[4], idle],
            'crouch': [*crouch_keys, settle(crouch, 4, 3), settle(crouch, 2, -3)],
            'crawl-idle': [crawl, settle(crawl, 4, 2), settle(crawl, 7), settle(crawl, 4, -2)],
            'slide': [crouch, between(crouch, contact), contact, settle(slide, 6, -4 * WAVE_SIDE[direction]), slide,
                      between(slide, recover), recover, between(recover, crouch)],
            'dodge': [between(idle, reach), reach, braced, between(braced, recover),
                      recover, between(recover, poses('walk', direction)[0]), poses('walk', direction)[0], idle],
            'wave': wave_frames,
            'celebrate': [idle, between(idle, dip), dip, palm, wave_out, wave,
                          between(wave, fist_ready), fist_ready, fist, peak, between(peak, palm), poses('idle', direction)[-1]],
            'win': [idle, between(idle, dip), dip, fist_ready, drive, fist, peak,
                    settle(fist, 3, -4), settle(fist, 6, -2), settle(fist, 3, 5),
                    between(drive, fist_ready), poses('idle', direction)[-1]],
        }
        register_routes(atlas, artwork, direction, routes, TARGETS, modified)

    for state in TARGETS:
        clip = animations[state]
        old_count = len(clip['frames'])
        clip['frames'] = clip['framesByDirection']['e']
        clip['fps'] *= len(clip['frames']) / old_count
    return modified


def build(output):
    spec = read(SPEC)
    action_keys = load_action_keys(spec['additionalSource'])
    motion = read(LOCOMOTION_SPEC)['sprint']
    build_refinement(output, spec_path=SPEC,
                     refine=lambda atlas, artwork: revise_actions(atlas, artwork, motion, action_keys))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path)
    build(parser.parse_args().out)
