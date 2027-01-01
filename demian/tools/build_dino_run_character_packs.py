import argparse
import hashlib
import json
import math
from pathlib import Path

import cv2
from PIL import Image

from build_character_pack_v15 import (
    authored_runner_sequences, helia_runner_timing, pack_runner_sequences,
)


ROOT = Path(__file__).resolve().parents[1]
CHARACTERS = ROOT / 'public/assets/characters'
RUNNERS = ('helia',)
CELL = 96


def read_atlas(slug, version=15):
    return json.loads((CHARACTERS / slug / f'{slug}-atlas-v{version}-mobile.json').read_text(encoding='utf-8'))


def build(slug):
    character = read_atlas(slug)
    pivot = character['pivot']
    directory = CHARACTERS / slug
    source = directory / 'source-v15'
    layout = json.loads((source / 'layout.json').read_text(encoding='utf-8'))
    sampling = cv2.INTER_LINEAR
    sequences = authored_runner_sequences(source, layout, sampling=sampling)
    timing = helia_runner_timing(layout)
    for state, sequence in sequences.items():
        clip = timing[state]
        count = clip['frameCount'] if 'frameCount' in clip else len(clip['frames'])
        if len(sequence) != count:
            raise ValueError(f'{slug}/{state}: pose count differs from the runner timing contract')
    cells, clips = pack_runner_sequences(sequences, timing)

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
        'motion': character['motion'], 'movement': character['movement'],
        'frames': frames, 'animations': clips,
    }
    (output / 'atlas.json').write_text(json.dumps(atlas, ensure_ascii=False, separators=(',', ':')) + '\n',
                                      encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--characters', nargs='+', choices=RUNNERS, default=RUNNERS)
    for character_slug in parser.parse_args().characters:
        build(character_slug)
