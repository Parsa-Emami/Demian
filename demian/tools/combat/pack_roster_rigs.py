import argparse
import json
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image

from pack_reference_characters import ROOT, contract, check, file_hash, read, write, hash_json
from combat_reference_poses import poses_for, sample_keys
from pack_directional_jump import KEYS, contract as air_contract

SOURCE = ROOT / 'sources/combat/roster-v1/tailoring.json'
OUTPUT = ROOT / 'public/assets/combat/roster-v1'
CHARACTERS = ROOT.parent / 'playable/assets/characters'
PROFILES = {'lite': 60, 'compact': 72, 'runtime': 88, 'mobile': 96, 'desktop': 104, 'detail': 120}


def encode(pose):
    return [round(n, 3) for n in (*pose.body, *pose.feet[0], *pose.feet[1], *pose.hands[0], *pose.hands[1])]


def bake(folder):
    rules, jumps = contract(), air_contract()
    tailoring = read(SOURCE)
    catalog = read(CHARACTERS / 'character-manifest-v4.json')['characters']
    roster = {row['slug']: row for row in catalog if row['slug'] not in ('darya', 'arsal')}
    check(set(roster) == set(tailoring), 'Practice roster mismatch', set(roster) ^ set(tailoring))
    sheet = Image.new('RGBA', (8 * 96, 6 * 112))
    poses = {key: [encode(pose) for pose in poses_for(key, value['phaseFrames'])]
             for key, value in rules['clips'].items()}
    for key, keys in KEYS.items():
        poses[key] = [encode(pose) for pose in sample_keys(keys, len(jumps['durations']))]
    provenance = {}
    for index, (slug, style) in enumerate(tailoring.items()):
        data = roster[slug]
        path = CHARACTERS / slug / f"{slug}-atlas-v{data['pack_version']}-detail.json"
        atlas = read(path)
        page = path.parent / atlas['meta']['image']
        check(page.parent == path.parent and page.is_file(), slug, 'missing art source')
        provenance[slug] = {'source': path.name, 'atlasHash': file_hash(path), 'pageHash': file_hash(page)}
        check(bool(style.get('wings')) == (data['locomotion_style'] == 'wing-assisted'), slug, 'wing contract')
        with Image.open(page) as source:
            for side, (facing, direction) in enumerate([('right', 'e'), ('left', 'w')]):
                bearing = style.get('bearings', {}).get(facing, direction)
                check(bearing in (direction, 's'+direction), slug, 'incorrect bearing', facing)
                name = atlas['animations']['idle']['framesByDirection'][bearing][0]
                rect = atlas['frames'][name]
                x, y, w, h = (rect[key] for key in ('x', 'y', 'w', 'h'))
                sprite = source.crop((x, y, x+w, y+h)).convert('RGBA')
                bounds = sprite.getchannel('A').point([0]*96+[255]*160).getbbox()
                master = sprite.crop(bounds)
                neck_x, neck_y, ends = style[facing]
                check(0 < neck_x < master.width <= 90 and 0 < neck_y <= ends < master.height <= 106,
                      slug, 'invalid layer anchors', facing)
                sx = (index % 4 * 2 + side) * 96 + 3
                sy = (index // 4) * 112 + 3
                sheet.paste(master, (sx, sy))
                style[facing] = [sx, sy, master.width, master.height, neck_x, neck_y, ends]
                provenance[slug][facing] = {'key': name, 'rgba': sha256(master.tobytes()).hexdigest()}
        check(provenance[slug]['right']['rgba'] != provenance[slug]['left']['rgba'], slug, 'duplicate profile')
    sheet.save(folder / 'layers.webp', lossless=True, exact=True, method=6)
    manifest = {
        'version': 'roster-v1', 'standard': 'DCS-V16-C', 'status': 'practice-candidate',
        'tickRate': rules['tickRate'], 'profiles': PROFILES, 'actors': tailoring, 'poses': poses,
        'pageHash': file_hash(folder / 'layers.webp'), 'size': list(sheet.size), 'sources': provenance,
        'timingHash': hash_json([rules, jumps]), 'tailoringHash': file_hash(SOURCE),
        'poseHash': hash_json(poses),
    }
    write(folder / 'rigs.json', manifest)
    total = sum((folder / f).stat().st_size for f in ('layers.webp', 'rigs.json'))
    check(total <= 448 * 1024, 'roster art exceeds 448 KiB', total)
    return {'actors': len(roster), 'actions': len(poses), 'posesPerSide': sum(map(len, poses.values())),
            'bytes': total, 'pageHash': manifest['pageHash'], 'poseHash': manifest['poseHash']}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--verify', action='store_true')
    args = parser.parse_args()
    with TemporaryDirectory() as temp:
        stage = Path(temp)
        report = bake(stage)
        if args.verify:
            for name in ('layers.webp', 'rigs.json'):
                check((stage / name).read_bytes() == (OUTPUT / name).read_bytes(), 'Stale roster file', name)
        else:
            OUTPUT.mkdir(parents=True, exist_ok=True)
            for name in ('layers.webp', 'rigs.json'):
                (OUTPUT / name).write_bytes((stage / name).read_bytes())
        print(json.dumps(report, indent=2))
