import argparse
from pathlib import Path
from statistics import median

import cv2
import numpy as np
from PIL import Image

from build_helia_v16 import ROOT, digest, read, sheet, write
from build_helia_v16_rebuild import ART as HELIA_ART
from helia_motion_art import box

ART = ROOT / 'sources/zohre-v16-clean-rc1'
PREVIOUS = ROOT / 'sources/zohre-v16-rebuild/rc1-layout.json'
CELL = 160
REVISION = '16.4-rc1'
IDENTITY = [
    'Zohre: shoulder-length chocolate-brown waves and bangs, expressive brown eyes',
    'Scarlet V-neck knit sweater over a folded ivory collar, no belt',
    'Charcoal trousers and black loafers',
]


def raw_cells(path, grid):
    cols, rows = grid
    with Image.open(path) as image:
        pixels = np.array(image.convert('RGBA'))
    height, width = pixels.shape[:2]
    alpha = pixels[:, :, 3]
    otsu, _ = cv2.threshold(alpha, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)
    threshold = max(180, min(220, round(otsu)))
    count = cols * rows
    _, labels, stats, centers = cv2.connectedComponentsWithStats(
        (alpha > threshold).astype(np.uint8), connectivity=8)
    minimum_area = (width * height / count) * .018
    indices = [index for index in range(1, len(stats)) if stats[index, 4] >= minimum_area]
    if len(indices) != count:
        raise ValueError(f'{path.stem}: expected {count} isolated silhouettes, got {len(indices)}')
    indices.sort(key=lambda index: centers[index, 1])
    ordered = [index for first in range(0, count, cols)
               for index in sorted(indices[first:first + cols], key=lambda index: centers[index, 0])]
    cells = []
    for index in ordered:
        x, y, w, h, area = map(int, stats[index])
        if x <= 0 or y <= 0 or x + w >= width or y + h >= height:
            raise ValueError(f'{path.stem}: silhouette touches outer sheet edge')
        if area > width * height / count * .65:
            raise ValueError(f'{path.stem}: invalid silhouette occupancy')
        region = pixels[y:y+h, x:x+w].copy()
        mask = labels[y:y+h, x:x+w] == index
        region[~mask] = 0
        region[mask, 3] = 255
        cells.append((Image.fromarray(region), (x, y, x+w, y+h), (0, 0, w, h), threshold))
    return cells, (width, height)


def normalize(name, spec, raw, output):
    cols, rows = spec['grid']
    templates = sheet(spec, HELIA_ART)
    cells, raw_size = raw_cells(raw, spec['grid'])
    ratios = [(box(target)[3] - box(target)[1]) / sprite.height
              for target, (sprite, _, _, _) in zip(templates, cells, strict=True)]
    scale = median(ratios)
    canvas = Image.new('RGBA', (cols * CELL, rows * CELL))
    native = Image.new('RGBA', raw_size) if name == 'turnaround' else None
    evidence = []
    for index, (target, (sprite, slot, source_bounds, threshold)) in enumerate(zip(templates, cells, strict=True)):
        bx = box(target)
        target_height = bx[3] - bx[1]
        size = (max(1, round(sprite.width * scale)), max(1, round(sprite.height * scale)))
        ratio = size[1] / target_height
        if not .72 <= ratio <= 1.27:
            raise ValueError(f'{name}:{index}: unexpected pose height ratio {ratio:.3f}')
        if name == 'runner-slide' and size[1] > 76:
            raise ValueError(f'{name}:{index}: slide clearance exceeds 76 source pixels')
        fitted = sprite.resize(size, Image.Resampling.NEAREST)
        fitted = fitted.crop(fitted.getbbox())
        x = round((bx[0] + bx[2] - fitted.width) / 2)
        y = bx[3] - fitted.height
        if x < 0 or y < 0 or x + fitted.width > CELL or y + fitted.height > CELL:
            raise ValueError(f'{name}:{index}: normalized sprite clips cell')
        col, row = index % cols, index // cols
        canvas.paste(fitted, (col * CELL + x, row * CELL + y))
        if native is not None:
            native.paste(sprite, (slot[0] + source_bounds[0], slot[1] + source_bounds[1]))
        evidence.append({'slot': list(slot), 'sourceBounds': list(source_bounds), 'sourceAlphaThreshold': threshold,
                         'templateBounds': list(bx), 'registeredBounds': [x, y, x + fitted.width, y + fitted.height]})
    destination = output / f'{name}.webp'
    canvas.save(destination, lossless=True, exact=True, method=6)
    result = {'file': destination.name, 'sha256': digest(destination), 'rawSha256': digest(raw),
              'rawSize': list(raw_size), 'cell': CELL, 'grid': list(spec['grid']),
              'sourcePoseCount': len(cells), 'scale': round(scale, 9),
              'templateSha256': spec['sha256'], 'poses': evidence}
    if 'directions' in spec:
        result['directions'] = spec['directions']
    if native is not None:
        native.save(output / 'turnaround-native.webp', lossless=True, exact=True, method=6)
        front = cells[0][0]
        front.crop((0, 0, front.width, round(front.height * .42))).save(
            output / 'face-native.webp', lossless=True, exact=True, method=6)
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('raw_dir', type=Path)
    parser.add_argument('reference', type=Path)
    parser.add_argument('--output', type=Path, default=ART)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    template = read(HELIA_ART / 'layout.json')
    keys = read(HELIA_ART / 'v16.6.json')['additionalSource']
    specs = {**template['sheets'], 'action-keys-v166': {
        'file': keys['path'], 'sha256': keys['sha256'], 'cell': CELL,
        'grid': keys['grid'], 'directions': keys['directions']}}
    sheets = {name: normalize(name, spec, args.raw_dir / f'{name}.png', args.output)
              for name, spec in specs.items()}
    master = {name: digest(args.output / name) for name in [
        'face-native.webp', 'turnaround-native.webp', *(spec['file'] for spec in sheets.values())]}
    prior = read(PREVIOUS)
    write(args.output / 'layout.json', {
        'schema': 1, 'character': 'zohre', 'artRevision': REVISION,
        'sourceTool': 'ImageGen', 'sourceMode': 'clean-sheet-new-character-equivalent',
        'referenceSha256': digest(args.reference), 'referenceTitle': args.reference.name,
        'motionReferenceAtlases': prior['motionReferenceAtlases'],
        'referenceCommit': '0beeb0a0d665c87870144b3b5eeff028cdd8d433',
        'identity': IDENTITY, 'directions': template['directions'],
        'cell': CELL, 'pivot': {'x': .5, 'y': .94},
        'registration': 'One uniform scale per generated board; exact Helia slot baseline; binary alpha largest connected silhouette; nearest-neighbor registration.',
        'masterFace': 'face-native.webp', 'masterTurnaround': 'turnaround-native.webp',
        'master': master, 'sheets': sheets,
        'profilePaletteColors': prior['profilePaletteColors'],
    })


if __name__ == '__main__':
    main()
