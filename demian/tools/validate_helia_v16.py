import argparse
import hashlib
from statistics import median

from PIL import Image

from helia_v16_assets import HELIA, ROOT, SOURCE, animation_frame_names, digest, frame_rect, load_sheet, read, write
from validate_character_pack_v15 import BUDGETS, DIRECTIONS, VARIANTS


def inspect_atlas(path, budget):
    atlas = read(path)
    meta = atlas['meta']
    sprite = path.with_name(meta['image'])
    assert meta['version'] == 16 and meta['imageRevision'] == digest(sprite), path
    assert atlas['pivot'] == {'x': .5, 'y': .94}, path
    assert atlas['render']['lockBodyScale'] and atlas['render']['physicsOwnsJumpHeight'], path
    assert meta['generatedFrameCount'] == len(atlas['frames']), path
    metrics, hashes, cells = {}, {}, {}
    with Image.open(sprite) as original:
        image = original.convert('RGBA')
        assert image.size == (meta['size']['w'], meta['size']['h']), path
        assert image.width * image.height * 4 == meta['decodedBytes'] <= budget * 1024 ** 2, path
        for name, bounds in atlas['frames'].items():
            rect = frame_rect(bounds)
            x, y, right, bottom = rect
            assert 0 <= x < right <= image.width and 0 <= y < bottom <= image.height, name
            if rect not in cells:
                frame = image.crop(rect)
                box = frame.getchannel('A').point(lambda alpha: 255 if alpha > 32 else 0).getbbox()
                assert box and 0 < box[0] < box[2] < frame.width and 0 < box[1] < box[3] < frame.height, name
                cells[rect] = box, hashlib.sha256(frame.tobytes()).hexdigest()
            metrics[name], hashes[name] = cells[rect]
    for clips in (atlas['animations'], atlas.get('sideViewAnimations', {})):
        for name, clip in clips.items():
            assert set(animation_frame_names(clip)) <= atlas['frames'].keys(), (path, name)
    return atlas, metrics, hashes


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--write-report', action='store_true')
    args = parser.parse_args()
    layout = read(SOURCE / 'layout.json')
    for spec in layout['sources'].values():
        poses = load_sheet(spec)
        assert len({pose.tobytes() for pose in poses}) == len(poses), spec['file']
        assert all(pose.getchannel('A').getextrema() == (0, 255) for pose in poses), spec['file']
    assert set(layout['directions']) == set(DIRECTIONS)
    variants = {}
    cell_sizes = set()
    for quality in VARIANTS:
        path = HELIA / f'helia-atlas-v16-{quality}.json'
        atlas, metrics, hashes = inspect_atlas(path, BUDGETS[quality])
        legacy = read(HELIA / f'helia-atlas-v15-{quality}.json')
        assert atlas['sideViewAnimations'] == legacy['sideViewAnimations']
        assert {k: v for k, v in atlas['animations'].items() if k != 'sprint'} == {
            k: v for k, v in legacy['animations'].items() if k != 'sprint'}
        sprint = atlas['animations']['sprint']
        assert len(sprint['frames']) == 16 and sprint['fps'] == 30 and sprint['contactFrames'] == [0, 8]
        assert tuple(sprint['framesByDirection']) == DIRECTIONS
        cell = atlas['meta']['frameSize']['w']
        cell_sizes.add(cell)
        if quality == 'detail':
            assert cell == 128
        for names in sprint['framesByDirection'].values():
            assert len({hashes[name] for name in names}) == 16, quality
            assert all(abs(metrics[name][3] / cell - .94) <= .05 for name in names), quality
        routes = atlas['animations']['idle']['framesByDirection']
        assert tuple(routes) == DIRECTIONS
        idle_names = [route[0] for route in routes.values()]
        assert len({hashes[name] for name in idle_names}) == len(DIRECTIONS)
        for name in idle_names:
            _, top, _, bottom = metrics[name]
            assert abs(bottom - cell * .94) <= 2.5, (quality, name)
            assert abs(bottom - top - cell * .70) <= max(cell * .035, 2), (quality, name)
        variants[quality] = {key: atlas['meta'][key] for key in ('decodedBytes', 'generatedFrameCount', 'imageRevision')}
    assert len(cell_sizes) == len(VARIANTS)
    runner, metrics, hashes = inspect_atlas(HELIA / 'dino-run-v16/atlas.json', 6)
    previous = read(HELIA / 'dino-run-v15/atlas.json')
    assert runner['motion'] == previous['motion'] and runner['render'] == previous['render']
    rules = read(ROOT / 'resources/game/runner-rules.json')
    ratio = read(ROOT / 'resources/game/character-visual-standard-v2.json')['characters']['helia']['standingHeightRatios']['sideView']
    ceiling = min(item['y'] for item in rules['obstacleCatalog'] if item['y'] > 0)
    cell = runner['meta']['frameSize']['w']
    runner_stats = {}
    for direction in ('e', 'w'):
        selections = {state: clip['framesByDirection'][direction] for state, clip in runner['animations'].items()}
        run, sprint = selections['run'], selections['sprint']
        assert len(run) == len(sprint) == 32
        assert all(len({hashes[name] for name in gait}) == 32 for gait in (run, sprint))
        assert {hashes[name] for name in run}.isdisjoint(hashes[name] for name in sprint)
        for state, count in (('takeoff', 6), ('jump', 6), ('fall', 6), ('land', 8)):
            names = selections[state]
            assert len(names) == len({hashes[name] for name in names}) == count, (direction, state)
            assert abs(count / runner['animations'][state]['fps'] - len(previous['animations'][state]['frames'])
                       / previous['animations'][state]['fps']) < 1e-9, state
        assert len(set(hashes[name] for name in selections['idle'])) == len(selections['idle'])
        assert hashes[selections['land'][-1]] == hashes[selections['idle'][0]]
        for gait in (run, sprint):
            height = median(metrics[name][3] - metrics[name][1] for name in gait)
            assert .96 <= height / cell / ratio <= 1.05, (direction, height)
        slide = [metrics[name] for name in selections['slide']]
        clearance = max((.94 - top / cell) * rules['bodyHeight'] / ratio for _, top, _, _ in slide)
        assert len({hashes[name] for name in selections['slide']}) == 8
        assert clearance < ceiling and all(abs(bottom - cell * .94) < 2 for _, _, _, bottom in slide), (direction, clearance)
        runner_stats[direction] = {'sprintFrames': len(sprint), 'slideFrames': len(slide),
                                   'slideVisibleHeight': round(clearance, 3), 'obstacleCeiling': ceiling}
    report = {
        'character_key': 'helia', 'pack_version': 16, 'status': 'candidate',
        'asset_validation': 'passed', 'reference_sha256': layout['referenceSha256'],
        'world_variants': variants,
        'runner': {'decodedBytes': runner['meta']['decodedBytes'], 'directions': runner_stats},
        'production_acceptance': 'pending',
    }
    path = HELIA / 'manifests/helia_qa_status_v16.json'
    if args.write_report:
        write(path, report)
    else:
        assert read(path) == report, 'Regenerate the measured Helia V16 report'
    print('Helia V16: eight direction sprint, six qualities, dual runner gaits, air transitions and low slide verified.')


if __name__ == '__main__':
    main()
