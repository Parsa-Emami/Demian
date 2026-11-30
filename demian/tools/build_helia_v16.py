import hashlib
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from build_character_pack_v15 import aligned_tween
from validate_character_pack_v15 import VARIANTS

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
    with Image.open(path) as image:
        if digest(path) != spec['sha256'] or image.size != (4 * cell, 2 * cell):
            raise ValueError(f'{path}: mismatched source sheet')
        return [image.crop((x, y, x + cell, y + cell)).convert('RGBA')
                for y in range(0, image.height, cell) for x in range(0, image.width, cell)]


def frame_rect(frame):
    x, y, w, h = (frame[key] for key in ('x', 'y', 'w', 'h'))
    return x, y, x + w, y + h


def recolor(image):
    pixels = np.array(image, dtype=np.float32)
    red, green, blue, alpha = pixels.transpose(2, 0, 1)
    warm = np.clip((red - blue) / 40, 0, 1)
    light = np.clip((red - 15) / 90, 0, 1)
    red += warm * light * 6
    green += warm * light * 3
    blue += (1 - warm) * light * 7
    pixels[alpha == 0] = 0
    return Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8))


def stand_breath(frame, scale=1.02):
    ground = round(frame.height * .94)
    return frame.transform(frame.size, Image.Transform.AFFINE,
                           (1, 0, 0, 0, scale, (1 - scale) * ground), Image.Resampling.BICUBIC)


def animation_frame_names(clip):
    return dict.fromkeys([*clip['frames'], *(name for frames in clip.get('framesByDirection', {}).values()
                                             for name in frames)])


def save_atlas(atlas, image, image_path, json_path):
    if image_path.suffix == '.webp':
        image.save(image_path, lossless=True, exact=True, method=4)
    else:
        image.quantize(colors=256, method=Image.Quantize.FASTOCTREE).save(image_path, optimize=True)
    atlas['meta'].update(version=16, image=image_path.name, imageRevision=digest(image_path))
    write(json_path, atlas)


def build_world(standing, turnaround):
    master = read(HELIA / 'helia-atlas-v15-desktop.json')
    with Image.open(HELIA / master['meta']['image']) as image:
        image = recolor(image.convert('RGBA'))
    frames = {name: image.crop(frame_rect(rect)) for name, rect in master['frames'].items()}
    for direction, idle in standing.items():
        frames[f'world_{direction}_idle'] = idle
        frames[f'world_{direction}_breath'] = stand_breath(idle)
    targets = {}
    for variant, cell in VARIANTS.items():
        atlas = read(HELIA / f'helia-atlas-v15-{variant}.json')
        size = atlas['meta']['size']
        packed = Image.new('RGBA', (size['w'], size['h']))
        placed = set()
        for name, bounds in atlas['frames'].items():
            rect = frame_rect(bounds)
            if rect in placed:
                continue
            placed.add(rect)
            frame = frames[name].resize((cell, cell), Image.Resampling.LANCZOS)
            packed.paste(frame, rect[:2])
        slug = f'helia-{{}}-v16-{variant}'
        atlas_path = HELIA / (slug.format('atlas') + '.json')
        sprite = HELIA / (slug.format('spritesheet') + '.png')
        atlas['meta']['redesignSourceSha256'] = turnaround['sha256']
        save_atlas(atlas, packed, sprite, atlas_path)
        targets[variant] = {'atlas': '../' + atlas_path.name, 'image': '../' + sprite.name}
    standing['s'].resize((224, 224), Image.Resampling.NEAREST).save(HELIA / 'helia-preview-v16.png', optimize=True)
    return targets


def sprint_cycle(keyframes, count):
    if count % len(keyframes):
        raise ValueError('Sprint frame count must be a multiple of the number of keyframes')
    steps = count // len(keyframes)
    return [frame if n == 0 else aligned_tween(frame, keyframes[(i + 1) % len(keyframes)], n / steps,
                                             head_height=29)
            for i, frame in enumerate(keyframes) for n in range(steps)]


