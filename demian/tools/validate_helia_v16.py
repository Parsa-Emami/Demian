import argparse
import hashlib
import math
from statistics import median

from PIL import Image

from build_helia_v16 import HELIA, ROOT, SOURCE, WORLD_CELLS, digest, frame_rect, read, sheet, used_frames, write
from validate_character_pack_v15 import BUDGETS, DIRECTIONS


def inspect(path, max_mib, max_axis):
    atlas = read(path)
    meta = atlas['meta']
    image_path = path.with_name(meta['image'])
    assert meta['slug'] == 'helia' and meta['version'] == 16, path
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
        assert new.get(group, {}).keys() == previous.get(group, {}).keys(), group
        for name, clip in new.get(group, {}).items():
            old = previous[group][name]
            assert math.isfinite(clip['fps']) and clip['fps'] > 0, name
            assert tuple(clip['framesByDirection']) == tuple(old['framesByDirection']), name
            assert {len(route) for route in clip['framesByDirection'].values()} == {len(clip['frames'])}, name
            assert clip['loop'] == old['loop'], name
            assert math.isclose(len(clip['frames']) / clip['fps'], len(old['frames']) / old['fps']), name
    assert new['motion'] == previous['motion']
    expected_render = {**previous['render']}
    if new['meta']['variant'] == 'lite':
        expected_render['smoothSampling'] = False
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


def validate_runner():
    path = HELIA / 'dino-run-v16/atlas.json'
    atlas, cell, metrics = inspect(path, 6, 2048)
    previous = read(HELIA / 'dino-run-v15/atlas.json')
    timing(atlas, previous)
    clips = atlas['animations']
    rules = read(ROOT / 'resources/game/runner-rules.json')
    ceiling = min(item['y'] for item in rules['obstacleCatalog'] if item['y'] > 0)
    ratio = read(ROOT / 'resources/game/character-visual-standard-v2.json')['characters']['helia']['standingHeightRatios']['sideView']
    directions = {}
    for direction in ('e', 'w'):
        routes = {state: clip['framesByDirection'][direction] for state, clip in clips.items()}
        run, sprint = routes['run'], routes['sprint']
        for state in ('run', 'sprint'):
            route = routes[state]
            assert len(route) == distinct(route, metrics) == 32, (direction, state)
            assert .96 <= median_height(route, metrics) / cell / ratio <= 1.05, (direction, state)
        assert {metrics[name][1] for name in run}.isdisjoint(metrics[name][1] for name in sprint), direction
        assert metrics[routes['land'][-1]][1] == metrics[routes['idle'][0]][1], direction
        assert all(distinct(routes[state], metrics) >= 4 for state in ('takeoff', 'jump', 'fall', 'land')), direction
        slide = [metrics[name][0] for name in routes['slide']]
        clearance = max((.94 - top / cell) * rules['bodyHeight'] / ratio for _, top, _, _ in slide)
        assert len(slide) == distinct(routes['slide'], metrics) == 8, direction
        assert clearance < ceiling and all(abs(bottom - cell * .94) <= 2 for _, _, _, bottom in slide), direction
        directions[direction] = {'runFrames': len(run), 'sprintFrames': len(sprint), 'slideFrames': len(slide),
                                 'slideVisibleHeight': round(clearance, 3), 'obstacleCeiling': ceiling}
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
        'character_key': 'helia', 'pack_version': 16, 'status': 'released' if enabled else 'candidate',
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
