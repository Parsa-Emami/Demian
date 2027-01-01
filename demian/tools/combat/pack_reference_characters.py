import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from hashlib import sha256
from pathlib import Path

from PIL import Image, ImageChops

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from combat_reference_poses import ATTACK_KEYS, ACTION_KEYS, poses_for, travel_keys
from combat_reference_rig import CombatRig, GROUND_PIVOT, file_hash, sources, turnaround_poses
from helia_pose import CELL, HEIGHT

ROOT = Path(__file__).resolve().parents[2]
VERSION = 'v16c-1'
STANDARD = 'DCS-V16-C'
RELATIVE = 'assets/combat/references/' + VERSION
OUTPUT = ROOT / 'public' / RELATIVE
BORDER = 3
PROFILES = {
    'lite': (80, 768, 10, 160), 'compact': (96, 1024, 14, 192),
    'runtime': (112, 1024, 19, 208), 'mobile': (128, 1280, 24, 224),
    'desktop': (148, 1536, 30, 240), 'detail': (168, 1792, 36, 256),
}
FACINGS = {'right': 'e', 'left': 'w'}
CHARACTERS = ('helia',)
SELECTION_FILES = ('combat_reference_rig.py', 'combat_reference_poses.py')


def check(ok, *message):
    if not ok:
        raise ValueError(' '.join(map(str, message)))


def json_bytes(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), sort_keys=True).encode()


def hash_json(value):
    return sha256(json_bytes(value)).hexdigest()


def write(path, value):
    path.write_bytes(json_bytes(value) + b'\n')


def read(path):
    return json.loads(path.read_text())


def contract():
    code = '''
        import { REFERENCE_CLIPS, REFERENCE_TRANSITIONS, REFERENCE_HURTBOX, frameDurations }
            from './resources/js/game/combat/CombatReferenceContract.js';
        import { LEGACY_COMBAT_RULES_VERSION, COMBAT_TICK_RATE } from './resources/js/game/combat/CombatRules.js';
        const clips = Object.fromEntries(Object.entries(REFERENCE_CLIPS).map(([id, clip]) => [
            id, { ...clip, frameDurations: frameDurations(clip) },
        ]));
        console.log(JSON.stringify({ clips, transitions: REFERENCE_TRANSITIONS,
            hurtbox: REFERENCE_HURTBOX, rules: LEGACY_COMBAT_RULES_VERSION, tickRate: COMBAT_TICK_RATE }));
    '''
    return json.loads(subprocess.check_output(['node', '--input-type=module', '-e', code], cwd=ROOT, text=True))


def source_inventory(character):
    project_files = {
        file: Path(__file__).with_name(file) for file in SELECTION_FILES
    }
    project_files['sharedRig'] = ROOT / 'tools/helia_pose.py'
    return {name: {'path': path.relative_to(ROOT).as_posix(), 'sha256': file_hash(path)}
            for name, path in {**sources(ROOT, character), **project_files}.items()}


def verify_sources(directory, library, manifest, current):
    recorded = manifest['sources']
    check(hash_json(recorded) == manifest['sourceHash'], 'reference source hash mismatch')
    if current == recorded:
        return
    from check_helia_reference import GOLDEN, check_files

    seal = GOLDEN.with_name('helia-v167.json')
    check(file_hash(seal) == '787895a45e0548f66a54c6766cc045ba059bc5b3ab7c656b6f9ecde1a235c2dd',
          'Helia 16.7 combat seal changed')
    check_files(directory, read(seal)['combat'][library])
    changed = {key for key in current.keys() | recorded.keys() if current.get(key) != recorded.get(key)}
    generators = {*SELECTION_FILES, 'sharedRig', 'directionalJumpAuthoring', 'referencePacker'}
    check(changed <= generators, 'Helia 16.7 source artwork or timing changed')


def clean(image):
    transparent = Image.new('RGBA', image.size)
    alpha = image.getchannel('A').point([0] * 128 + [255] * 128)
    image.putalpha(alpha)
    return Image.composite(image, transparent, alpha)


