import argparse
import json
import subprocess
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image

from pack_reference_characters import (
    ROOT, STANDARD, VERSION as BASE_VERSION, CHARACTERS, FACINGS, PROFILES,
    CELL, HEIGHT, GROUND_PIVOT, check, clean, hash_json, pack_page, verify_page,
    source_inventory, read, write,
)
from combat_reference_rig import CombatRig, file_hash, turnaround_poses, sources
from combat_reference_poses import Pose, sample_keys

VERSION = 'directional-jump-v1'
OUTPUT = ROOT / 'public/assets/combat' / VERSION
BASE = ROOT / 'public/assets/combat/references' / BASE_VERSION
KEYS = {
    'vertical': (
        Pose((0, 5, .01), ((8, -4, -.02), (-8, -4, .05)), ((14, -25), (13, -25))),
        Pose((0, 1, .02), ((12, -16, -.13), (-12, -18, .12)), ((14, -39), (13, -35))),
        Pose((0, 12, .04), ((16, -30, -.21), (-16, -27, .23)), ((18, -33), (15, -36))),
        Pose((0, 8, .06), ((12, -19, -.12), (-13, -12, .16)), ((19, -24), (16, -26))),
        Pose((0, 13, .13), ((10, 0, -.07), (-10, 0, .09)), ((14, -19), (13, -23))),
    ),
    'forward': (
        Pose((4, 3, .15), ((18, -6, -.17), (-18, -7, .24)), ((20, -30), (3, -22))),
        Pose((10, 1, .29), ((24, -22, -.23), (-22, -18, .38)), ((26, -38), (5, -20))),
        Pose((12, 12, .30), ((28, -30, -.30), (-17, -22, .35)), ((26, -33), (14, -24))),
        Pose((10, 9, .27), ((28, -17, -.18), (-16, -9, .28)), ((25, -24), (11, -20))),
        Pose((6, 14, .21), ((20, 0, -.12), (-16, 0, .19)), ((17, -18), (12, -23))),
    ),
    'backward': (
        Pose((-5, 6, -.16), ((12, -7, .12), (-18, -8, .20)), ((19, -31), (15, -29))),
        Pose((-10, 2, -.27), ((20, -19, .18), (-24, -23, -.17)), ((22, -40), (19, -34))),
        Pose((-11, 13, -.26), ((22, -27, .23), (-23, -31, -.24)), ((22, -36), (17, -29))),
        Pose((-9, 10, -.22), ((15, -12, .16), (-24, -17, -.19)), ((24, -27), (17, -22))),
        Pose((-6, 15, -.15), ((13, 0, .06), (-19, 0, -.09)), ((19, -20), (15, -24))),
    ),
}


def contract():
    code = '''
        import { JUMP_VARIANTS, JUMP_FRAME_DURATIONS, JUMP_PHASE_TICKS }
            from './resources/js/game/combat/CombatAirMotion.js';
        import { COMBAT_TICK_RATE } from './resources/js/game/combat/CombatRules.js';
        console.log(JSON.stringify({ variants: JUMP_VARIANTS, durations: JUMP_FRAME_DURATIONS,
            phaseTicks: JUMP_PHASE_TICKS, tickRate: COMBAT_TICK_RATE }));
    '''
    return json.loads(subprocess.check_output(['node', '--input-type=module', '-e', code], cwd=ROOT, text=True))


def inventory(character):
    paths = source_inventory(character)
    for name, file in {
        'directionalJumpAuthoring': Path(__file__),
        'referencePacker': Path(__file__).with_name('pack_reference_characters.py'),
        'directionalJumpTiming': ROOT / 'resources/js/game/combat/CombatAirMotion.js',
    }.items():
        paths[name] = {'path': file.relative_to(ROOT).as_posix(), 'sha256': file_hash(file)}
    return paths


def build(character, directory, rules):
    base = read(BASE / character / 'manifest.json')
    source = inventory(character)
    directory.mkdir(parents=True)
    inputs = sources(ROOT, character)
    turnarounds = turnaround_poses(character, inputs)
    study = Image.open(inputs['poseStudies']).convert('RGBA')
    manifest = {
        'characterId': character, 'assetVersion': VERSION, 'standardVersion': STANDARD,
        'reviewStatus': 'practice-candidate', 'tickRate': rules['tickRate'],
        'baseSourceHash': base['sourceHash'], 'sources': source, 'sourceHash': hash_json(source),
        'profiles': {}, 'clips': {}, 'directionPolicy': 'independent-left-and-right',
    }
    libraries = {}
    for facing, direction in FACINGS.items():
        rig = CombatRig(turnarounds[direction], direction, character, study)
        manifest['clips'][facing], libraries[facing] = {}, {}
        for variant in rules['variants']:
            frames, hashes, sockets = [], [], []
            for pose in sample_keys(KEYS[variant], len(rules['durations'])):
                pixels, landmarks, _ = rig.render(rig.facing_pose(pose))
                image = clean(pixels)
                bounds = image.getbbox()
                check(bounds and min(bounds[:2]) > 0 and max(bounds[2:]) < CELL,
                      character, facing, variant, 'clipped native jump', bounds)
                frames.append(image)
                hashes.append(sha256(image.tobytes()).hexdigest())
                sockets.append(landmarks)
            check(len(set(hashes)) == len(frames), character, facing, variant, 'duplicate native pose')
            libraries[facing][variant] = frames
            manifest['clips'][facing][variant] = {
                'characterId': character, 'direction': facing, 'variant': variant,
                'frameCount': len(frames), 'frameDurations': rules['durations'],
                'phaseTicks': rules['phaseTicks'], 'poseHashes': hashes,
                'authoredKeyCount': len(KEYS[variant]), 'rootMotion': {'owner': 'simulation'},
                'groundContact': [], 'sockets': sockets,
                'contentHash': hash_json({'poses': hashes, 'ticks': rules['durations']}),
            }
    for profile, (cell, width, _, colors) in PROFILES.items():
        atlas = {'assetVersion': VERSION, 'characterId': character, 'profile': profile,
                 'sourceHash': manifest['sourceHash'], 'canvas': [cell, cell],
                 'bodyHeight': round(HEIGHT * cell / CELL),
                 'pivot': [round(value * cell / CELL) for value in GROUND_PIVOT], 'pages': {}, 'frames': {}}
        for facing, library in libraries.items():
            atlas['frames'][facing], atlas['pages'][facing] = pack_page(library, directory / f'{profile}-{facing}.webp', cell, width, colors)
        path = directory / f'{profile}.json'
        write(path, atlas)
        manifest['profiles'][profile] = file_hash(path)
    write(directory / 'manifest.json', manifest)


