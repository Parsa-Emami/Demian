import argparse
import math
import subprocess
from pathlib import Path
from statistics import median

import numpy as np
from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, digest, logical_frame, read_json
from check_helia_reference import GOLDEN, MANIFEST, POLICY, PROFILES, check_files, same

REVISION = '16.7'
SEAL = GOLDEN.with_name('helia-v167.json')
COMBAT = ROOT / 'public/assets/combat'
LIBRARIES = ('references/v16c-1', 'directional-jump-v1')


def gait_metrics(path):
    atlas = read_json(path)
    meta = atlas['meta']
    cell = meta['frameSize']['w']
    ground = round(.94 * cell)
    with Image.open(path.with_name(meta['image'])) as source:
        sheet = source.convert('RGBA')
    result = {}
    for gait in ('walk', 'run', 'sprint'):
        deltas, heights = [], []
        for direction, route in atlas['animations'][gait]['framesByDirection'].items():
            frames = [logical_frame(sheet, atlas['frames'][name], cell) for name in route]
            for i in (0, len(frames) // 2):
                same(frames[i].getbbox()[3], ground, f'{path.name}/{gait}/{direction}/{i} foot contact')
            heights.append(median(frame.getbbox()[3] - frame.getbbox()[1] for frame in frames) / (.7 * cell))
            samples = []
            for frame in frames:
                upper = np.asarray(frame)[:int(cell * .49), :, 3] > 120
                if not upper.any():
                    raise ValueError(f'{path.name}/{gait}/{direction} missing upper silhouette')
                samples.append((np.nonzero(upper)[1].mean(), frame.getbbox()[1]))
            deltas.extend(math.dist(a, b) / cell for a, b in zip(samples, samples[1:] + samples[:1], strict=True))
        result[gait] = dict(maxUpperStep=round(max(deltas), 6), minMedianHeight=round(min(heights), 6),
                            maxMedianHeight=round(max(heights), 6))
    return result


def verify_baseline(pack):
    record = read_json(SEAL)
    for profile in PROFILES:
        stats = gait_metrics(atlas_path(pack, 'helia', 16, profile))
        same({name: row['maxUpperStep'] for name, row in stats.items()},
             record['profiles'][profile]['rc1MaxUpperStep'], profile + ' historical step')


def verify_pack(pack):
    record = read_json(SEAL)
    same(read_json(POLICY)['previousPracticeReference'], dict(character='helia', revision=REVISION,
         contract=read_json(CONTRACT)['id'], seal=SEAL.relative_to(ROOT).as_posix()), 'Practice policy')
    same(record['revision'], REVISION, 'golden art')
    same(record['character'], 'helia', 'golden character')
    same(record['contractSha256'], digest(CONTRACT), 'golden contract')
    same(record['baselineSha256'], digest(GOLDEN), 'historical RC1')
    same(set(record['profiles']), set(PROFILES), 'golden coverage')
    check_files(ROOT / 'sources/helia-v167', record['sources'])
    check_files(pack, record['pack'])
    for library in LIBRARIES:
        check_files(COMBAT / library / 'helia', record['combat'][library])
    for profile in PROFILES:
        path = atlas_path(pack, 'helia', 16, profile)
        expected = record['profiles'][profile]
        same(expected['cellPx'], read_json(CONTRACT)['geometry']['profileCells'][profile], profile + ' cell')
        same(digest(path), expected['atlasSha256'], profile + ' atlas')
        same(digest(path.with_name(read_json(path)['meta']['image'])), expected['imageSha256'], profile + ' texture')
        actual = gait_metrics(path)
        same(actual, expected['gaits'], profile + ' gait drift')
        for gait, row in actual.items():
            if (row['minMedianHeight'] < .96 or row['maxMedianHeight'] > 1.05
                    or row['maxUpperStep'] > expected['rc1MaxUpperStep'][gait] + .5 / expected['cellPx']):
                raise ValueError(f'{profile}/{gait} scale or stride discontinuity')
    subprocess.run(['node', 'tools/qa/helia_motion.mjs', str(pack.resolve()), 'helia', '', REVISION],
                   cwd=ROOT, check=True)


def verify_site(site):
    practice = site / 'assets/characters/helia'
    record = read_json(SEAL)
    check_files(practice, record['practice'])
    same(read_json(practice / MANIFEST)['art_revision'], REVISION, 'Practice manifest')
    same(read_json(site / 'release-version.json')['characterRevisions']['helia'], REVISION, 'Practice loader')
    for library in LIBRARIES:
        check_files(site / 'assets/combat' / library / 'helia', record['combat'][library])


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--site', required=True, type=Path)
    verify_site(parser.parse_args().site)