def authored_keys(clip):
    if clip in ATTACK_KEYS:
        return sum(len(phase) for phase in ATTACK_KEYS[clip])
    if clip in ACTION_KEYS:
        return len(ACTION_KEYS[clip])
    if clip in ('combat-idle', 'guard-idle', 'combat-walk', 'combat-run'):
        return 0
    return len(travel_keys(clip))


def build_native(character, definitions):
    inputs = sources(ROOT, character)
    crops = turnaround_poses(character, inputs)
    study = Image.open(inputs['poseStudies']).convert('RGBA')
    native, clips = {}, {}
    root_path = f'{RELATIVE}/{character}'
    for facing, direction in FACINGS.items():
        native[facing], clips[facing] = {}, {}
        rig = CombatRig(crops[direction], direction, character, study)
        for id, data in definitions['clips'].items():
            frames, contacts, sockets, hashes = [], [], [], []
            for pose in poses_for(id, data['phaseFrames']):
                pixels, landmarks, support = rig.render(rig.facing_pose(pose))
                image = clean(pixels)
                bounds = image.getbbox()
                check(bounds and min(bounds[:2]) > 0 and max(bounds[2:]) < CELL, character, facing, id, 'clipped native frame', bounds)
                frames.append(image)
                sockets.append(landmarks)
                contacts.append(support if id not in ('jump', 'jump-attack', 'air-dash', 'downward-attack') else [])
                hashes.append(sha256(image.tobytes()).hexdigest())
            check(len(set(hashes)) == len(data['frameDurations']), character, facing, id, 'repeated native poses')
            check(all(ticks > 0 for ticks in data['frameDurations']), id, 'multiple frames in one simulation tick')
            timings = data['frameDurations']
            total = sum(timings)
            native[facing][id] = frames
            clips[facing][id] = {
                'animationId': id, 'characterId': character, 'standardVersion': STANDARD,
                'direction': facing, 'frameCount': len(frames), 'frameDurations': timings,
                'loop': data['loop'], 'gameplay': data['gameplay'], 'phaseTicks': data['phaseTicks'],
                'pivot': GROUND_PIVOT, 'anchor': GROUND_PIVOT, 'rootMotion': {'owner': 'simulation'},
                'groundContact': contacts, 'weaponSocket': {'equipment': None, 'points': sockets},
                'effectSocket': {'points': [frame['nearHand'] for frame in sockets]},
                'hitboxTimeline': data.get('hitboxTimeline', []),
                'hurtboxTimeline': [{'from': 0, 'until': total, **definitions['hurtbox']}]
                    if data['gameplay'] == 'enabled' else [],
                'eventTimeline': data['eventTimeline'], 'cancelWindows': data.get('cancelWindows', []),
                'invulnerabilityWindows': data.get('invulnerabilityWindows', []),
                'transitionRules': [rule for rule in definitions['transitions'] if id == rule['from']],
                'atlasPath': root_path + '/{profile}.json', 'assetVersion': VERSION, 'poseHashes': hashes,
                'contentHash': hash_json({'poses': hashes, 'ticks': timings}),
                'authoredKeyCount': authored_keys(id),
                'poseMethod': 'phase-curve' if authored_keys(id) == 0 else 'keyed-rig',
            }
    return native, clips


def paste_with_extrusion(canvas, image, x, y):
    w, h = image.size
    canvas.paste(image, (x, y))
    for src, dest in (
        ((0, 0, w, 1), (x, y - 1)), ((0, h - 1, w, h), (x, y + h)),
        ((0, 0, 1, h), (x - 1, y)), ((w - 1, 0, w, h), (x + w, y)),
    ):
        canvas.paste(image.crop(src), dest)
    for sx, sy, dx, dy in ((0, 0, -1, -1), (w - 1, 0, w, -1),
                           (0, h - 1, -1, h), (w - 1, h - 1, w, h)):
        canvas.putpixel((x + dx, y + dy), image.getpixel((sx, sy)))


