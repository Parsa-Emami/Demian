import argparse
import hashlib
import io
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'sources/combat/clockwork-guardian-v1.png'
OUTPUT = ROOT / 'public/assets/combat/boss-arena'
PACK_SIZE = (498, 342)
CELL = (166, 114)
ANCHOR = (84, 109)
SCALE = .29
POSES = (
    ('idle', 232), ('punch-windup', 224), ('punch-active', 260),
    ('recovery', 208), ('slam-windup', 208), ('slam-active', 236),
    ('travel', 212), ('stagger', 220), ('defeat', 206),
)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def build():
    source = Image.open(SOURCE).convert('RGBA')
    atlas = Image.new('RGBA', PACK_SIZE)
    frames = {}
    seen = set()
    for index, (name, root_x) in enumerate(POSES):
        col, row = index % 3, index // 3
        cell = source.crop((col * source.width // 3, row * source.height // 3,
                            (col + 1) * source.width // 3, (row + 1) * source.height // 3))
        cell.putalpha(cell.getchannel('A').point(lambda alpha: alpha if alpha >= 84 else 0))
        left, top, right, bottom = cell.getchannel('A').getbbox()
        width, height = round((right - left) * SCALE), round((bottom - top) * SCALE)
        sprite = cell.crop((left, top, right, bottom)).resize((width, height), Image.Resampling.NEAREST)
        offset_x = ANCHOR[0] + round((left - root_x) * SCALE)
        offset_y = ANCHOR[1] - height
        if not (0 < offset_x < offset_x + width < CELL[0] and 0 < offset_y < ANCHOR[1] < CELL[1]):
            raise ValueError(f'Pose {name} extends beyond its logical frame')
        rect_x, rect_y = col * CELL[0], row * CELL[1]
        atlas.paste(sprite, (rect_x + offset_x, rect_y + offset_y))
        content_hash = digest(sprite.tobytes())
        if content_hash in seen:
            raise ValueError(f'Duplicate raster pose {name}')
        seen.add(content_hash)
        frames[name] = dict(x=rect_x, y=rect_y, w=CELL[0], h=CELL[1], poseSha256=content_hash)
    buffer = io.BytesIO()
    atlas.save(buffer, 'WEBP', lossless=True, quality=90, method=6)
    return buffer.getvalue(), frames


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--verify', action='store_true')
    parser.add_argument('--foundry', type=Path)
    args = parser.parse_args()
    image, frames = build()
    foundry_path = OUTPUT / 'foundry-v1.webp'
    if args.foundry and not args.verify:
        with Image.open(args.foundry) as source:
            source.convert('RGB').resize((1152, 768), Image.Resampling.LANCZOS).save(
                foundry_path, 'WEBP', quality=82, method=6)
    manifest = {
        'id': 'clockwork-guardian',
        'version': '1',
        'reviewStatus': 'practice-candidate',
        'image': 'guardian-v1.webp',
        'imageSha256': digest(image),
        'sourceSha256': digest(SOURCE.read_bytes()),
        'backgroundSha256': digest(foundry_path.read_bytes()),
        'atlasSize': list(PACK_SIZE),
        'anchor': list(ANCHOR),
        'frames': frames,
    }
    encoded = (json.dumps(manifest, indent=2) + '\n').encode()
    for path, data in [(OUTPUT / 'guardian-v1.webp', image), (OUTPUT / 'guardian-v1.json', encoded)]:
        if args.verify:
            if path.read_bytes() != data:
                raise ValueError(f'{path.name} differs from its packed revision')
        else:
            path.write_bytes(data)
    if foundry_path.stat().st_size + len(image) + len(encoded) > 256 * 1024:
        raise ValueError('Combat art exceeds the 256 KiB practice budget')
    print(f'{len(frames)} unique anchored poses, {len(image) + len(encoded) + foundry_path.stat().st_size} bytes')


if __name__ == '__main__':
    main()
