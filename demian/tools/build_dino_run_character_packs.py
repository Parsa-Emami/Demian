import argparse
import hashlib
import json
import math
from pathlib import Path

from PIL import Image

from build_character_pack_v15 import aligned_tween


ROOT = Path(__file__).resolve().parents[1]
CHARACTERS = ROOT / 'public/assets/characters'
RUNNERS = ('darya', 'uzudi')
CELL = 96
SOURCE_COLUMNS = 4
SOURCE_ROWS = 8


def read_atlas(slug, version=15):
    return json.loads((CHARACTERS / slug / f'{slug}-atlas-v{version}-mobile.json').read_text(encoding='utf-8'))


def load_poses(source, rows=SOURCE_ROWS):
    with Image.open(source) as sheet:
        if sheet.size != (SOURCE_COLUMNS * CELL, rows * CELL):
            raise ValueError(f'{source}: expected {SOURCE_COLUMNS} columns and {rows} rows of {CELL}px cells')
        return [
            sheet.crop((x, y, x + CELL, y + CELL)).convert('RGBA')
            for y in range(0, sheet.height, CELL)
            for x in range(0, sheet.width, CELL)
        ]


def inbetweens(poses, steps=2):
    frames = []
    for i, pose in enumerate(poses):
        next_pose = poses[(i + 1) % len(poses)]
        frames.append(pose)
        frames.extend(aligned_tween(pose, next_pose, step / steps) for step in range(1, steps))
    return frames


def breathing(frame, pivot):
    baseline = round(pivot * CELL)
    return [frame, *(
        frame.transform(frame.size, Image.Transform.AFFINE, (1, 0, 0, 0, scale, baseline * (1 - scale)),
                        Image.Resampling.BICUBIC)
        for scale in (1.006, .994, .988, .996)
    )]


def runner_sequences(poses, pivot):
    run = poses[:12]
    idle, lift, apex, touch = poses[12:16]
    rise, tuck, extend, descend = poses[20:24]
    soft, compressed, recover = poses[28:31]
    return {
        'idle': breathing(idle, pivot),
        'walk': inbetweens(poses[16:20]),
        'run': run,
        'takeoff': [lift, rise, tuck],
        'jump': [tuck, apex, aligned_tween(apex, extend, .32), extend],
        'fall': [extend, aligned_tween(extend, descend, .55), descend],
        'land': [touch, compressed, recover, idle],
        'slide': inbetweens(poses[24:28]),
        'crouch': [soft],
    }


def build(slug, reference):
    character = read_atlas(slug)
    pivot = reference['pivot']
    timing = dict(reference['sideViewAnimations'])
    directory = CHARACTERS / slug
    source = directory / 'source-v15'
    poses = load_poses(source / 'runner-poses.webp')
    sequences = runner_sequences(poses, pivot['y'])
    if slug == 'darya':
        sequences['run'] = inbetweens(load_poses(source / 'runner-zohre-gait.webp', rows=2), steps=4)
        zohre = read_atlas('zohre', version=14)['animations']
        run_count = len(sequences['run'])
        for state in ('run', 'sprint', 'dash', 'skid'):
            gait = zohre['sprint' if state == 'sprint' else 'run']
            timing[state] = {
                **timing[state],
                'fps': round(gait['fps'] * run_count / len(gait['frames']), 6),
                'loop': gait['loop'], 'cycleCount': gait['cycleCount'],
            }
    cells, clips = {}, {}
    for state, sequence in sequences.items():
        if (slug != 'darya' or state != 'run') and len(sequence) != len(timing[state]['frames']):
            raise ValueError(f'{slug}/{state}: pose count differs from Arsal V15')
        by_direction = {}
        for direction in ('e', 'w'):
            names = [f'side_{state}_{direction}_{i:03d}' for i in range(len(sequence))]
            artwork = sequence if direction == 'e' else [
                frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for frame in sequence
            ]
            cells.update(zip(names, artwork, strict=True))
            by_direction[direction] = names
        clips[state] = {**timing[state], 'frames': by_direction['e'], 'framesByDirection': by_direction}
    for state, contract in timing.items():
        source = contract.get('sharedFrameSource', 'run' if state == 'sprint' else None)
        if source in clips:
            clips[state] = {**contract, 'frames': clips[source]['frames'],
                            'framesByDirection': clips[source]['framesByDirection']}

    columns = math.ceil(math.sqrt(len(cells)))
    rows = math.ceil(len(cells) / columns)
    sheet = Image.new('RGBA', (columns * CELL, rows * CELL))
    frames = {}
    for i, (name, cell) in enumerate(cells.items()):
        x, y = i % columns * CELL, i // columns * CELL
        sheet.paste(cell, (x, y))
        frames[name] = {'x': x, 'y': y, 'w': CELL, 'h': CELL}

    output = directory / 'dino-run-v15'
    output.mkdir(exist_ok=True)
    sprite = output / 'sprites.webp'
    sheet.save(sprite, lossless=True, exact=True, method=6)
    atlas = {
        'meta': {
            'slug': slug, 'name': character['meta']['name'], 'version': 15, 'variant': 'runner',
            'image': sprite.name, 'imageRevision': hashlib.sha256(sprite.read_bytes()).hexdigest(),
            'size': {'w': sheet.width, 'h': sheet.height}, 'frameSize': {'w': CELL, 'h': CELL},
            'decodedBytes': sheet.width * sheet.height * 4,
            'generatedFrameCount': len(frames), 'artIntegrity': 'valid',
            'license': character['meta']['license'],
        },
        'pivot': pivot, 'display': character['display'], 'render': character['render'],
        'motion': reference['motion'], 'movement': character['movement'],
        'frames': frames, 'animations': clips,
    }
    (output / 'atlas.json').write_text(json.dumps(atlas, ensure_ascii=False, separators=(',', ':')) + '\n',
                                      encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--characters', nargs='+', choices=RUNNERS, default=RUNNERS)
    reference_atlas = read_atlas('arsal')
    for character_slug in parser.parse_args().characters:
        build(character_slug, reference_atlas)