def pack_page(library, target, cell, width, colors):
    frames = {id: [None] * len(images) for id, images in sorted(library.items())}
    pending = []
    for id, images in sorted(library.items()):
        for index, image in enumerate(images):
            scaled = image.resize((cell, cell), Image.Resampling.NEAREST)
            box = scaled.getbbox()
            pending.append((id, index, box, scaled.crop(box)))
    queued = []
    x, y, row_height, right_edge = BORDER, BORDER, 0, 0
    for id, index, (left, top, _, _), sprite in sorted(pending, key=lambda pose: -pose[3].height):
        w, h = sprite.size
        if x + w + BORDER > width:
            x, y, row_height = BORDER, y + row_height + BORDER * 2, 0
        frames[id][index] = [x, y, w, h, left, top]
        queued.append((sprite, x, y))
        row_height = max(row_height, h)
        right_edge = max(right_edge, x + w + BORDER)
        x += w + BORDER * 2
    height = y + row_height + BORDER
    check(max(right_edge, height) <= 2048, target.name, 'exceeds the texture limit', right_edge, height)
    image = Image.new('RGBA', (right_edge, height))
    for sprite, x, y in queued:
        paste_with_extrusion(image, sprite, x, y)
    alpha = image.getchannel('A')
    palette = image.quantize(colors=colors, method=Image.Quantize.FASTOCTREE).convert('RGBA')
    palette.putalpha(alpha)
    palette.save(target, lossless=True, method=4)
    return frames, {'file': target.name, 'sha256': file_hash(target), 'width': image.width, 'height': image.height,
                    'bytes': target.stat().st_size, 'decodedBytes': image.width * image.height * 4}


def build(character, directory, definitions):
    inventory = source_inventory(character)
    native, clips = build_native(character, definitions)
    directory.mkdir()
    manifest = {
        'characterId': character, 'standardVersion': STANDARD, 'assetVersion': VERSION,
        'reviewStatus': 'practice-candidate', 'rulesVersion': definitions['rules'], 'tickRate': definitions['tickRate'],
        'canvas': [CELL, CELL], 'bodyHeight': HEIGHT, 'pivot': GROUND_PIVOT, 'sources': inventory,
        'sourceHash': hash_json(inventory), 'profiles': {}, 'clips': clips,
        'directionPolicy': 'independent-left-and-right', 'transitionRules': definitions['transitions'],
    }
    for profile, (cell, width, _, colors) in PROFILES.items():
        atlas = {'characterId': character, 'assetVersion': VERSION, 'profile': profile,
                 'sourceHash': manifest['sourceHash'], 'canvas': [cell, cell], 'bodyHeight': round(HEIGHT * cell / CELL),
                 'pivot': [round(component * cell / CELL) for component in GROUND_PIVOT], 'pages': {}, 'frames': {}}
        for facing, library in native.items():
            atlas['frames'][facing], atlas['pages'][facing] = pack_page(
                library, directory / f'{profile}-{facing}.webp', cell, width, colors)
        atlas_path = directory / f'{profile}.json'
        write(atlas_path, atlas)
        manifest['profiles'][profile] = file_hash(atlas_path)
    write(directory / 'manifest.json', manifest)


