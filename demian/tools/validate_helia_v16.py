import argparse
import hashlib
import math
from statistics import median

from PIL import Image

from build_helia_v16 import (
    ART_REVISION, HELIA, ROOT, RUNNER_BUDGET, RUNNER_TRANSITIONS, SOURCE, WORLD_CELLS,
    digest, frame_rect, read, sheet, used_frames, write,
)
from validate_character_pack_v15 import BUDGETS, DIRECTIONS


def inspect(path, max_mib, max_axis):
    atlas = read(path)
    meta = atlas['meta']
    image_path = path.with_name(meta['image'])
    assert meta['slug'] == 'helia' and meta['version'] == 16 and meta['artRevision'] == ART_REVISION, path
    assert meta['imageRevision'] == digest(image_path), path
    assert atlas['pivot'] == {'x': .5, 'y': .94}, path
    assert atlas['render']['lockBodyScale'] and atlas['render']['physicsOwnsJumpHeight'], path
    assert used_frames(atlas).keys() == atlas['frames'].keys(), path
    assert meta['generatedFrameCount'] == len(atlas['frames']), path
    cell = meta['frameSize']['w']
    assert meta['frameSize']['h'] == cell, path
    metrics, regions = {}, {}
    with Image.open(image_path) as original:
        image = original.convert('RGBA')
        assert image.size == (meta['size']['w'], meta['size']['h']), path
        assert image.width * image.height * 4 == meta['decodedBytes'] <= max_mib * 1024 ** 2, path
        assert max(image.size) <= max_axis, path
        for name, region in atlas['frames'].items():
            rect = frame_rect(region)
            x, y, right, bottom = rect
            assert 0 <= x < right <= image.width and 0 <= y < bottom <= image.height, name
            assert x % cell == y % cell == 0 and right - x == bottom - y == cell, name
            if rect not in regions:
                sprite = image.crop(rect)
                box = sprite.getchannel('A').point(lambda alpha: 255 if alpha > 32 else 0).getbbox()
                assert box and 0 < box[0] < box[2] < cell and 0 < box[1] < box[3] < cell, (path.name, name, box)
                regions[rect] = box, hashlib.sha256(sprite.tobytes()).hexdigest()
            metrics[name] = regions[rect]
    assert len(regions) == meta['packedPhysicalFrameCount'], path
    return atlas, cell, metrics


def timing(new, previous):
    for group in ('animations', 'sideViewAnimations'):
        for name, old in previous.get(group, {}).items():
            clip = new[group][name]
            assert math.isfinite(clip['fps']) and clip['fps'] > 0, name
            assert tuple(clip['framesByDirection']) == tuple(old['framesByDirection']), name
            assert {len(route) for route in clip['framesByDirection'].values()} == {len(clip['frames'])}, name
            assert clip['loop'] == old['loop'], name
            assert math.isclose(len(clip['frames']) / clip['fps'], len(old['frames']) / old['fps']), name
    assert new['motion'] == previous['motion']
    expected_render = {**previous['render'], 'smoothSampling': False}
    if new['meta']['variant'] == 'runner':
        expected_render['paceByTrackProfile'] = True
    assert new['render'] == expected_render
    assert new['movement'] == previous['movement']


def median_height(names, metrics):
    return median(metrics[name][0][3] - metrics[name][0][1] for name in names)


def distinct(names, metrics):
    return len({metrics[name][1] for name in names})


