import argparse
from hashlib import sha256
from pathlib import Path
from statistics import median

import cv2
import numpy as np
from PIL import Image

from build_helia_v16 import BUDGETS, RUNNER_BUDGET, digest, frame_rect, read, used_frames, write
from build_helia_v16_rebuild import ART, RUNTIME
from helia_motion_art import box, offset, sample_keys


SPEC = ART / 'v16.4.json'
NEAREST = Image.Resampling.NEAREST


def signature(image):
    return sha256(image.tobytes()).hexdigest()


def sample(poses, count, loop=False):
    cell = poses[0].size
    logical = [pose.resize((160, 160), NEAREST) for pose in poses]
    frames = [pose.resize(cell, NEAREST) for pose in sample_keys(logical, count, loop=loop)]
    for index, frame in enumerate(frames):
        left, top, right, bottom = box(frame)
        x = max(0, 1 - left) - max(0, right - cell[0] + 1)
        y = max(0, 1 - top) - max(0, bottom - cell[1] + 1)
        if x or y:
            frames[index] = offset(frame, x, y)
    frames[0] = poses[0]
    if not loop:
        frames[-1] = poses[-1]
    return frames


def distinct_keys(poses):
    return list({signature(pose): pose for pose in poses}.values())


def revise_routes(atlas, artwork):
    animations = atlas['animations']
    directions = animations['idle']['framesByDirection']
    runner = atlas['meta']['variant'] == 'runner'
    modified = {}

    def add(state, routes):
        clip = animations[state]
        old_count = len(clip['frames'])
        clip['framesByDirection'] = {direction: [
            f'{"side_" + state + "_" + direction if runner else "world_" + direction + "_" + state + "-"}{index:02d}'
            for index in range(len(poses))]
            for direction, poses in routes.items()}
        clip['frames'] = clip['framesByDirection']['e']
        clip['fps'] *= len(clip['frames']) / old_count
        for direction, names in clip['framesByDirection'].items():
            artwork.update(zip(names, routes[direction], strict=True))
        modified[state] = {direction: len(distinct_keys(poses)) for direction, poses in routes.items()}

    def poses(state, direction):
        return [artwork[name] for name in animations[state]['framesByDirection'][direction]]

    if runner:
        def runner_keys(state, direction):
            keys = distinct_keys(poses(state, direction))
            if state == 'turn':
                return [*keys, keys[0]]
            if state == 'record-break':
                return [poses('idle', direction)[0], *keys[1:], poses('idle', direction)[0]]
            return keys

        for state, target in {'turn': 6, 'skid': 8, 'obstacle-hit': 8, 'stumble': 8,
                              'recover': 8, 'defeat': 12, 'record-break': 16}.items():
            add(state, {direction: sample(runner_keys(state, direction), target) for direction in directions})
        return modified

    atlas['motion']['phaseAwareGroundStops'] = True
    atlas['motion']['phaseAwareGaitTransitions'] = True
    lower = {state: {} for state in ('run-to-sprint-b', 'walk-to-sprint-b', 'sprint-stop-b',
                                    'turn')}
    for direction in directions:
        walk, run, sprint, idle = (poses(state, direction) for state in ('walk', 'run', 'sprint', 'idle'))
        if signature(run[8]) == signature(sprint[8]):
            sprint[8] = sample([sprint[8], sprint[9]], 3)[1]
            artwork[animations['sprint']['framesByDirection'][direction][8]] = sprint[8]
        lower['run-to-sprint-b'][direction] = sample([run[8], run[9], sprint[10], sprint[8]], 6)
        lower['walk-to-sprint-b'][direction] = sample([walk[8], run[9], sprint[8]], 6)
        lower['sprint-stop-b'][direction] = sample([sprint[8], run[9], walk[9], idle[0]], 8)
        lower['turn'][direction] = sample([walk[0], walk[1], walk[2], walk[3], walk[0]], 6)
    for state, routes in lower.items():
        add(state, routes)
    return modified


def unpack(atlas, raster):
    cell = atlas['meta']['frameSize']['w']
    artwork = {}
    decoded = {}
    for name, region in atlas['frames'].items():
        rect = frame_rect(region)
        trim = region['trim']
        key = rect, trim['x'], trim['y']
        if key not in decoded:
            frame = Image.new('RGBA', (cell, cell))
            frame.paste(raster.crop(rect), key[1:])
            decoded[key] = frame
        artwork[name] = decoded[key]
    return artwork