def verify_clip(character, facing, clip_id, entry, rules, definitions):
    count = len(rules['frameDurations'])
    prefix = f'{character}/{facing}/{clip_id}'
    check(entry['characterId'] == character and entry['animationId'] == clip_id and entry['direction'] == facing
          and entry['assetVersion'] == VERSION and entry['standardVersion'] == STANDARD, prefix, 'clip identity')
    check(entry['atlasPath'] == f'{RELATIVE}/{character}/{{profile}}.json', prefix, 'wrong atlas path')
    check(entry['frameCount'] == count and entry['frameDurations'] == rules['frameDurations']
          and entry['phaseTicks'] == rules['phaseTicks'] and entry['loop'] == rules['loop']
          and entry['gameplay'] == rules['gameplay'], prefix, 'clip timing')
    check(tuple(entry['pivot']) == tuple(entry['anchor']) == GROUND_PIVOT
          and entry['rootMotion']['owner'] == 'simulation', prefix, 'anchor or simulation authority')
    for key in ('hitboxTimeline', 'eventTimeline', 'cancelWindows', 'invulnerabilityWindows'):
        check(entry[key] == rules.get(key, []), prefix, key)
    expected_hurtbox = [{'from': 0, 'until': sum(rules['frameDurations']), **definitions['hurtbox']}]
    check(entry['hurtboxTimeline'] == (expected_hurtbox if rules['gameplay'] == 'enabled' else []), prefix, 'hurtbox')
    check(entry['transitionRules'] == [rule for rule in definitions['transitions'] if clip_id == rule['from']],
          prefix, 'transition contract')
    check(len(set(entry['poseHashes'])) == count and
          entry['contentHash'] == hash_json({'poses': entry['poseHashes'], 'ticks': entry['frameDurations']}),
          prefix, 'native frame inventory')
    contacts = entry['groundContact']
    hands = entry['weaponSocket']['points']
    effects = entry['effectSocket']['points']
    check(len(contacts) == len(hands) == len(effects) == count and entry['weaponSocket']['equipment'] is None,
          prefix, 'clip landmarks')
    check(effects == [hands_['nearHand'] for hands_ in hands] and
          all(set(hands_) == {'nearHand', 'farHand'} and
              all(0 <= coord < CELL for point in hands_.values() for coord in point) for hands_ in hands),
          prefix, 'invalid hand/effect socket')
    check(all(0 <= x < CELL and GROUND_PIVOT[1] - 2 <= y <= GROUND_PIVOT[1]
              for frame in contacts for x, y in frame), prefix, 'invalid contact coordinate')


def verify_page(directory, name, page, library, clips, cell, pivot):
    target = directory / (name + '.webp')
    image = Image.open(target).convert('RGBA')
    check(page['file'] == target.name and page['sha256'] == file_hash(target) and page['bytes'] == target.stat().st_size,
          target, 'page hash or size')
    w, h = image.size
    check((w, h) == (page['width'], page['height']) and max(w, h) <= 2048 and page['decodedBytes'] == w * h * 4,
          target, 'page dimensions')
    occupancy = Image.new('1', (w, h))
    alpha = image.getchannel('A')
    check(set(library) == set(clips), target, 'clip list')
    for id, rects in library.items():
        hashes = set()
        check(len(rects) == clips[id]['frameCount'], target, id, 'frame count')
        for x, y, width, height, dx, dy in rects:
            check(min(x, y) >= BORDER and x + width + BORDER <= w and y + height + BORDER <= h
                  and min(width, height) > 0 and min(dx, dy) >= 0 and max(dx + width, dy + height) <= cell,
                  target, id, 'invalid page or trim bounds')
            reserved = x - BORDER, y - BORDER, x + width + BORDER, y + height + BORDER
            check(occupancy.crop(reserved).getbbox() is None, target, id, 'atlas overlap')
            occupancy.paste(1, reserved)
            for margin in ((reserved[0], reserved[1], reserved[2], y - 1),
                           (reserved[0], y + height + 1, reserved[2], reserved[3]),
                           (reserved[0], y - 1, x - 1, y + height + 1),
                           (x + width + 1, y - 1, reserved[2], y + height + 1)):
                check(alpha.crop(margin).getbbox() is None, target, id, 'missing transparent gutters')
            sprite = image.crop((x, y, x + width, y + height))
            for inside, outside in (
                ((x, y, x + width, y + 1), (x, y - 1, x + width, y)),
                ((x, y + height - 1, x + width, y + height), (x, y + height, x + width, y + height + 1)),
                ((x, y, x + 1, y + height), (x - 1, y, x, y + height)),
                ((x + width - 1, y, x + width, y + height), (x + width, y, x + width + 1, y + height)),
            ):
                check(not ImageChops.difference(image.crop(inside), image.crop(outside)).getbbox(alpha_only=False),
                      target, id, 'edge extrusion')
            box = sprite.getbbox()
            check(box == (0, 0, width, height) and dy + box[3] <= pivot[1] + 1, target, id, 'empty frame or anchor drift')
            hashes.add(sha256(bytes((dx, dy, width, height)) + sprite.tobytes()).hexdigest())
        check(len(hashes) == len(rects), target, id, 'duplicate decoded poses')