def validate_world(root_manifest, reference_hash):
    results = {}
    baseline_clips = None
    for variant in WORLD_CELLS:
        path = HELIA / f'helia-atlas-v16-{variant}.json'
        atlas, cell, metrics = inspect(path, BUDGETS[variant], 4096 if variant in ('detail', 'desktop') else 2048)
        previous = read(HELIA / path.name.replace('-v16-', '-v15-'))
        timing(atlas, previous)
        clips = atlas['animations']
        if baseline_clips is None:
            baseline_clips = clips, atlas['sideViewAnimations']
        assert (clips, atlas['sideViewAnimations']) == baseline_clips, variant
        assert atlas['meta']['referenceSha256'] == reference_hash, variant
        expected_target = {'atlas': '../' + path.name, 'image': '../' + atlas['meta']['image']}
        assert root_manifest['runtime']['atlas_targets'][variant] == expected_target, variant
        idle = clips['idle']['framesByDirection']
        assert tuple(idle) == DIRECTIONS
        assert distinct([route[0] for route in idle.values()], metrics) == len(DIRECTIONS), variant
        direction_results = {}
        for direction in DIRECTIONS:
            name = idle[direction][0]
            bounds = metrics[name][0]
            assert abs(bounds[3] - cell * .94) <= 2, (variant, direction, bounds)
            assert abs((bounds[3] - bounds[1]) / cell - .70) <= .04, (variant, direction, bounds)
            counts = {}
            for state in ('walk', 'run', 'sprint'):
                clip = clips[state]
                route = clip['framesByDirection'][direction]
                counts[state] = distinct(route, metrics)
                assert len(route) == 16 and counts[state] >= 8, (variant, direction, state, counts)
                assert .62 <= median_height(route, metrics) / cell <= .75, (variant, direction, state)
                for contact in clip['contactFrames']:
                    assert abs(metrics[route[contact]][0][3] / cell - .94) <= .045, (variant, direction, state)
            required = {'idle': 8, 'start': 6, 'stop': 6, 'turn': 6, 'takeoff': 5, 'jump': 6,
                        'fall': 6, 'land': 7, 'crouch': 4, 'crawl': 8, 'slide': 4,
                        'wave': 8, 'celebrate': 12, 'win': 12}
            for state, count in required.items():
                route = clips[state]['framesByDirection'][direction]
                assert len(route) == count and distinct(route, metrics) >= 3, (variant, direction, state)
            for state in ('crawl-idle', 'crawl', 'slide'):
                for frame in clips[state]['framesByDirection'][direction]:
                    assert abs(metrics[frame][0][3] / cell - .94) <= .065, (variant, direction, state, frame)
            assert clips['land']['framesByDirection'][direction][-1] == name, (variant, direction)
            direction_results[direction] = counts
        results[variant] = {
            'cell': cell, 'decodedBytes': atlas['meta']['decodedBytes'],
            'spriteBytes': path.with_name(atlas['meta']['image']).stat().st_size,
            'logicalFrames': len(atlas['frames']), 'packedFrames': atlas['meta']['packedPhysicalFrameCount'],
            'directions': direction_results, 'imageRevision': atlas['meta']['imageRevision'],
        }
    assert len({item['cell'] for item in results.values()}) == len(WORLD_CELLS), results
    return results


def face_direction(image, rect, bounds, cell):
    left, top, right, _ = bounds
    head = image.crop((rect[0] + left, rect[1] + top, rect[0] + right,
                       rect[1] + top + round(cell * .30)))
    width = head.width
    silhouette = head.getchannel('A').point(lambda alpha: 255 if alpha > 96 else 0).getbbox()
    pixels = iter(head.tobytes())
    face = [index % width for index, (r, g, b, a) in enumerate(zip(pixels, pixels, pixels, pixels))
            if a >= 224 and r >= 165 and g >= 92 and 22 <= r - g <= 94 and g - b >= 16]
    return (median(face) + .5 - (silhouette[0] + silhouette[2]) / 2) / cell if face else 0


