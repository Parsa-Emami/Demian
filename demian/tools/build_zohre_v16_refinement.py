import argparse
import json
from pathlib import Path

from PIL import Image, ImageOps

from build_zohre_v16 import (
    CANDIDATE, CELL, CHARACTER, DIRECTIONS, FLOOR, HEIGHT, ROOT, SOURCE, VARIANTS,
    clip_with_frames, frame_ids, pack, sha256, write_json,
)

SOURCE = SOURCE / 'refinement'
CANDIDATE = CANDIDATE / 'refinement'
BASE = 'e2ada6b76355877789850bfa031b12739e8c10ab'
ROLLBACK = (
    'manifests/character_manifest_v4-v16.json',
    'manifests/zohre_identity_contract_v16.json',
    'manifests/zohre_animation_manifest_v16.json',
    'dino-run-v16/atlas.json',
    'dino-run-v16/sprites.webp',
    'zohre-preview-v16.png',
    *(f'zohre-atlas-v16-{variant}.json' for variant in VARIANTS),
    *(f'zohre-spritesheet-v16-{variant}.png' for variant in VARIANTS),
)
MIRRORED = {'sw': 'se', 'w': 'e', 'nw': 'ne'}
RUNNER_CLEARANCE_PX = 40


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


class RefinementArt:
    def __init__(self, layout):
        self.layout = layout
        self.frames = {}
        self.origins = {}
        self.boards = {}

    def pose(self, name, board, index, *, mirror=False, lift=0, center=None):
        record = self.layout['boards'][board]
        if board not in self.boards:
            sheet = SOURCE / f'{board}.webp'
            if sha256(sheet) != record['sha256']:
                raise ValueError(f'Source image hash changed: {sheet}')
            with Image.open(sheet) as image:
                self.boards[board] = [image.crop(bounds) for bounds in record['cells']]
        source = self.boards[board][index]
        scale = CELL * HEIGHT / record['standingHeightPx']
        sprite = source.resize(
            (round(source.width * scale), round(source.height * scale)),
            Image.Resampling.LANCZOS,
        )
        anchor = (sprite.width - 1) * (0.5 if center is None else center)
        if mirror:
            sprite = ImageOps.mirror(sprite)
            anchor = sprite.width - 1 - anchor
        origin = (round(CELL / 2 - anchor), FLOOR - sprite.height - lift)
        if min(origin) < 1 or origin[0] + sprite.width >= CELL:
            raise ValueError(f'Pose exceeds the untrimmed canvas: {name}')
        frame = Image.new('RGBA', (CELL, CELL))
        frame.paste(sprite, origin)
        self.frames[name] = frame
        self.origins[name] = {
            'board': board, 'cell': index, 'mirrored': mirror, 'sourceScale': round(scale, 6),
            'sourceCenterX': center, 'poseLiftPx': lift,
        }
        return name

    def reuse(self, atlas_path, atlas, clips):
        names = dict.fromkeys(name for clip in clips.values() for name in frame_ids(clip))
        with Image.open(atlas_path.parent / atlas['meta']['image']) as texture:
            for name in names:
                if name in self.frames:
                    continue
                region = atlas['frames'][name]
                x, y, w, h = (region[key] for key in ('x', 'y', 'w', 'h'))
                self.frames[name] = texture.crop((x, y, x + w, y + h)).resize(
                    (CELL, CELL), Image.Resampling.LANCZOS,
                )
                self.origins[name] = {
                    'activeV16Atlas': atlas_path.relative_to(CHARACTER).as_posix(),
                    'activeV16Frame': name,
                }


def directional(clip, directions):
    return clip_with_frames(clip, directions['e'], directions)


