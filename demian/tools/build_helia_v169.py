import argparse
import subprocess
from pathlib import Path
from statistics import median

from PIL import Image

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, audit_atlas, digest, read_json
from build_helia_v16 import write
from build_helia_v164 import repack, unpack, visible_signature
from build_helia_v168 import build as restore
from check_helia_reference import MANIFEST, PROFILES, check_files, same
from check_helia_v168 import reference as previous_reference
from helia_motion_art import box
from helia_v169_motion import GAITS, runner_routes, world_routes

REVISION = '16.9'
LIMITS = {'lite': (2048, 6), 'compact': (2048, 8), 'runtime': (2304, 18), 'mobile': (2560, 25),
          'desktop': (4096, 24), 'detail': (4096, 38), 'runner': (2048, 5)}


def measure(atlas, images, previous, baseline, *, redrawn=()):
    stable = 0
    results = {}
    runner = atlas['meta']['variant'] == 'runner'
    allowed = {'walk', 'ready', 'slide', 'slide-enter', *atlas['motion'].get('slideExitClips', [])}
    for group in ('animations', 'sideViewAnimations'):
        for name, clip in atlas.get(group, {}).items():
            before = previous[group][name]
            label = f'{group}:{name}'
            same(round(1000 * len(clip['frames']) / clip['fps'], 4),
                 round(1000 * len(before['frames']) / before['fps'], 4), label + ' duration')
            results[label] = {}
            for direction, route in clip['framesByDirection'].items():
                frames = [images[k] for k in route]
                current = [visible_signature(frame) for frame in frames]
                old = [visible_signature(baseline[k]) for k in before['framesByDirection'][direction]]
                if name not in redrawn and ((runner and name not in allowed) or (group == 'sideViewAnimations' and name not in GAITS)):
                    same(current, old, label + '/' + direction)
                stable += sum(a == b for a, b in zip(current, old))
                bounds = [box(frame) for frame in frames]
                results[label][direction] = dict(exposures=len(route), decodedPoses=len(set(current)),
                    baselineDecodedPoses=len(set(old)), medianBodyHeightPx=median(y2 - y1 for _, y1, _, y2 in bounds))
    return dict(preservedExposures=stable, clips=results)


def upgrade(output):
    check_files(output, previous_reference()['pack'])
    contract = read_json(CONTRACT)
    results = {}
    for profile in PROFILES:
        path = atlas_path(output, 'helia', 16, profile)
        atlas = read_json(path)
        previous = read_json(path)
        texture = path.with_name(atlas['meta']['image'])
        with Image.open(texture) as source:
            baseline = unpack(atlas, source.convert('RGBA'))
            artwork = baseline.copy()
            if profile == 'runner':
                runner_routes(atlas, artwork)
            else:
                world_routes(atlas, artwork, source)
            repack(atlas, artwork, source, path, revision=REVISION, profile_limits=LIMITS)
        meta = atlas['meta']
        pins = dict(atlasSha256=digest(path), imageSha256=meta['imageRevision'])
        report = audit_atlas(path, contract, 'helia', REVISION, profile, pins)
        same(report['issues'], [], profile + ' animation contract')
        with Image.open(texture) as source:
            decoded = unpack(atlas, source.convert('RGBA'))
        results[profile] = dict(atlas=path.relative_to(output).as_posix(), cell=meta['frameSize']['w'],
            decodedBytes=meta['decodedBytes'], baselineDecodedBytes=previous['meta']['decodedBytes'],
            imageSha256=meta['imageRevision'], **measure(atlas, decoded, previous, baseline))
    for path in (output / 'manifests').glob('*.json'):
        data = read_json(path)
        same(data['art_revision'], '16.8', path.name + ' source')
        data.update(art_revision=REVISION, baselineArtRevision='16.8')
        if path == output / MANIFEST:
            data['display_name'] = 'Helia V16.9 / هلیا'
        if path.name == 'helia_qa_status_v16.json':
            data.update(atlases=results, motionSourceRevision='16.8')
        if path.name == 'helia_animation_manifest_v16.json':
            for mode, profile, group in [('world', 'mobile', 'animations'), ('sideView', 'mobile', 'sideViewAnimations'),
                                         ('runner', 'runner', 'animations')]:
                for state, row in data['clips'][mode].items():
                    stats = results[profile]['clips'][group + ':' + state]
                    row.update(exposures=stats['e']['exposures'],
                               decodedPoses={d: item['decodedPoses'] for d, item in stats.items()})
            data['provenance'].update(motionSourceRevision='16.8', refinement='32-step directional strides and unit-scale slide',
                generators={name: digest(Path(__file__).with_name(name))
                            for name in ('helia_v169_motion.py', 'helia_v169_slide.py')})
        write(path, data, compact=path.name in ('helia_qa_status_v16.json', 'helia_animation_manifest_v16.json'))


def build(output):
    from check_helia_v169 import reference, verify_motion

    restore(output)
    upgrade(output)
    record = reference()
    check_files(output, record['pack'])
    for profile in PROFILES:
        verify_motion(output, profile, record['profiles'][profile])
    subprocess.run(['node', 'tools/qa/helia_motion.mjs', str(output.resolve()), 'helia', '', REVISION],
                   cwd=ROOT, check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path)
    build(parser.parse_args().out)
