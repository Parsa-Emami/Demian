"""Prepare and verify sheet-to-game evidence for a new character or redesign."""
import argparse
import base64
import hashlib
import json
import re
from pathlib import Path
from PIL import Image
from approved_helia import APPROVAL_SHA, HEADINGS, SPRITE_SHA, check_route, verify_approved
from audit_playable_human_animation import ROOT, atlas_path, digest, read_json
from classic_pair_standard import SEPARATE_DECISIONS, STANDARD_SHA, verify_pair

REVIEWS = Path('docs/character-standards/sheet-reviews')
HANNANEH_342_REVIEW = '22050557fe59bc09c573173db24f58306e0edbd933da016f854d9ca29f6a3cc3'
SHEET_OBSERVATIONS = ('faceAndProportions', 'profileStance', 'northArmsAndJoints', 'southArmsAndJoints',
                      'handScaleAndWrist', 'strideAndJointContinuity', 'asymmetry',
                      'turnsAndLandings', 'lightweightFallback', 'runner', 'portraitsAndGames')
OBSERVATIONS = (*SHEET_OBSERVATIONS, 'materialsAndLighting', 'combatTiming', 'textureAndFrameBudget')
SURFACES = ('characters', 'lobby', 'starlight', 'classic', 'combat/directional-jump-v1')
SLUG = re.compile(r'[a-z0-9]+(?:-[a-z0-9]+)*')


def sheet_targets(root, paths, installed):
    subjects = {p.parent.name for p in (root / REVIEWS).glob('*/review.json')}
    for path in paths:
        relative = path.removeprefix('demian/')
        for prefix, suffix in (('resources/game/', '-practice.json'),
                               ('docs/character-standards/acceptance/', '.json'),
                               (REVIEWS.as_posix() + '/', '/review.json')):
            if relative.startswith(prefix) and relative.endswith(suffix):
                slug = relative[len(prefix):-len(suffix)]
                if SLUG.fullmatch(slug) and (slug in installed or (root / relative).exists()):
                    subjects.add(slug)
        if relative.startswith('playable/assets/'):
            relative = 'public/' + relative.removeprefix('playable/')
            if not relative.endswith(('.png', '.webp', '.avif')):
                continue
        for surface in SURFACES:
            prefix = 'public/assets/' + surface + '/'
            if not relative.startswith(prefix):
                continue
            slug, _, asset = relative[len(prefix):].partition('/')
            if not SLUG.fullmatch(slug) or not asset or asset.startswith('source-'):
                continue
            if surface == 'characters' and Path(asset).suffix not in ('.png', '.webp', '.avif'):
                continue
            if surface == 'classic' and slug == 'helia' and asset in (
                    '17.0/portrait.webp', '17.0/nocturne.webp', '17.0/turnaround.webp'):
                continue
            if slug in installed or (root / relative).exists():
                subjects.add(slug)
    return subjects


