import argparse
import io
import json

from PIL import Image

from pack_guardian import OUTPUT, ROOT, digest

GRID = 4
SOURCE_CELL = 192
CELL = (156, 114)
ANCHOR = (78, 109)
IDLE_HEIGHT = 90
POSES = (
    'idle', 'travel', 'power-up', 'ready',
    'punch-windup', 'punch-active', 'slam-windup', 'slam-active',
    'ratchet-windup', 'ratchet-active', 'governor-windup', 'governor-active',
    'recovery', 'stagger', 'collapse', 'defeat',
)
ROOTS = {
    'left': (98, 95, 96, 98, 97, 105, 98, 102, 97, 105, 99, 103, 98, 99, 98, 98),
    'right': (99, 97, 96, 94, 97, 92, 99, 88, 96, 83, 96, 86, 98, 96, 95, 91),
}


def bounds(column, row, size):
    return column * size, row * size, (column + 1) * size, (row + 1) * size


def poses_from(source):
    expected = (GRID * SOURCE_CELL,) * 2
    if source.mode != 'RGBA' or source.size != expected:
        raise ValueError(f'Expected a transparent RGBA sheet of size {expected}')
    for index, name in enumerate(POSES):
        cell = source.crop(bounds(index % GRID, index // GRID, SOURCE_CELL))
        mask = cell.getchannel('A').point(lambda alpha: alpha if alpha >= 84 else 0)
        box = mask.getbbox()
        if not box or box[0] < 2 or box[1] < 2 or box[2] > SOURCE_CELL - 2 or box[3] > SOURCE_CELL - 2:
            raise ValueError(f'{name} is empty or too close to the edge of its source cell')
        cell.putalpha(mask)
        yield name, cell.crop(box), box


def build(direction):
    source = ROOT / f'sources/combat/clockwork-guardian-{direction}-v2.webp'
    size = (GRID * CELL[0], GRID * CELL[1])
    atlas = Image.new('RGBA', size)
    frames = {}
    hashes = set()
    with Image.open(source) as decoded:
        poses = list(poses_from(decoded))
    scale = IDLE_HEIGHT / poses[0][1].height

    for index, (name, sprite, box) in enumerate(poses):
        width, height = round(sprite.width * scale), round(sprite.height * scale)
        sprite = sprite.resize((width, height), Image.Resampling.NEAREST)
        x = ANCHOR[0] + round((box[0] - ROOTS[direction][index]) * scale)
        y = ANCHOR[1] - height
        if not (0 < x < x + width < CELL[0] and 0 < y < ANCHOR[1] < CELL[1]):
            raise ValueError(f'{direction} {name} exceeds its runtime cell')
        atlas_x, atlas_y = index % GRID * CELL[0], index // GRID * CELL[1]
        atlas.paste(sprite, (atlas_x + x, atlas_y + y))
        pose_hash = digest(sprite.tobytes())
        if pose_hash in hashes:
            raise ValueError(f'{direction} {name} duplicates another pose')
        hashes.add(pose_hash)
        frames[name] = dict(x=atlas_x, y=atlas_y, w=CELL[0], h=CELL[1], poseSha256=pose_hash)

    buffer = io.BytesIO()
    atlas.save(buffer, 'WEBP', lossless=True, quality=90, method=6)
    image = buffer.getvalue()
    stem = f'guardian-{direction}-v2'
    manifest = {
        'id': 'clockwork-guardian',
        'version': '2',
        'direction': direction,
        'reviewStatus': 'practice-candidate',
        'image': stem + '.webp',
        'imageSha256': digest(image),
        'sourceSha256': digest(source.read_bytes()),
        'atlasSize': list(size),
        'anchor': list(ANCHOR),
        'frames': frames,
    }
    return {stem + '.webp': image, stem + '.json': (json.dumps(manifest, indent=2) + '\n').encode()}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--verify', action='store_true')
    args = parser.parse_args()
    files = {name: data for direction in ROOTS for name, data in build(direction).items()}
    total = (OUTPUT / 'foundry-v1.webp').stat().st_size + sum(map(len, files.values()))
    if total > 448 * 1024:
        raise ValueError('Directional Guardian art exceeds the 448 KiB practice budget')
    for name, data in files.items():
        path = OUTPUT / name
        if args.verify:
            if path.read_bytes() != data:
                raise ValueError(f'{name} differs from its packed revision')
        else:
            path.write_bytes(data)
    print(f'{2 * len(POSES)} unique anchored directional poses, {total} bytes with the foundry')


if __name__ == '__main__':
    main()
