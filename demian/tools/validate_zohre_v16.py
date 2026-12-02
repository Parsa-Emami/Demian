import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw

from build_zohre_v16 import ROOT, CHARACTER, CANDIDATE, DIRECTIONS, PIVOT, SOURCE, VARIANTS, alpha_box, frame_ids, sha256

FACE = ('e', 'w')
WORLD = ('idle', 'walk', 'run', 'sprint', 'takeoff', 'jump', 'fall', 'land', 'slide', 'crawl', 'crawl-idle', 'dash')


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def verify_atlas(root, variant, entry, origins):
    atlas_path = root / entry['atlas']
    image_path = root / entry['image']
    atlas = read(atlas_path)
    meta, frames = atlas['meta'], atlas['frames']
    assert sha256(atlas_path) == entry['atlasSha256']
    assert sha256(image_path) == entry['imageSha256'] == meta['imageRevision']
    assert meta['image'] == image_path.name and meta['version'] == 16 and meta['slug'] == 'zohre'
    assert atlas['pivot'] == PIVOT
    assert set(frames) == {name for clip in atlas['animations'].values() for name in frame_ids(clip)}
    cell = meta['frameSize']['w']
    assert cell == VARIANTS.get(variant, 96) == meta['frameSize']['h']
    assert len(frames) == entry['frameIds'] == meta['generatedFrameCount']
    measurements = {}
    with Image.open(image_path) as texture:
        width, height = texture.size
        assert (width, height) == (meta['size']['w'], meta['size']['h'])
        assert max(width, height) <= 4096 and texture.mode == 'RGBA'
        assert width * height * 4 == entry['decodedBytes'] == meta['decodedBytes']
        for name, rect in frames.items():
            x, y, w, h = (rect[key] for key in ('x', 'y', 'w', 'h'))
            assert w == h == cell and x % cell == y % cell == 0
            assert 0 <= x <= width - cell and 0 <= y <= height - cell
            assert name in origins
            crop = texture.crop((x, y, x + cell, y + cell))
            left, top, right, bottom = alpha_box(crop)
            assert 0 < left < right < cell and 0 < top < bottom < cell, (variant, name)
            assert crop.getchannel('A').getextrema() == (0, 255), (variant, name)
            measurements[name] = (bottom - top, bottom)
    regions = {tuple(frame[key] for key in ('x', 'y')) for frame in frames.values()}
    assert len(regions) == meta['packedPhysicalFrameCount'] == entry['regions']
    clips = atlas['animations']
    if variant == 'runner':
        for key in ('idle', 'walk', 'run', 'sprint', 'takeoff', 'jump', 'fall', 'land', 'slide', 'crouch'):
            clip = clips[key]
            assert len(clip['framesLeft']) == len(clip['framesRight']) == len(clip['frames'])
            assert clip['framesLeft'] != clip['framesRight']
        for key in ('framesRight', 'framesLeft'):
            slide_positions = {(frames[name]['x'], frames[name]['y']) for name in clips['slide'][key]}
            assert len(slide_positions) == len(clips['slide'][key]) == 8
            assert set(clips['run'][key]).isdisjoint(clips['sprint'][key])
        slide = [measurements[name][0] for name in frame_ids(clips['slide'])]
        assert max(slide) <= round(cell * .42), slide
        return {'maxSlideHeightPx': max(slide), 'frameSizePx': cell}
    for state in WORLD:
        assert set(clips[state]['framesByDirection']) == set(DIRECTIONS), state
        assert len({len(clip) for clip in clips[state]['framesByDirection'].values()}) == 1, state
    for names in clips['idle']['framesByDirection'].values():
        for name in names:
            body, bottom = measurements[name]
            assert abs(body - round(cell * .70139)) <= 2, (variant, name, body)
            assert abs(bottom - round(cell * PIVOT['y'])) <= 1, (variant, name, bottom)
    return {name: clip for name, clip in clips.items()}