def art_hash(root, slug, seal, sheet, views):
    data = {field: seal[field] for field in ('character', 'artRevision', 'identity', 'profiles')}
    data.update(sheet=sheet, views=views)
    for surface in SURFACES:
        directory = root / 'public/assets' / surface / slug
        for path in directory.rglob('*'):
            if path.is_file() and not path.relative_to(directory).parts[0].startswith('source-'):
                if surface != 'characters' or path.suffix in ('.png', '.webp', '.avif'):
                    data[path.relative_to(root).as_posix()] = digest(path)
    return hashlib.sha256(json.dumps(data, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def own_source(root, slug, relative, *, image=True):
    path = (root / relative).resolve()
    parts = path.relative_to(root.resolve()).parts
    if (len(parts) < 3 or parts[0] != 'sources' or not path.is_file()
            or not (parts[1] == slug or re.fullmatch(re.escape(slug) + r'-v[0-9][a-z0-9.-]*', parts[1]))
            or relative != path.relative_to(root.resolve()).as_posix()):
        raise ValueError(f'{slug}: use a source in sources/{slug}/ or sources/{slug}-v<revision>/')
    if image:
        with Image.open(path) as source:
            source.verify()
    return {'path': relative, 'sha256': digest(path)}


def donor_hashes(root, slug, policy, decision):
    files = decision['files']
    donors = {v['sha256'] for v in files.values()}
    index = read_json(root / files['presentationIndex']['path'])
    donors.update(base64.b64decode(v.removeprefix('sha256-')).hex() for v in index.values())
    profiles = read_json(root / files['motion']['path'])['profiles']
    donors.update(v['imageSha256'] for v in profiles.values())
    for path in (root / policy['acceptanceDirectory']).glob('*.json'):
        if path.stem != slug:
            other = read_json(path)
            donors.update(v['sha256'] for v in other['identity'].values())
            donors.update(v['imageSha256'] for v in other['profiles'].values())
    donors.update(digest(path) for path in (root / 'sources/original-sheets').glob('*') if path.is_file())
    for path in (root / 'public/assets/characters').glob('*/source-*/reference.*'):
        if path.parents[1].name != slug and path.is_file():
            donors.add(digest(path))
    for folder in (root / 'public/assets/classic').glob('*'):
        if folder.name != slug:
            donors.update(digest(p) for p in folder.rglob('*') if p.suffix.lower() in ('.png', '.webp', '.avif'))
    if slug != 'helia':
        donors.update(digest(p) for p in (root / 'sources/helia-v17').glob('*.webp'))
    for path in (root / REVIEWS).glob('*/review.json'):
        if path.parent.name != slug:
            donors.add(read_json(path)['sheet']['sha256'])
    return donors


def verify_sheet(root, slug, policy, decision, seal, pack):
    folder = root / REVIEWS / slug
    if not (folder / 'review.json').is_file():
        raise ValueError(f'{slug}: missing sheet review. See {policy["sheetWorkflow"]["guide"]}')
    review = read_json(folder / 'review.json')
    historical = slug == 'hannaneh' and digest(folder / 'review.json') == HANNANEH_342_REVIEW
    if not historical and (review.get('technicalReferenceSha256') != STANDARD_SHA or any(
            review.get(flag) is not False for flag in SEPARATE_DECISIONS)):
        raise ValueError(f'{slug}: sheet review does not match the paired technical standard')
    if (review.get('character') != slug or seal['character'] != slug
            or review.get('artRevision') != seal['artRevision'] or review.get('referenceSha256') != APPROVAL_SHA
            or review.get('spriteReferenceSha256') != SPRITE_SHA):
        raise ValueError(f'{slug}: sheet review does not match the character, revision, reference or art')
    views = review['views']
    if set(views) != set(HEADINGS):
        raise ValueError(f'{slug}: document the source of all eight views')
    sources = {'sheet': review['sheet'], **seal['identity']}
    sources.update({k: v for k, v in views.items() if v != 'sheet'})
    for key, pin in sources.items():
        if not isinstance(pin, dict) or pin != own_source(root, slug, pin['path'], image=key != 'poseProvenance'):
            raise ValueError(f'{slug}: {key} source or hash mismatch')
    hashes = {v['sha256'] for v in sources.values()}
    if len({sources[k]['sha256'] for k in ('sheet', 'masterFace', 'turnaround')}) != 3:
        raise ValueError(f'{slug}: the sheet, master face and turnaround must be distinct')
    hashes.update(v['imageSha256'] for v in seal['profiles'].values())
    if hashes & donor_hashes(root, slug, policy, decision):
        raise ValueError(f'{slug}: artwork belongs to Helia or another character')
    if review.get('artSha256') != art_hash(root, slug, seal, review['sheet'], views):
        raise ValueError(f'{slug}: displayed art does not match the reviewed sheet and views')
    for name in ('comparison.webp', 'normal.json', 'save-data.json'):
        file = folder / name
        if (file.resolve().parent != folder.resolve() or file.is_symlink()
                or review['evidence'].get(name) != digest(file)):
            raise ValueError(f'{slug}: {name} evidence mismatch')
        if name == 'comparison.webp':
            with Image.open(file) as comparison:
                comparison.verify()
            if digest(file) in hashes:
                raise ValueError(f'{slug}: capture a separate in-game comparison')
            continue
        route = read_json(file)
        if (route.get('mode') != file.stem or any(route.get(k) != review[k]
                for k in ('character', 'artRevision', 'artSha256'))):
            raise ValueError(f'{slug}: {name} captured from a different build or mode')
        profile = route.get('profile')
        if profile == 'runner' or profile not in seal['profiles']:
            raise ValueError(f'{slug}: {name} requires a world profile')
        if (route.get('saveData') is not (file.stem == 'save-data')
                or route.get('imageRevision') != seal['profiles'][profile]['imageSha256']):
            raise ValueError(f'{slug}: {name} mode or rendered texture mismatch')
        atlas = atlas_path(pack, slug, 16, profile)
        if digest(atlas) != seal['profiles'][profile]['atlasSha256']:
            raise ValueError(f'{slug}: {profile} atlas hash mismatch')
        check_route(route, read_json(atlas)['animations'])
    notes = review['observations']
    required = SHEET_OBSERVATIONS if historical else OBSERVATIONS
    for key in ('reviewer', *required):
        value = review.get(key) if key == 'reviewer' else notes.get(key)
        if not isinstance(value, str) or not value.strip() or value.strip().lower() in ('pass', 'pending', 'todo'):
            raise ValueError(f'{slug}: missing review detail for {key}')


def draft(root, slug, seal, sheet, drawings):
    folder = root / REVIEWS / slug
    views = dict.fromkeys(HEADINGS, 'sheet')
    for direction, path in drawings:
        if direction not in views:
            raise ValueError(f'unknown direction: {direction}')
        views[direction] = own_source(root, slug, path)
    source = own_source(root, slug, sheet)
    return dict(character=slug, artRevision=seal['artRevision'], referenceSha256=APPROVAL_SHA,
                technicalReferenceSha256=STANDARD_SHA, **dict.fromkeys(SEPARATE_DECISIONS, False),
                spriteReferenceSha256=SPRITE_SHA, artSha256=art_hash(root, slug, seal, source, views), sheet=source, views=views,
                evidence={f: digest(folder / f) if (folder / f).is_file() else None
                          for f in ('comparison.webp', 'normal.json', 'save-data.json')},
                reviewer='', observations=dict.fromkeys(OBSERVATIONS, ''))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('slug')
    parser.add_argument('--sheet', help='print an unsigned review draft for this sheet')
    parser.add_argument('--drawn', nargs=2, action='append', default=[], metavar=('DIRECTION', 'FILE'))
    args = parser.parse_args()
    if not SLUG.fullmatch(args.slug) or (args.drawn and not args.sheet):
        parser.error('use a character slug and supply --drawn only with --sheet')
    policy = read_json(ROOT / 'resources/game/character-generation-policy-v1.json')
    decision = verify_approved(ROOT, policy)
    verify_pair(ROOT)
    seal = read_json(ROOT / policy['acceptanceDirectory'] / f'{args.slug}.json')
    if args.sheet:
        print(json.dumps(draft(ROOT, args.slug, seal, args.sheet, args.drawn), indent=2))
    else:
        pack = ROOT / 'public/assets/characters' / args.slug
        if (pack / 'practice-v16').is_dir():
            pack = pack / 'practice-v16'
        verify_sheet(ROOT, args.slug, policy, decision, seal, pack)
        print(f'{args.slug}: sheet evidence matches the reviewed art')


if __name__ == '__main__':
    main()