def verify(character, directory, rules):
    manifest = read(directory / 'manifest.json')
    base = read(BASE / character / 'manifest.json')
    source = inventory(character)
    check(manifest['characterId'] == character and manifest['assetVersion'] == VERSION
          and manifest['standardVersion'] == STANDARD and manifest['reviewStatus'] == 'practice-candidate'
          and manifest['baseSourceHash'] == base['sourceHash'] and manifest['sources'] == source
          and manifest['sourceHash'] == hash_json(source) and manifest['tickRate'] == rules['tickRate']
          and set(manifest['profiles']) == set(PROFILES) and set(manifest['clips']) == set(FACINGS),
          character, 'jump manifest mismatch')
    for facing, clips in manifest['clips'].items():
        check(set(clips) == set(rules['variants']), character, facing, 'jump variants')
        for variant, clip in clips.items():
            check(clip['characterId'] == character and clip['variant'] == variant and clip['direction'] == facing
                  and clip['frameCount'] == len(rules['durations']) and clip['frameDurations'] == rules['durations']
                  and clip['phaseTicks'] == rules['phaseTicks'] and clip['rootMotion'] == {'owner': 'simulation'}
                  and clip['groundContact'] == [] and clip['authoredKeyCount'] == len(KEYS[variant])
                  and len(set(clip['poseHashes'])) == clip['frameCount']
                  and clip['contentHash'] == hash_json({'poses': clip['poseHashes'], 'ticks': rules['durations']}),
                  character, facing, variant, 'jump contract')
            other = 'left' if facing == 'right' else 'right'
            check(clip['contentHash'] != manifest['clips'][other][variant]['contentHash'],
                  character, facing, variant, 'directional identity')
        check(len(set(clip['contentHash'] for clip in clips.values())) == len(rules['variants']),
              character, facing, 'distinct jump variants')
    profiles = {}
    for profile, (cell, width, budget, _) in PROFILES.items():
        path = directory / f'{profile}.json'
        atlas = read(path)
        pivot = [round(value * cell / CELL) for value in GROUND_PIVOT]
        check(manifest['profiles'][profile] == file_hash(path) and atlas['sourceHash'] == manifest['sourceHash']
              and atlas['assetVersion'] == VERSION and atlas['characterId'] == character and atlas['profile'] == profile
              and atlas['pivot'] == pivot and atlas['canvas'] == [cell, cell]
              and atlas['bodyHeight'] == round(HEIGHT * cell / CELL)
              and set(atlas['pages']) == set(atlas['frames']) == set(FACINGS), character, profile, 'jump atlas')
        for facing, page in atlas['pages'].items():
            check(page['width'] <= width, profile, facing, 'texture width')
            verify_page(directory, f'{profile}-{facing}', page, atlas['frames'][facing],
                        manifest['clips'][facing], cell, pivot)
        decoded = sum(page['decodedBytes'] for page in atlas['pages'].values())
        check(decoded <= budget * 1024 * 1024, character, profile, 'jump memory budget')
        profiles[profile] = {'decodedBytes': decoded, 'encodedBytes': path.stat().st_size +
                             sum(page['bytes'] for page in atlas['pages'].values())}
    return {'profiles': profiles, 'manifestBytes': (directory / 'manifest.json').stat().st_size,
            'variantsPerDirection': len(rules['variants']), 'posesPerDirection': len(rules['variants']) * len(rules['durations'])}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--verify', action='store_true')
    parser.add_argument('--report', type=Path)
    args = parser.parse_args()
    rules = contract()
    if args.verify:
        result = {character: verify(character, OUTPUT / character, rules) for character in CHARACTERS}
    else:
        import shutil
        with TemporaryDirectory() as temp:
            stage = Path(temp)
            for character in CHARACTERS:
                build(character, stage / character, rules)
            result = {character: verify(character, stage / character, rules) for character in CHARACTERS}
            for character in CHARACTERS:
                shutil.copytree(stage / character, OUTPUT / character, dirs_exist_ok=True)
    offline = sum(item['manifestBytes'] + item['profiles']['lite']['encodedBytes'] for item in result.values())
    check(offline <= 256 * 1024, 'directional jump offline budget exceeded', offline)
    report = {'status': 'passed', 'assetVersion': VERSION, 'offlineBytes': offline, 'characters': result}
    if args.report:
        write(args.report, report)
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    main()