def validate_runner():
    path = HELIA / 'dino-run-v16/atlas.json'
    atlas, cell, metrics = inspect(path, RUNNER_BUDGET, 2048)
    previous = read(HELIA / 'dino-run-v15/atlas.json')
    timing(atlas, previous)
    clips = atlas['animations']
    rules = read(ROOT / 'resources/game/runner-rules.json')
    ceiling = min(item['y'] for item in rules['obstacleCatalog'] if item['y'] > 0)
    ratio = read(ROOT / 'resources/game/character-visual-standard-v2.json')['characters']['helia']['standingHeightRatios']['sideView']
    directions = {}
    with Image.open(path.with_name(atlas['meta']['image'])) as sprites:
        image = sprites.convert('RGBA')
    for direction, sign in (('e', 1), ('w', -1)):
        routes = {state: clip['framesByDirection'][direction] for state, clip in clips.items()}
        run, sprint = routes['run'], routes['sprint']
        facing = {}
        for state in ('run', 'sprint'):
            route = routes[state]
            count = distinct(route, metrics)
            assert len(route) == 32 and count >= 24, (direction, state, count)
            assert .96 <= median_height(route, metrics) / cell / ratio <= 1.05, (direction, state)
            assert clips[state]['frames'] == clips[state]['framesByDirection']['e']
            for contact in clips[state]['contactFrames']:
                assert abs(metrics[route[contact]][0][3] / cell - .94) <= .025, (direction, state, contact)
            signs = [sign * face_direction(image, frame_rect(atlas['frames'][frame]), metrics[frame][0], cell)
                     for frame in route]
            assert min(signs) > .025, (direction, state, min(signs))
            facing[state] = round(min(signs), 4)
        assert {metrics[name][1] for name in run}.isdisjoint(metrics[name][1] for name in sprint), direction
        assert metrics[routes['land'][-1]][1] == metrics[run[0]][1], direction
        assert all(distinct(routes[state], metrics) >= 4 for state in ('takeoff', 'jump', 'fall', 'land')), direction
        slide = [metrics[name][0] for name in routes['slide'] + routes['slide-enter']]
        clearance = max((.94 - top / cell) * rules['bodyHeight'] / ratio for _, top, _, _ in slide)
        assert len(routes['slide']) == distinct(routes['slide'], metrics) == 8, direction
        assert clearance < ceiling and all(abs(bottom - cell * .94) <= 2 for _, _, _, bottom in slide), direction
        for state, fps in RUNNER_TRANSITIONS.items():
            assert clips[state]['fps'] == fps and not clips[state]['loop'] and len(routes[state]) >= 4, state
        directions[direction] = {
            'runFrames': len(run), 'runVisibleFrames': distinct(run, metrics),
            'sprintFrames': len(sprint), 'sprintVisibleFrames': distinct(sprint, metrics),
            'minimumFacingOffset': facing, 'slideFrames': len(routes['slide']),
            'slideVisibleHeight': round(clearance, 3), 'obstacleCeiling': ceiling,
        }
    return {'cell': cell, 'decodedBytes': atlas['meta']['decodedBytes'],
            'imageRevision': atlas['meta']['imageRevision'], 'directions': directions}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--write-report', action='store_true')
    args = parser.parse_args()
    layout = read(SOURCE / 'layout.json')
    for name, spec in layout['sources'].items():
        for pose in sheet(spec):
            low, high = pose.getchannel('A').getextrema()
            assert low == 0 and high >= 254, name
    assert tuple(layout['directions']) == DIRECTIONS
    manifests = HELIA / 'manifests'
    legacy_name = 'character_manifest_v4.json'
    versioned_name = 'character_manifest_v4-v16.json'
    legacy = read(manifests / legacy_name)
    candidate = read(manifests / versioned_name)
    assert legacy['character_key'] == candidate['character_key'] == 'helia' and legacy['pack_version'] == 15
    assert candidate['pack_version'] == 16 and candidate['activation']['fallback'] == legacy_name
    roster = read(HELIA.parent / 'character-manifest-v4.json')
    entry = next(item for item in roster['characters'] if item['slug'] == 'helia')
    motion = read(ROOT / 'resources/game/character-motion.json')
    definition = next(item for item in motion['characters'] if item['slug'] == 'helia')
    enabled = candidate['activation']['enabled']
    assert isinstance(enabled, bool)
    active_name = versioned_name if enabled else legacy_name
    active_version = 16 if enabled else 15
    assert entry['pack_version'] == definition['packVersion'] == active_version
    assert entry['manifest'] == 'helia/manifests/' + active_name
    assert definition.get('assetManifest', 'assets/characters/helia/manifests/' + legacy_name) == 'assets/characters/' + entry['manifest']
    assert definition['identityContract'] == 'assets/characters/helia/manifests/' + read(manifests / active_name)['identity_contract']
    assert candidate['production_status'] == (entry['production_status'] if enabled else 'candidate')
    reference_hash = layout['referenceSha256']
    assert read(manifests / candidate['identity_contract'])['reference_sha256'] == reference_hash
    assert all((manifests / field).is_file() for field in (
        candidate['runtime']['asset_manifest'], candidate['runtime']['animation_manifest'],
        candidate['runtime']['ability_profile'], candidate['runtime']['motion_profile']))

    documentation = ROOT / 'docs/dcs-v16/helia'
    rollback = read(documentation / 'legacy-inventory.json')
    for relative, expected in rollback['sourceFiles'].items():
        path = ROOT.parent / relative
        if enabled and path == manifests / 'helia_motion_profile.json':
            path = documentation / 'legacy-motion-profile-v15.json'
        assert digest(path) == expected, f'Legacy asset changed: {relative}'

    report = {
        'character_key': 'helia', 'pack_version': 16, 'art_revision': ART_REVISION,
        'status': 'released' if enabled else 'candidate',
        'asset_validation': 'passed', 'reference_sha256': reference_hash,
        'sourceFiles': len(layout['sources']), 'legacySourceFilesVerified': len(rollback['sourceFiles']),
        'world': validate_world(candidate, reference_hash), 'runner': validate_runner(),
        'independent_art_review': 'pending', 'physical_device_acceptance': 'pending',
    }
    path = manifests / 'helia_qa_status_v16.json'
    if args.write_report:
        write(path, report)
    else:
        assert read(path) == report, 'The Helia V16 QA report does not match the measured source assets'
    print('Helia V16: release pointers, original V15 assets, six qualities, eight directions and dedicated Dino Run validated.')


if __name__ == '__main__':
    main()
