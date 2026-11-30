import hashlib
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
HELIA = ROOT / 'public/assets/characters/helia'
SOURCE = HELIA / 'source-v16'


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_sheet(spec):
    path = SOURCE / spec['file']
    cell = spec['cell']
    columns, rows = spec.get('grid', (4, 2))
    with Image.open(path) as image:
        if digest(path) != spec['sha256'] or image.size != (columns * cell, rows * cell):
            raise ValueError(f'{path}: mismatched source sheet')
        return [image.crop((x, y, x + cell, y + cell)).convert('RGBA')
                for y in range(0, image.height, cell) for x in range(0, image.width, cell)]


def frame_rect(frame):
    x, y, w, h = (frame[key] for key in ('x', 'y', 'w', 'h'))
    return x, y, x + w, y + h


def animation_frame_names(clip):
    directions = clip.get('framesByDirection', {}).values()
    return dict.fromkeys([*clip['frames'], *(name for frames in directions for name in frames)])
