import argparse
import hashlib
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
CONTRACT = ROOT / 'resources/game/playable-human-animation-v1.json'


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def atlas_path(pack, character, major, profile):
    if profile == 'runner':
        return pack / f'dino-run-v{major}/atlas.json'
    return pack / f'{character}-atlas-v{major}-{profile}.json'


def logical_frame(sheet, frame, cell):
    size = (cell, cell)
    rect = tuple(frame[key] for key in ('x', 'y', 'w', 'h'))
    x, y, width, height = rect
    trim = frame.get('trim', {'x': 0, 'y': 0, 'w': cell, 'h': cell})
    left, top = (trim[key] for key in ('x', 'y'))
    if any(type(value) is not int for value in (*rect, left, top, trim['w'], trim['h'])):
        raise ValueError('non-integer frame geometry')
    if (width <= 0 or height <= 0 or min(x, y, left, top) < 0 or x + width > sheet.width or y + height > sheet.height
            or (trim['w'], trim['h']) != size or left + width > cell or top + height > cell):
        raise ValueError('frame or trim is outside its canvas')
    if 'trim' not in frame and (width, height) != size:
        raise ValueError('packed frame needs trim metadata')
    cropped = sheet.crop((x, y, x + width, y + height))
    if not cropped.getbbox():
        raise ValueError('empty visible frame')
    logical = Image.new('RGBA', size)
    logical.paste(cropped, (left, top))
    return logical


def frame_fingerprint(logical):
    visible = logical.getchannel('A').point(lambda alpha: 255 if alpha else 0)
    pixels = Image.composite(logical, Image.new('RGBA', logical.size), visible).tobytes()
    return hashlib.sha256(pixels).hexdigest()


