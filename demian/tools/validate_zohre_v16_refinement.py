from pathlib import Path

from PIL import Image

from build_zohre_v16_refinement import (
    BASE, CANDIDATE, CHARACTER, ROLLBACK, ROOT, RUNNER_CLEARANCE_PX, SOURCE, VARIANTS,
    read_json, sha256,
)
from validate_zohre_v16 import verify_atlas


def validate(root: Path = CANDIDATE):
    descriptor = read_json(root / 'candidate.json')
    assert descriptor['schemaVersion'] == 1 and descriptor['slug'] == 'zohre'
    assert descriptor['packVersion'] == 16 and descriptor['active'] is False
    assert descriptor['rollback']['packVersion'] == 16 and descriptor['rollback']['baseCommit'] == BASE
    assert set(descriptor['rollback']['assets']) == set(ROLLBACK)
    for path, expected in descriptor['rollback']['assets'].items():
        assert sha256(CHARACTER / path) == expected, path
    layout = read_json(SOURCE / 'layout.json')
    assert sha256(SOURCE / 'layout.json') == descriptor['sourceLayoutSha256']
    assert layout['referenceSha256'] == descriptor['referenceSha256']
    for name, board in layout['boards'].items():
        source = SOURCE / f'{name}.webp'
        assert sha256(source) == board['sha256'], name
        assert len(board['cells']) == 16, name
        with Image.open(source) as sheet:
            assert sheet.mode == 'RGBA'
            for i, box in enumerate(board['cells']):
                assert i % 4 * 320 < box[0] < box[2] < (i % 4 + 1) * 320, (name, i)
                assert i // 4 * 320 < box[1] < box[3] < (i // 4 + 1) * 320, (name, i)
                assert sheet.crop(box).getchannel('A').getextrema() == (0, 255), (name, i)
    portrait = descriptor['portrait']
    assert sha256(root / portrait['image']) == portrait['sha256']
    assert set(descriptor['variants']) == {*VARIANTS, 'runner'}

    world = None
    for variant, entry in descriptor['variants'].items():
        runner = variant == 'runner'
        origin = descriptor['provenance']['runner' if runner else 'world']
        measured = verify_atlas(root, variant, entry, origin, slide_frames=3)
        atlas = read_json(root / entry['atlas'])
        width, height = atlas['meta']['size'].values()
        if variant in {'lite', 'compact', 'runtime', 'mobile', 'runner'}:
            assert max(width, height) <= 2048, variant
        if variant == 'lite':
            assert entry['decodedBytes'] <= 4 * 1024 * 1024
        if runner:
            assert measured['maxSlideHeightPx'] <= RUNNER_CLEARANCE_PX, measured
            rules = read_json(ROOT / 'resources/game/runner-rules.json')
            rendered_height = rules['bodyHeight'] * measured['maxSlideHeightPx'] / (
                measured['frameSizePx'] * atlas['render']['referenceBodyHeightRatio']
            )
            assert rendered_height <= rules['duckHeight'], rendered_height
            for state, first in (('run', 0), ('sprint', 8)):
                clip = atlas['animations'][state]
                for facing, mirror in (('framesRight', False), ('framesLeft', True)):
                    names = clip[facing]
                    assert len(names) == len({tuple(atlas['frames'][name].values()) for name in names}) == 8
                    assert [origin[name]['cell'] for name in names] == list(range(first, first + 8))
                    assert all(origin[name]['board'] == 'runner' and origin[name]['mirrored'] is mirror
                               for name in names)
            print(f"Zohre refinement runner slide: {measured['maxSlideHeightPx']} px / {RUNNER_CLEARANCE_PX} px")
        elif world is None:
            world = measured
        else:
            assert measured == world, variant
        print(f"{variant}: {width} × {height}, {entry['regions']} regions, {entry['decodedBytes']:,} decoded bytes")


if __name__ == '__main__':
    validate()