def before_after(root, output):
    candidate = root / 'zohre-atlas-v16-mobile.json'
    legacy = CHARACTER / 'zohre-atlas-v14-mobile.json'
    pairs = [(CHARACTER, read(legacy)), (root, read(candidate))]
    contact = Image.new('RGB', (8 * 112 + 24, 2 * 142 + 16), '#182032')
    draw = ImageDraw.Draw(contact)
    for row, (folder, atlas) in enumerate(pairs):
        y = row * 142 + 12
        draw.text((12, y), ('V14 active', 'V16 candidate')[row], fill='#ffffff')
        with Image.open(folder / atlas['meta']['image']) as texture:
            for column, direction in enumerate(DIRECTIONS):
                name = atlas['animations']['idle']['framesByDirection'][direction][0]
                frame = atlas['frames'][name]
                x0, y0, w, h = (frame[key] for key in ('x', 'y', 'w', 'h'))
                sprite = texture.crop((x0, y0, x0 + w, y0 + h)).convert('RGBA')
                contact.paste(sprite, (12 + column * 112, y + 14), sprite)
                draw.text((63 + column * 112, y + 125), direction.upper(), fill='#ffffff')
    contact.save(output, optimize=True)



def verify_release(candidate, descriptor):
    roster = read(ROOT / 'public/assets/characters/character-manifest-v4.json')['characters']
    row = next(entry for entry in roster if entry['slug'] == 'zohre')
    if row['pack_version'] == 14:
        return
    definition = next(entry for entry in read(ROOT / 'resources/game/character-motion.json')['characters']
                      if entry['slug'] == 'zohre')
    assert row['pack_version'] == definition['packVersion'] == 16
    assert definition['assetManifest'] == 'assets/characters/' + row['manifest']
    manifest_path = CHARACTER.parent / row['manifest']
    manifest = read(manifest_path)
    assert manifest['character_key'] == 'zohre' and manifest['pack_version'] == 16
    assert manifest['activation']['enabled'] is True
    fallback = read(manifest_path.parent / manifest['activation']['fallback'])
    assert fallback['character_key'] == 'zohre' and fallback['pack_version'] == 14
    runtime = manifest['runtime']
    assert definition['identityContract'].endswith('/' + runtime['identity_manifest'])
    assert set(runtime['atlas_targets']) == set(VARIANTS)
    for variant, target in {**runtime['atlas_targets'], 'runner': runtime['runner']}.items():
        original = descriptor['variants'][variant]
        original_atlas = read(candidate / original['atlas'])
        atlas_path, image_path = (manifest_path.parent / target[k] for k in ('atlas', 'image'))
        atlas = read(atlas_path)
        assert atlas['meta']['image'] == image_path.name
        assert atlas['meta']['imageRevision'] == sha256(image_path)
        original_atlas['meta'].update(image=image_path.name, imageRevision=atlas['meta']['imageRevision'])
        assert original_atlas == atlas, variant
        with Image.open(image_path) as image, Image.open(candidate / original['image']) as source:
            assert image.mode == source.mode == 'RGBA' and image.size == source.size
            assert image.tobytes() == source.tobytes(), variant
    portrait = descriptor['portrait']
    assert sha256(CHARACTER / portrait['image']) == portrait['sha256']
    print('Verified active V16 manifest and exact raster promotion')


def validate(root, comparison=None):
    descriptor = read(root / 'candidate.json')
    assert descriptor['active'] is False and descriptor['slug'] == descriptor['rollback']['characterKey'] == 'zohre'
    assert descriptor['rollback']['packVersion'] == 14
    assert set(descriptor['variants']) == {*VARIANTS, 'runner'}
    for name, origin in descriptor['rollback']['releaseAssets'].items():
        path = CHARACTER / name
        if name == 'manifests/zohre_motion_profile.json':
            path = ROOT / 'docs/release-v16-zohre/legacy-motion-profile-v14.json'
        assert path.stat().st_size == origin['bytes'] and sha256(path) == origin['sha256'], name
    for name, revision in descriptor['sourceBoards'].items():
        assert sha256(SOURCE / name) == revision, name
    portrait = descriptor['portrait']
    assert sha256(root / portrait['image']) == portrait['sha256']
    shared = None
    for variant, entry in descriptor['variants'].items():
        actual = verify_atlas(root, variant, entry, descriptor['provenance']['runner' if variant == 'runner' else 'world'])
        if variant == 'runner':
            print(f"Runner slide height <= {actual['maxSlideHeightPx']}px in a {actual['frameSizePx']}px cell")
        elif shared is None:
            shared = actual
        else:
            assert shared == actual, variant
    verify_release(root, descriptor)
    if comparison:
        before_after(root, comparison)
    print('Validated 6 Open World variants, runner, portrait, provenance and V14 rollback assets')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--candidate', type=Path, default=CANDIDATE)
    parser.add_argument('--comparison', type=Path)
    args = parser.parse_args()
    validate(args.candidate, args.comparison)
