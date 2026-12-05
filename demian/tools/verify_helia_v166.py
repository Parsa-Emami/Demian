import argparse
import json
from pathlib import Path

from PIL import Image

from build_helia_v16 import digest, read
from build_helia_v164 import unpack, visible_signature
from build_helia_v166 import RUNNER_TARGETS, SPEC, TARGETS
from helia_motion_art import box


PROFILES = ('lite', 'compact', 'runtime', 'mobile', 'desktop', 'detail', 'runner')


def open_profile(root, profile):
    path = root / ('dino-run-v16/atlas.json' if profile == 'runner' else f'helia-atlas-v16-{profile}.json')
    atlas = read(path)
    image_path = path.with_name(atlas['meta']['image'])
    with Image.open(image_path) as image:
        assert digest(image_path) == atlas['meta']['imageRevision'], image_path
        assert image.width * image.height * 4 == atlas['meta']['decodedBytes'], image_path
        decoded = unpack(atlas, image.convert('RGBA'))
    return atlas, decoded, image_path.stat().st_size


def profile_evidence(previous_root, candidate_root, profile):
    previous, base, old_bytes = open_profile(previous_root, profile)
    candidate, artwork, new_bytes = open_profile(candidate_root, profile)
    assert previous['meta']['artRevision'] == '16.5'
    assert candidate['meta']['artRevision'] == '16.6'
    assert candidate['meta']['frameSize'] == previous['meta']['frameSize']
    assert all(candidate[key] == previous[key] for key in ('pivot', 'display', 'movement', 'render', 'motion'))
    targets = RUNNER_TARGETS if profile == 'runner' else TARGETS
    unchanged = 0
    decoded = {}
    ground_error = 0
    cell = candidate['meta']['frameSize']['w']
    for group in ('animations', 'sideViewAnimations'):
        assert candidate.get(group, {}).keys() == previous.get(group, {}).keys()
        for state, clip in candidate.get(group, {}).items():
            old = previous[group][state]
            assert abs(len(clip['frames']) / clip['fps'] - len(old['frames']) / old['fps']) < 1e-8
            assert clip['framesByDirection'].keys() == old['framesByDirection'].keys()
            for direction, names in clip['framesByDirection'].items():
                frames = [artwork[name] for name in names]
                pixels = [visible_signature(frame) for frame in frames]
                before = [visible_signature(base[name]) for name in old['framesByDirection'][direction]]
                if group == 'animations' and state in targets:
                    assert len(frames) == len(set(pixels)) == targets[state], (profile, state, direction)
                    decoded.setdefault(state, {})[direction] = {'v165': len(set(before)), 'v166': len(set(pixels))}
                    ground_error = max(ground_error, *(abs(box(frame)[3] - round(cell * .94)) for frame in frames))
                else:
                    assert pixels == before, (profile, group, state, direction)
                    unchanged += len(pixels)
    assert ground_error <= max(2, round(.04 * cell)), (profile, ground_error)
    return {
        'cell': cell,
        'dimensions': candidate['meta']['size'],
        'imageSha256': candidate['meta']['imageRevision'],
        'sourceImageBytes': {'v165': old_bytes, 'v166': new_bytes},
        'decodedBytes': {'v165': previous['meta']['decodedBytes'], 'v166': candidate['meta']['decodedBytes']},
        'unchangedExposures': unchanged,
        'maxGroundErrorPx': ground_error,
        'actionCoverage': decoded,
    }


def verify(previous, candidate):
    old = read(previous / 'manifests/helia_qa_status_v16.json')
    new = read(candidate / 'manifests/helia_qa_status_v16.json')
    assert old['nativeMasters'] == new['nativeMasters']
    descriptor = read(SPEC)
    return {
        'baselineRevision': '16.5', 'artRevision': '16.6',
        'nativeMasters': new['nativeMasters'],
        'poseProvenance': new['poseProvenance'],
        'source': descriptor['additionalSource'],
        'profiles': {name: profile_evidence(previous, candidate, name) for name in PROFILES},
        'independentArtReview': descriptor['independentArtReview'],
        'physicalDeviceAcceptance': descriptor['physicalDeviceAcceptance'],
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--baseline', required=True, type=Path)
    parser.add_argument('--candidate', required=True, type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.baseline, args.candidate), indent=2))