def indexed_image(raster, source):
    lookup = Image.frombytes('P', (256, 1), bytes(range(256)))
    lookup.putpalette(source.getpalette('RGBA'), rawmode='RGBA')
    colors = np.frombuffer(lookup.convert('RGBA').tobytes(), dtype='<u4')
    order = np.argsort(colors, kind='stable')
    ordered = colors[order]
    pixels = np.frombuffer(raster.tobytes(), dtype='<u4').reshape(raster.height, raster.width)
    indices = np.searchsorted(ordered, pixels)
    indices = np.minimum(indices, 255)
    if np.any(ordered[indices] != pixels):
        if np.any((ordered[indices] != pixels) & (pixels >> 24 != 0)):
            raise ValueError('Refinement introduced colors outside the baseline palette.')
        transparent = np.flatnonzero(colors >> 24 == 0)[0]
        result = np.where(ordered[indices] == pixels, order[indices], transparent)
    else:
        result = order[indices]
    image = Image.fromarray(result.astype(np.uint8))
    image.putpalette(source.getpalette('RGBA'), rawmode='RGBA')
    return image


def pack_skyline(items, width, max_axis):
    heights = np.zeros((1, width), dtype=np.uint16)
    kernels = {}
    positions = {}
    right = 0
    for name, pixels, _ in items:
        w, h = pixels.size
        kernel = kernels.get(w)
        if kernel is None:
            kernel = kernels[w] = np.ones((1, w), dtype=np.uint8)
        levels = cv2.dilate(heights, kernel, anchor=(0, 0))[0, :width - w + 1]
        x = int(levels.argmin())
        y = int(levels[x])
        if y + h > max_axis:
            return None
        heights[0, x:x + w] = y + h
        right = max(right, x + w)
        positions[name] = {'x': x, 'y': y, 'w': w, 'h': h}
    return right, int(heights.max()), positions


