import argparse
import json
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image

from combat_portraits import ANCHOR, TILE, companion, portrait

from pack_reference_characters import ROOT, contract, check, file_hash, read, write, hash_json
from combat_reference_poses import poses_for, sample_keys
from pack_directional_jump import KEYS, contract as air_contract

SOURCE = ROOT / 'sources/combat/roster-v2/fighters.json'
OUTPUT = ROOT / 'public/assets/combat/roster-v2'
CHARACTERS = ROOT.parent / 'playable/assets/characters'
PROFILES = {'lite': 60, 'compact': 72, 'runtime': 88, 'mobile': 96, 'desktop': 104, 'detail': 120}


def encode(pose):
    return [round(n, 3) for n in (*pose.body, *pose.feet[0], *pose.feet[1], *pose.hands[0], *pose.hands[1])]


def bake(folder):
    rules, jumps = contract(), air_contract()
    tailoring = read(SOURCE)
    catalog = read(CHARACTERS / 'character-manifest-v4.json')['characters']
    roster = {row['slug']: row for row in catalog if row['slug'] not in ('darya', 'arsal', 'helia')}
    check(set(roster) == set(tailoring), 'Practice roster mismatch', set(roster) ^ set(tailoring))
    sheet = Image.new('RGBA', (8 * TILE[0], 24 * TILE[1]+40))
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
        provenance[slug]['designHash'] = hash_json(style)
        for side, facing in enumerate(('right', 'left')):
            sx = (index % 4 * 2 + side) * TILE[0]
            sy = index // 4 * TILE[1] * 4
            hashes = []
            for expression in range(4):
                sprite = portrait(slug, style, bool(side), expression)
                bounds = sprite.getbbox()
                if expression < 3 or style['trail']:
                    check(bounds and min(bounds[:2]) > 0 and bounds[2] < TILE[0] and bounds[3] < TILE[1],
                          slug, facing, 'clipped master', expression, bounds)
                if expression == 0:
                    top = bounds[1]
                hashes.append(sha256(sprite.tobytes()).hexdigest())
                sheet.paste(sprite, (sx, sy+expression*TILE[1]))
            check(len(set(hashes)) == 4, slug, 'repeated expression')
            anchor = TILE[0]-1-ANCHOR[0] if side else ANCHOR[0]
            style[facing] = [sx, sy, *TILE, anchor, ANCHOR[1], top]
            provenance[slug][facing] = {'rgba': hashes[0], 'layers': hashes}
            if slug == 'dandelox':
                x, y = 2+side*40, sheet.height-38
                sheet.paste(companion(bool(side)), (x, y))
                style.setdefault('pet', []).append([x,y,36,36])
        check(provenance[slug]['right']['rgba'] != provenance[slug]['left']['rgba'], slug, 'duplicate profile')
    sheet.save(folder / 'layers.webp', lossless=True, exact=True, method=6)
    manifest = {
        'version': 'roster-v2', 'standard': 'DCS-V16-C', 'status': 'practice-candidate',
        'tickRate': rules['tickRate'], 'profiles': PROFILES, 'actors': tailoring, 'poses': poses,
        'pageHash': file_hash(folder / 'layers.webp'), 'size': list(sheet.size),
        'artHash': file_hash(Path(__file__).with_name('combat_portraits.py')), 'sources': provenance,
        'timingHash': hash_json([rules, jumps]), 'tailoringHash': file_hash(SOURCE),
        'poseHash': hash_json(poses),
    }
    write(folder / 'rigs.json', manifest)
    for character in ('arsal', 'darya', 'helia'):
        original = read(ROOT / 'public/assets/combat/references/v16c-1' / character / 'manifest.json')
        runtime = {key: original[key] for key in ('assetVersion','characterId','profiles','rulesVersion',
                                                  'sourceHash','standardVersion','tickRate')}
        runtime['clips'] = {side: {
            key: {k: clip[k] for k in ('animationId','characterId','contentHash','direction','frameCount',
                                       'frameDurations','gameplay','loop','effectSocket','pivot')}
            for key, clip in clips.items()} for side, clips in original['clips'].items()}
        write(folder / (character+'.json'), runtime)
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
            for name in ('layers.webp', 'rigs.json', 'arsal.json', 'darya.json', 'helia.json'):
                check((stage / name).read_bytes() == (OUTPUT / name).read_bytes(), 'Stale roster file', name)
        else:
            OUTPUT.mkdir(parents=True, exist_ok=True)
            for name in ('layers.webp', 'rigs.json', 'arsal.json', 'darya.json', 'helia.json'):
                (OUTPUT / name).write_bytes((stage / name).read_bytes())
        print(json.dumps(report, indent=2))