def refine_world(art, baseline):
    clips = dict(baseline['animations'])
    idle = clips['idle']['framesByDirection']
    jump_views = {
        's': ('world-cardinal', (0, None, 1, 2)),
        'n': ('world-cardinal', (4, None, 5, 6)),
        'e': ('world-cardinal', (8, None, 9, 10)),
        'se': ('world', (0, 1, 2, 3)),
        'ne': ('world', (12, 13, 14, 12)),
    }
    slides = {
        's': ('world-cardinal', (3,)),
        'n': ('world-cardinal', (7,)),
        'e': ('runner-air', (12, 11, 13)),
        'se': ('world', (6, 7)),
        'ne': ('world', (15,)),
    }
    new_clips = {state: {} for state in ('sprint', 'takeoff', 'jump', 'fall', 'land', 'slide', 'crouch')}
    for direction in DIRECTIONS:
        view = MIRRORED.get(direction, direction)
        mirror = view != direction
        board, cells = jump_views[view]
        pose_names = [
            art.pose(f'v16_air_{direction}_{index}', board, cell, mirror=mirror,
                     lift=2 if index == 2 else 0)
            if cell is not None else idle[direction][0]
            for index, cell in enumerate(cells)
        ]
        prep, extend, apex, land = pose_names
        still = idle[direction][0]
        run_contact = clips['run']['framesByDirection'][direction][0]
        new_clips['takeoff'][direction] = [still, prep, extend] if cells[1] is not None else [still, prep, prep]
        new_clips['jump'][direction] = [extend if cells[1] is not None else prep, apex]
        new_clips['fall'][direction] = [apex, land]
        new_clips['land'][direction] = [land, prep, run_contact]
        new_clips['crouch'][direction] = [prep]
        board, slide_cells = slides[view]
        new_clips['slide'][direction] = [
            art.pose(f'v16_slide_{direction}_{index}', board, slide_cell, mirror=mirror)
            for index, slide_cell in enumerate(slide_cells)
        ]
        if view == 'e':
            board, sprint_cells = 'runner', (8, 9, 10, 11, 12, 13, 14, 15)
        else:
            board, first = 'world-sprint', {'s': 0, 'n': 4, 'se': 8, 'ne': 12}[view]
            sprint_cells = range(first, first + 4)
        new_clips['sprint'][direction] = [
            art.pose(f'v16_sprint_{direction}_{index}', board, cell, mirror=mirror,
                     lift=2 if index % 2 else 0)
            for index, cell in enumerate(sprint_cells)
        ]
    for state, directions in new_clips.items():
        common_count = max(map(len, directions.values()))
        aligned = {direction: [names[index * len(names) // common_count] for index in range(common_count)]
                   for direction, names in directions.items()}
        clips[state] = directional(clips[state], aligned)

    clear = art.pose('v16_emote_neutral_s', 'world-cardinal', 12)
    blink = art.pose('v16_emote_blink_s', 'world-cardinal', 13)
    wave = art.pose('v16_emote_wave_s', 'world-cardinal', 14)
    win = art.pose('v16_emote_win_s', 'world-cardinal', 15)
    diagonal_blink = art.pose('v16_emote_blink_se', 'world', 8)
    mirrored_blink = art.pose('v16_emote_blink_sw', 'world', 8, mirror=True)
    blink_poses = {'s': (clear, blink), 'se': (idle['se'][0], diagonal_blink),
                   'sw': (idle['sw'][0], mirrored_blink)}
    blink_directions = {}
    for direction in DIRECTIONS:
        eyes_open, eyes_closed = blink_poses.get(direction, (idle[direction][0], idle[direction][0]))
        blink_directions[direction] = [eyes_open, eyes_open, eyes_open, eyes_open, eyes_closed, eyes_open]
    clips['blink'] = directional(clips['blink'], blink_directions)
    for state in ('ready', 'breathe'):
        clips[state] = directional(clips[state], idle)

    greet = art.pose('v16_emote_greet_se', 'world', 9)
    greet_high = art.pose('v16_emote_wave_se', 'world', 10)
    pickup = art.pose('v16_emote_pickup_se', 'world', 11)
    clips['wave'] = clip_with_frames(clips['wave'], [clear, wave, wave, clear], {
        's': [clear, wave, wave, clear],
        'se': [idle['se'][0], greet, greet_high, idle['se'][0]],
    })
    clips['interact'] = clip_with_frames(clips['interact'], [idle['se'][0], greet, pickup, greet, idle['se'][0]])
    for state in ('celebrate', 'win'):
        clips[state] = clip_with_frames(clips[state], [clear, win, win, clear])
    return clips


def refine_runner(art, baseline, world, world_art):
    clips = dict(baseline['animations'])
    for state in ('wave', 'celebrate', 'win'):
        clips[state] = world[state]
        for name in frame_ids(clips[state]):
            art.frames[name] = world_art.frames[name]
            art.origins[name] = world_art.origins[name]
    runner_sources = {
        'run': ('runner', tuple(range(8)), (0.50, 0.51, 0.50, 0.52, 0.51, 0.50, 0.50, 0.54)),
        'sprint': ('runner', tuple(range(8, 16)), (0.54, 0.51, 0.50, 0.56, 0.56, 0.51, 0.53, 0.58)),
        'slide': ('runner-air', (12, 11, 13), (0.38, 0.38, 0.38)),
        'crouch': ('runner-air', (0,), (0.50,)),
    }
    for state, (board, cells, centers) in runner_sources.items():
        directions = {}
        for direction in ('e', 'w'):
            directions[direction] = [
                art.pose(f'v16_runner_{state}_{direction}{index}', board, cell, mirror=direction == 'w',
                         lift=3 if state in ('run', 'sprint') and index % 4 == 3 else 0,
                         center=center)
                for index, (cell, center) in enumerate(zip(cells, centers, strict=True))
            ]
        clips[state] = {**clip_with_frames(clips[state], directions['e']),
                        'framesRight': directions['e'], 'framesLeft': directions['w']}
    air = {
        direction: [
            art.pose(f'v16_runner_air_{direction}{i}', 'runner-air', i, mirror=direction == 'w')
            for i in range(7)
        ]
        for direction in ('e', 'w')
    }
    for state, indices in {'takeoff': (0, 1, 2), 'jump': (2, 3, 4), 'fall': (4, 5), 'land': (6, 0)}.items():
        right = [air['e'][index] for index in indices]
        left = [air['w'][index] for index in indices]
        if state == 'land':
            right.append(clips['run']['framesRight'][0])
            left.append(clips['run']['framesLeft'][0])
        clips[state] = {**clip_with_frames(clips[state], right), 'framesRight': right, 'framesLeft': left}
    return clips


def build(output):
    layout = read_json(SOURCE / 'layout.json')
    world_path = CHARACTER / 'zohre-atlas-v16-detail.json'
    runner_path = CHARACTER / 'dino-run-v16/atlas.json'
    world_base, runner_base = read_json(world_path), read_json(runner_path)
    world_art, runner_art = RefinementArt(layout), RefinementArt(layout)
    world = refine_world(world_art, world_base)
    world_art.reuse(world_path, world_base, world)
    runner = refine_runner(runner_art, runner_base, world, world_art)
    runner_art.reuse(runner_path, runner_base, runner)
    targets = {
        variant: pack(output, variant, cell, world_art, world, world_base)
        for variant, cell in VARIANTS.items()
    }
    targets['runner'] = pack(output / 'runner', 'runner', 96, runner_art, runner, runner_base)
    portrait = output / 'zohre-preview-v16.png'
    card = world_art.boards['world-cardinal'][12]
    card.thumbnail((208, 208), Image.Resampling.LANCZOS)
    preview = Image.new('RGBA', (224, 224))
    preview.paste(card, ((224 - card.width) // 2, 211 - card.height))
    preview.save(portrait, optimize=True)
    write_json(output / 'candidate.json', {
        'schemaVersion': 1, 'slug': 'zohre', 'packVersion': 16, 'active': False,
        'sourceLayoutSha256': sha256(SOURCE / 'layout.json'),
        'referenceSha256': layout['referenceSha256'],
        'portrait': {'image': portrait.name, 'sha256': sha256(portrait)},
        'variants': targets,
        'provenance': {'world': world_art.origins, 'runner': runner_art.origins},
        'rollback': {'baseCommit': BASE, 'slug': 'zohre', 'packVersion': 16,
                     'assets': {name: sha256(CHARACTER / name) for name in ROLLBACK}},
        'gates': {
            'independentArtReview': 'pending', 'physicalAndroidAndIphone': 'not-tested',
            'physicalPerformance': 'not-tested', 'fullV16MotionTargets': 'incomplete',
        },
    })


def install_preview(public):
    from shutil import copyfile

    target = (public / 'assets/characters/zohre').resolve()
    if target == CHARACTER or target.is_relative_to(ROOT):
        raise ValueError('Use the public directory of a separate preview worktree')
    descriptor = read_json(CANDIDATE / 'candidate.json')
    for name, digest in descriptor['rollback']['assets'].items():
        if sha256(target / name) != digest:
            raise ValueError(f'Preview worktree baseline differs: {name}')
    for variant, entry in descriptor['variants'].items():
        atlas = read_json(CANDIDATE / entry['atlas'])
        source_image = CANDIDATE / entry['image']
        if variant == 'runner':
            atlas_path = target / 'dino-run-v16/atlas.json'
            image_path = target / 'dino-run-v16/sprites.webp'
            copyfile(source_image, image_path)
        else:
            atlas_path = target / entry['atlas']
            image_path = (target / entry['image']).with_suffix('.png')
            with Image.open(source_image) as image:
                image.save(image_path, optimize=True)
        atlas['meta']['image'] = image_path.name
        atlas['meta']['imageRevision'] = sha256(image_path)
        write_json(atlas_path, atlas, compact=True)
    portrait = descriptor['portrait']['image']
    copyfile(CANDIDATE / portrait, target / portrait)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, default=CANDIDATE)
    parser.add_argument('--preview-public', type=Path)
    args = parser.parse_args()
    if args.preview_public:
        install_preview(args.preview_public)
    else:
        build(args.out)