def repack(atlas, artwork, source, out, *, revision, profile_limits=None):
    unique, frames, signatures = {}, {}, {}
    cell = atlas['meta']['frameSize']['w']
    for name in used_frames(atlas):
        image = artwork[name]
        key = signatures.setdefault(signature(image), name)
        frames[name] = key
        if key == name:
            unique[name] = image
    items = []
    for name, image in unique.items():
        x, y, right, bottom = image.getchannel('A').getbbox()
        items.append((name, image.crop((x, y, right, bottom)),
                      {'x': x, 'y': y, 'w': cell, 'h': cell}))
    items.sort(key=lambda slot: (-slot[1].height, -slot[1].width, slot[0]))
    variant = atlas['meta']['variant']
    axis = 4096 if variant in ('desktop', 'detail') else 2048
    budget = RUNNER_BUDGET if variant == 'runner' else BUDGETS[variant]
    if profile_limits and variant in profile_limits:
        axis, budget = profile_limits[variant]
    layouts = [layout for width in sorted({*range(axis // 3, axis + 1, 24), axis})
               if (layout := pack_skyline(items, width, axis))]
    if not layouts:
        raise ValueError(f'{variant} cannot fit the preserved {cell}px logical cell; trimmed poses require {sum(p.width * p.height for _, p, _ in items) * 4} bytes.')
    width, height, positions = min(layouts, key=lambda layout: (layout[0] * layout[1], max(layout[:2])))
    if width * height * 4 > budget * 1024 ** 2:
        area = sum(p.width * p.height for _, p, _ in items)
        raise ValueError(f'{variant} needs {width * height * 4} decoded bytes at {cell}px, ceiling is '
                         f'{budget * 1024 ** 2}; trimmed poses alone need {area * 4}.')
    raster = Image.new('RGBA', (width, height))
    for name, image, trim in items:
        region = positions[name]
        raster.paste(image, (region['x'], region['y']))
        region['trim'] = trim
    atlas['frames'] = {name: positions[key] for name, key in frames.items()}
    path = out.with_name(atlas['meta']['image'])
    if path.suffix == '.png':
        if source is not None:
            raster = indexed_image(raster, source)
        raster.save(path, optimize=True)
    else:
        raster.save(path, lossless=True, exact=True, quality=100, method=6)
    atlas['meta'].update(artRevision=revision, imageRevision=digest(path), size={'w': width, 'h': height},
                         decodedBytes=width * height * 4, generatedFrameCount=len(frames),
                         packedPhysicalFrameCount=len(unique))
    write(out, atlas, compact=True)


def visible_signature(image):
    return signature(Image.composite(image, Image.new('RGBA', image.size),
                                     image.getchannel('A').point([0] + [255] * 255)))


def metrics(atlas, artwork, previous, baseline, modified):
    measure = {}
    stable = 0
    for group in ('animations', 'sideViewAnimations'):
        for state, clip in atlas.get(group, {}).items():
            clips = {}
            for direction, names in clip['framesByDirection'].items():
                frames = [artwork[name] for name in names]
                before = [baseline[name] for name in previous[group][state]['framesByDirection'][direction]]
                current = [visible_signature(frame) for frame in frames]
                old = [visible_signature(frame) for frame in before]
                stable += sum(a == b for a, b in zip(current, old))
                if group == 'sideViewAnimations' or (state not in modified and state not in ('sprint', 'dash')):
                    assert current == old, (group, state, direction)
                bounds = [box(frame) for frame in frames]
                bad_bounds = [b for frame, b in zip(frames, bounds)
                              if not (0 < b[0] < b[2] < frame.width and 0 < b[1] < b[3] < frame.height)]
                assert not bad_bounds, (atlas['meta']['variant'], group, state, direction, bad_bounds)
                clips[direction] = {'exposures': len(frames), 'decodedPoses': len(set(current)),
                                    'baselineDecodedPoses': len(set(old)),
                                    'medianBodyHeightPx': median(bottom - y for _, y, _, bottom in bounds)}
            measure[f'{group}:{state}'] = clips
    return {'preservedExposures': stable, 'clips': measure}


def build(output, *, spec_path=SPEC, refine=revise_routes):
    spec = read(spec_path)
    descriptor = read(ART / 'candidate.json')
    assert (spec['active'] is False and digest(ART / 'candidate.json') == spec['baselineDescriptorSha256']
            and descriptor['artRevision'] == '16.3')
    layout = read(ART / 'layout.json')
    assert digest(ART / 'layout.json') == descriptor['layoutSha256']
    assert spec['referenceAttachmentSha256'] == descriptor['referenceSha256'] == layout['referenceSha256']
    for filename, hash_value in layout['master'].items():
        assert digest(ART / filename) == hash_value, filename
    for filename, hash_value in descriptor['files'].items():
        assert digest(RUNTIME / filename) == hash_value, filename
    results = {}
    for filename in descriptor['files']:
        target = output / filename
        target.parent.mkdir(parents=True, exist_ok=True)
        source = RUNTIME / filename
        if filename.startswith('manifests/'):
            data = read(source)
            data['art_revision'] = spec['artRevision']
            data['baselineArtRevision'] = descriptor['artRevision']
            if 'activation' in data:
                assert data['activation']['enabled'] is False
            write(target, data)
        elif filename.endswith('atlas.json') or filename.startswith('helia-atlas-'):
            atlas = read(source)
            previous = read(source)
            with Image.open(source.with_name(atlas['meta']['image'])) as original:
                baseline = unpack(atlas, original.convert('RGBA'))
                artwork = baseline.copy()
                modified = refine(atlas, artwork)
                repack(atlas, artwork, original, target, revision=spec['artRevision'],
                       profile_limits=spec.get('profileLimits'))
            with Image.open(target.with_name(atlas['meta']['image'])) as raster:
                decoded = unpack(atlas, raster.convert('RGBA'))
            for field in ('pivot', 'display', 'movement', 'render'):
                assert atlas[field] == previous[field]
            results[atlas['meta']['variant']] = {'atlas': filename, 'cell': atlas['meta']['frameSize']['w'],
                'decodedBytes': atlas['meta']['decodedBytes'], 'baselineDecodedBytes': previous['meta']['decodedBytes'],
                'imageSha256': atlas['meta']['imageRevision'], **metrics(atlas, decoded, previous, baseline, modified)}
        elif filename == 'helia-preview-v16.png':
            target.write_bytes(source.read_bytes())
    animation = output / 'manifests/helia_animation_manifest_v16.json'
    data = read(animation)
    for variant, profile, group in (('world', 'mobile', 'animations'),
                                    ('sideView', 'mobile', 'sideViewAnimations'),
                                    ('runner', 'runner', 'animations')):
        profile_results = results[profile]
        atlas = read(output / profile_results['atlas'])
        data['clips'][variant] = {state: {
            'exposures': len(clip['frames']),
            'durationMs': round(1000 * len(clip['frames']) / clip['fps'], 4),
            'decodedPoses': {direction: details['decodedPoses'] for direction, details
                             in profile_results['clips'][f'{group}:{state}'].items()},
        } for state, clip in atlas[group].items()}
    data['provenance']['refinement'] = spec.get(
        'refinement', 'V16.3 decoded poses and deterministic single-silhouette in-betweens')
    if 'additionalSource' in spec:
        data['provenance']['additionalSource'] = spec['additionalSource']
    write(animation, data, compact=True)
    qa = output / 'manifests/helia_qa_status_v16.json'
    data = read(qa)
    data.update(status='candidate', independent_art_review=spec['independentArtReview'],
                physical_device_acceptance=spec['physicalDeviceAcceptance'], atlases=results,
                nativeMasters=layout['master'], poseProvenance={'newAuthoredPoses': 0,
                    'baselineAuthoredPoses': sum(row['sourcePoseCount'] for row in layout['sheets'].values()),
                    'semanticPoseReview': 'NOT_TESTED', **spec.get('additionalPoseProvenance', {})})
    write(qa, data, compact=True)
    print(f'Helia {spec["artRevision"]}: {len(results)} atlases verified at their original logical scale.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path)
    build(parser.parse_args().out)