def verify(character, directory, definitions):
    manifest = read(directory / 'manifest.json')
    verify_sources(directory, 'references/' + VERSION, manifest, source_inventory(character))
    check(manifest['assetVersion'] == VERSION and manifest['characterId'] == character
          and manifest['reviewStatus'] == 'practice-candidate' and manifest['transitionRules'] == definitions['transitions']
          and manifest['rulesVersion'] == definitions['rules'] and manifest['tickRate'] == definitions['tickRate']
          and manifest['standardVersion'] == STANDARD, character, 'manifest version or rules')
    check(set(manifest['profiles']) == set(PROFILES) and set(manifest['clips']) == set(FACINGS), character, 'profile or direction coverage')
    for facing, library in manifest['clips'].items():
        check(set(library) == set(definitions['clips']), character, facing, 'clip coverage')
        for id, clip in library.items():
            verify_clip(character, facing, id, clip, definitions['clips'][id], definitions)
            other = 'left' if facing == 'right' else 'right'
            check(clip['contentHash'] != manifest['clips'][other][id]['contentHash'], character, id, 'directional identity')
    result = {}
    files = {'manifest.json'}
    for profile, (cell, width, memory_budget, _) in PROFILES.items():
        atlas_path = directory / (profile + '.json')
        atlas = read(atlas_path)
        check(manifest['profiles'][profile] == file_hash(atlas_path), character, profile, 'atlas hash')
        pivot = tuple(round(component * cell / CELL) for component in GROUND_PIVOT)
        check(atlas['assetVersion'] == VERSION and atlas['characterId'] == character and atlas['profile'] == profile
              and atlas['sourceHash'] == manifest['sourceHash'] and tuple(atlas['pivot']) == pivot
              and atlas['bodyHeight'] == round(HEIGHT * cell / CELL) and atlas['canvas'] == [cell, cell]
              and set(atlas['pages']) == set(atlas['frames']) == set(FACINGS), character, profile, 'atlas metadata')
        decoded = sum(page['decodedBytes'] for page in atlas['pages'].values())
        check(decoded <= memory_budget * 1024 * 1024, character, profile, 'decoded memory budget', decoded)
        files.add(atlas_path.name)
        for facing, page in atlas['pages'].items():
            check(page['width'] <= width, character, profile, facing, 'page width exceeds profile budget')
            verify_page(directory, f'{profile}-{facing}', page, atlas['frames'][facing], manifest['clips'][facing], cell, pivot)
            files.add(page['file'])
        result[profile] = {'decodedBytes': decoded, 'encodedBytes': atlas_path.stat().st_size
                           + sum(page['bytes'] for page in atlas['pages'].values())}
    check({file.name for file in directory.iterdir()} == files, character, 'unexpected asset files')
    return {'clipsPerDirection': len(manifest['clips']['right']),
            'posesPerDirection': sum(clip['frameCount'] for clip in manifest['clips']['right'].values()),
            'manifestBytes': (directory / 'manifest.json').stat().st_size, 'profiles': result}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--verify', action='store_true')
    parser.add_argument('--report', type=Path)
    options = parser.parse_args()
    definitions = contract()
    if options.verify:
        result = {character: verify(character, OUTPUT / character, definitions) for character in CHARACTERS}
        subprocess.run([sys.executable, str(Path(__file__).with_name('pack_directional_jump.py')), '--verify'],
                       check=True, stdout=sys.stderr)
    else:
        with tempfile.TemporaryDirectory() as temporary:
            stage = Path(temporary)
            result = {}
            for character in CHARACTERS:
                build(character, stage / character, definitions)
                result[character] = verify(character, stage / character, definitions)
            for character in CHARACTERS:
                shutil.copytree(stage / character, OUTPUT / character, dirs_exist_ok=True)
    total_lite = sum(pack['manifestBytes'] + pack['profiles']['lite']['encodedBytes'] for pack in result.values())
    check(total_lite <= 1536 * 1024, 'offline reference assets exceed 1.5 MiB', total_lite)
    data = {'status': 'passed', 'standard': STANDARD, 'assetVersion': VERSION, 'offlineReferenceBytes': total_lite,
            'characters': result}
    if options.report:
        write(options.report, data)
    print(json.dumps(data, indent=2))


if __name__ == '__main__':
    main()