def audit_atlas(path, contract, character, art_revision, profile, expected=None):
    atlas = read_json(path)
    meta = atlas['meta']
    geometry = contract['geometry']
    cell = geometry['profileCells'][profile]
    mode = contract['runner' if profile == 'runner' else 'world']
    issues = []
    sections = {key: geometry[key] for key in ('pivot', 'display', 'render', 'motion')}
    sections['motion'] = {**sections['motion'], **geometry.get('sharedLocomotion', {})}
    for key, fields in sections.items():
        for field, value in fields.items():
            actual = atlas.get(key, {}).get(field)
            if (type(value) is bool and type(actual) is not bool) or actual != value:
                issues.append({'criterion': f'{key}.{field}', 'expected': value, 'actual': actual})
    for field, value in {'slug': character, 'variant': profile, 'artRevision': art_revision,
                         'frameSize': {'w': cell, 'h': cell}}.items():
        if meta.get(field) != value:
            issues.append({'criterion': f'meta.{field}', 'expected': value, 'actual': meta.get(field)})
    if expected is not None and meta.get('animationContract') != contract['id']:
        issues.append({'criterion': 'declared animation contract', 'expected': contract['id'],
                       'actual': meta.get('animationContract')})
    actual_size = meta.get('frameSize', {})
    actual_cell = actual_size.get('w')
    if type(actual_cell) is not int or actual_cell <= 0 or actual_cell != actual_size.get('h'):
        raise ValueError('atlas does not have a square logical canvas')
    image_name = meta['image']
    if image_name != Path(image_name).name or any(char in image_name for char in '\\?#'):
        raise ValueError('invalid atlas image path')
    image_path = path.with_name(image_name)
    image_hash = digest(image_path)
    atlas_hash = digest(path)
    if image_hash != meta.get('imageRevision'):
        issues.append({'criterion': 'image sha256', 'expected': meta.get('imageRevision'), 'actual': image_hash})
    if expected is not None:
        for field, value in {'atlasSha256': atlas_hash, 'imageSha256': image_hash}.items():
            if value != expected[field]:
                issues.append({'criterion': f'sealed {field}', 'expected': expected[field], 'actual': value})
    with Image.open(image_path) as source:
        sheet = source.convert('RGBA')
    if meta.get('size') != {'w': sheet.width, 'h': sheet.height} or meta.get('decodedBytes') != sheet.width * sheet.height * 4:
        issues.append({'criterion': 'decoded atlas dimensions or byte count'})
    if sheet.getchannel('A').getextrema()[0] != 0:
        issues.append({'criterion': 'atlas missing transparent pixels'})

    phases = atlas['animations']
    counted = {}
    fingerprints = {}
    bounds = {}
    for frame_id, frame in atlas['frames'].items():
        try:
            logical = logical_frame(sheet, frame, actual_cell)
        except (TypeError, ValueError, KeyError, OverflowError) as error:
            issues.append({'criterion': 'logical frame', 'frame': frame_id, 'actual': str(error)})
            continue
        fingerprints[frame_id] = frame_fingerprint(logical)
        bounds[frame_id] = logical.getbbox()
    for clip, minimum in mode['minimumDistinctFrames'].items():
        animation = phases.get(clip, {})
        directions = animation.get('framesByDirection', {})
        counted[clip] = {}
        for direction in mode['directions']:
            frames = directions.get(direction, [])
            distinct = len({fingerprints[name] for name in frames if name in fingerprints})
            counted[clip][direction] = {'exposures': len(frames), 'distinct': distinct}
            if distinct < minimum:
                issues.append({'criterion': 'distinct frames', 'clip': clip, 'direction': direction,
                               'expected': minimum, 'actual': distinct})
            if clip in mode['phaseMappedGaits'] and (len(frames) % 2 or animation.get('contactFrames') != [0, len(frames) // 2]):
                issues.append({'criterion': 'support-foot phase map', 'clip': clip, 'direction': direction,
                               'actual': animation.get('contactFrames')})
    for group in ('animations', 'sideViewAnimations'):
        for clip, animation in atlas.get(group, {}).items():
            for direction, frames in animation.get('framesByDirection', {}).items():
                for name in frames:
                    if name not in fingerprints:
                        issues.append({'criterion': 'unresolved frame', 'group': group, 'clip': clip,
                                       'direction': direction, 'frame': name})
            if any(name not in fingerprints for name in animation.get('frames', [])):
                issues.append({'criterion': 'unresolved default frame', 'group': group, 'clip': clip})
    if profile == 'runner':
        routes = atlas.get('motion', {}).get('slideExitClips', [])
        expected_routes = [f'slide-exit-{phase}' for phase in range(7)] + ['slide-exit']
        if routes != expected_routes:
            issues.append({'criterion': 'slide exit phase map', 'expected': expected_routes, 'actual': routes})
    neutral = {}
    for direction, frames in phases.get('idle', {}).get('framesByDirection', {}).items():
        if frames and frames[0] in bounds:
            x1, y1, x2, y2 = bounds[frames[0]]
            neutral[direction] = {'frame': frames[0], 'silhouetteBoundsPx': [x1, y1, x2, y2],
                                  'groundDeltaPx': y2 - round(actual_cell * geometry['pivot']['y'])}
    if expected is not None:
        for direction in mode['directions']:
            if direction not in neutral or neutral[direction]['groundDeltaPx'] != 0:
                issues.append({'criterion': 'sealed neutral ground contact', 'direction': direction,
                               'actual': neutral.get(direction)})
    return {'status': 'FAIL' if issues else 'PASS', 'cellPx': actual_cell, 'atlasSha256': atlas_hash,
            'imageSha256': image_hash, 'decodedBytes': sheet.width * sheet.height * 4,
            'neutralSilhouettes': neutral, 'frames': counted, 'issues': issues}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('pack', type=Path)
    parser.add_argument('--character', required=True)
    parser.add_argument('--major', required=True, type=int)
    parser.add_argument('--revision', required=True)
    parser.add_argument('--seal', type=Path)
    parser.add_argument('--report-only', action='store_true')
    args = parser.parse_args()
    if not args.report_only and args.seal is None:
        parser.error('strict validation requires --seal from the reviewed build')
    contract = read_json(CONTRACT)
    seal = read_json(args.seal) if args.seal else None
    if seal and any(seal.get(key) != value for key, value in
                    {'character': args.character, 'artRevision': args.revision, 'contract': contract['id']}.items()):
        parser.error('seal does not match the pack and contract')
    profiles = {}
    for profile in contract['geometry']['profileCells']:
        try:
            path = atlas_path(args.pack, args.character, args.major, profile)
            profiles[profile] = audit_atlas(path, contract, args.character, args.revision, profile,
                                           seal['profiles'][profile] if seal is not None else None)
        except (OSError, ValueError, TypeError, KeyError) as error:
            profiles[profile] = {'status': 'FAIL', 'issues': [{'criterion': 'read profile', 'actual': str(error)}]}
    passed = all(result['status'] == 'PASS' for result in profiles.values())
    report = {'contract': contract['id'], 'character': args.character, 'artRevision': args.revision,
              'status': 'PASS' if passed else 'FAIL', 'profiles': profiles}
    print(json.dumps(report, indent=2))
    return 0 if passed or args.report_only else 1


if __name__ == '__main__':
    raise SystemExit(main())