def build_runner(standing, sources):
    previous = HELIA / 'dino-run-v15'
    atlas = read(previous / 'atlas.json')
    with Image.open(previous / atlas['meta']['image']) as image:
        image = recolor(image.convert('RGBA'))
    clips = atlas['animations']
    cell = atlas['meta']['frameSize']['w']
    frames = {name: image.crop(frame_rect(rect)) for name, rect in atlas['frames'].items()}
    for direction in ('e', 'w'):
        idle = standing[direction].resize((cell, cell), Image.Resampling.LANCZOS)
        idle_names = clips['idle']['framesByDirection'][direction]
        scales = (1.006, 1.016, 1.01, 1.003)
        breath = [idle, *(stand_breath(idle, scale) for scale in scales)]
        frames.update(zip(idle_names, breath, strict=True))
        frames[clips['land']['framesByDirection'][direction][-1]] = idle
    count = len(clips['sprint']['frames'])
    sprint = {}
    for direction, side in (('e', 'east'), ('w', 'west')):
        keyframes = load_sheet(sources[f'sprint-{side}'])
        names = [f'side_sprint_{direction}_{i:03d}' for i in range(count)]
        frames.update(zip(names, sprint_cycle(keyframes, count), strict=True))
        sprint[direction] = names
    clips['sprint'].pop('sharedFrameSource', None)
    clips['sprint'].update(frames=sprint['e'], framesByDirection=sprint)
    used = {name for clip in clips.values() for name in animation_frame_names(clip)}
    frames = {name: frame for name, frame in frames.items() if name in used}
    cell = 84
    columns = 16
    rows = (len(frames) + columns - 1) // columns
    packed = Image.new('RGBA', (columns * cell, rows * cell))
    atlas['frames'] = {}
    for index, (name, frame) in enumerate(frames.items()):
        x, y = index % columns * cell, index // columns * cell
        packed.paste(frame.resize((cell, cell), Image.Resampling.LANCZOS), (x, y))
        atlas['frames'][name] = {'x': x, 'y': y, 'w': cell, 'h': cell}
    atlas['meta'].update(size={'w': packed.width, 'h': packed.height}, frameSize={'w': cell, 'h': cell},
                         decodedBytes=packed.width * packed.height * 4, generatedFrameCount=len(frames))
    directory = HELIA / 'dino-run-v16'
    directory.mkdir(exist_ok=True)
    save_atlas(atlas, packed, directory / 'sprites.webp', directory / 'atlas.json')


def build_manifest(layout, targets):
    manifests = HELIA / 'manifests'
    path = manifests / 'character_manifest_v4.json'
    legacy_path = manifests / 'character_manifest_v4-v15.json'
    if not legacy_path.exists():
        legacy_path.write_bytes(path.read_bytes())
    manifest = read(legacy_path)
    manifest['pack_version'] = 16
    manifest['production_status'] = 'candidate'
    manifest['identity_contract'] = 'helia_identity_contract_v16.json'
    manifest['source_of_truth']['reference_manifest'] = 'helia_identity_contract_v16.json'
    manifest['runtime']['qa_status'] = 'helia_qa_status_v16.json'
    manifest['runtime'].update(identity_manifest='helia_identity_contract_v16.json',
                               atlas_targets=targets, animation_manifest='helia_animation_manifest_v16.json')
    write(path, manifest)
    write(manifests / 'helia_identity_contract_v16.json', {
        'character_key': 'helia', 'pack_version': 16, 'status': 'candidate',
        'reference_sha256': layout['referenceSha256'], 'source': '../source-v16/layout.json',
        'identity': ['short asymmetrical wavy dark brown hair', 'warm complexion and brown eyes',
                     'black long-sleeve henley', 'wide black trousers', 'silver belt buckle',
                     'silver pendant', 'black rounded shoes'],
        'pivot': layout['pivot'], 'capabilities': ['ground-locomotion', 'side-view-runner'],
        'accessories': [], 'collision': 'shared V15 gameplay profiles',
    })
    world = read(HELIA / 'helia-atlas-v16-mobile.json')
    runner = read(HELIA / 'dino-run-v16/atlas.json')
    write(manifests / 'helia_animation_manifest_v16.json', {
        'character_key': 'helia', 'pack_version': 16, 'source': '../source-v16/layout.json',
        'directions': layout['directions'], 'source_compatibility': 15,
        'world_atlas': '../helia-atlas-v16-mobile.json', 'runner_atlas': '../dino-run-v16/atlas.json',
        'world_states': list(world['animations']), 'runner_states': list(runner['animations']),
        'artwork': {'new_world_directions': layout['directions'], 'new_runner_states': ['idle', 'sprint'],
                    'motion_source': 'Helia V15 frames with revised palette'},
    })


def main():
    cv2.setNumThreads(1)
    layout = read(SOURCE / 'layout.json')
    sources = layout['sources']
    standing = dict(zip(layout['directions'], load_sheet(sources['turnaround']), strict=True))
    build_runner(standing, sources)
    targets = build_world(standing, sources['turnaround'])
    build_manifest(layout, targets)


if __name__ == '__main__':
    main()
