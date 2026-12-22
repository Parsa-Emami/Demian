"""Verify the exact owner decision independently of pack and production acceptance."""
import base64
from itertools import product
from audit_playable_human_animation import atlas_path, digest, read_json

APPROVAL = 'docs/character-standards/cqa-01/helia-3.18.1.json'
APPROVAL_SHA = 'db9479ccc6da56e4893dbde7caa33ee87444dfc8e951f27e6a16caa4f149d7e1'
ANATOMY = 'docs/character-standards/cqa-01/helia-world-anatomy.json'
ANATOMY_SHA = '78022dad4d3d87689bbbd1e876fd7f5360add4145210dd0e21067711e463cab3'
REVISED = {'Contours', 'Nocturne', 'Turnaround', 'WorldPose'}
HEADINGS = ('s', 'sw', 'w', 'nw', 'n', 'ne', 'e', 'se')
GAITS = ('walk', 'run', 'sprint')


def check_route(report, animations):
    log = report.get('log', [])
    required = set(product(HEADINGS, GAITS))
    if report.get('errors') != [] or len(log) != 2 * len(required):
        raise ValueError('expected 24 error-free movement/stop pairs')
    for move, stop in zip(log[::2], log[1::2]):
        if (len(move) != 7 or len(stop) != 7 or move[2] != 'playing' or stop[2] != 'playing'
                or (move[3], move[4]) not in required or stop[3] != move[3]
                or stop[4] not in ('idle', 'blink', 'ready') or not move[5] or not stop[5]
                or not 0 < move[6] == stop[6]):
            raise ValueError('missing or inconsistent heading, gait, stop, pose or displayed scale')
        required.remove((move[3], move[4]))
        for sample in (move, stop):
            direction, action, pose = sample[3:6]
            if pose not in animations[action]['framesByDirection'][direction]:
                raise ValueError(f'{direction}/{action}: pose missing from the target atlas')


def verify_rendering(root, files):
    if digest(root / ANATOMY) != ANATOMY_SHA:
        raise ValueError('Helia rendering record changed')
    record = read_json(root / ANATOMY)
    if (record['baseDecisionSha256'] != APPROVAL_SHA or record['sourceSheetSha256'] != files['sheet']['sha256']
            or record['runnerSealSha256'] != files['runner']['sha256'] or set(record['runtime']) != REVISED
            or record['ownerApprovalTransferred'] is not False or record['status'] != 'technical-revision'
            or record.get('ownerReview') != 'pending'):
        raise ValueError('invalid Helia rendering revision')
    for name, item in files.items():
        path = root / item['path']
        if name in REVISED:
            if digest(path) != record['runtime'][name]:
                raise ValueError(f'live Helia renderer changed: {name}')
            path = root / 'sources/helia-v3181' / path.name
        if digest(path) != item['sha256']:
            raise ValueError(f'approved Helia file changed: {name}')


def verify_approved(root, policy):
    ref = policy.get('approvedCharacterReference')
    if (ref != dict(character='helia', version='3.18.1', record=APPROVAL, sha256=APPROVAL_SHA)
            or digest(root / APPROVAL) != APPROVAL_SHA):
        raise ValueError('Helia 3.18.1 owner decision changed')
    decision = read_json(root / APPROVAL)
    keys = ('character', 'version', 'artRevision', 'presentationRevision', 'runnerRevision',
            'sourceCommit', 'releaseId')
    entry = {key: decision[key] for key in keys}
    if {**entry, 'record': APPROVAL} not in policy['ownerProductAcceptance']['records']:
        raise ValueError('missing exact Helia product acceptance')
    files = decision['files']
    verify_rendering(root, files)
    motion = policy['worldLocomotion']
    if (motion['revision'] != decision['artRevision'] or motion['runnerReference'] != decision['runnerRevision']
            or policy['practiceGoldenReference']['seal'] != files['motion']['path']
            or policy['archivedDirectionalReference']['seal'] != files['runner']['path']
            or motion['gaits'] != list(GAITS) or motion['contacts'] != [0, 16]
            or motion['exposures'] != 32 or motion['distinctDecodedPoses'] != 32):
        raise ValueError('approved Helia motion standard changed')
    pack = root.parent / 'playable/assets/characters/helia'
    motion_seal = read_json(root / files['motion']['path'])
    profiles = motion_seal['profiles']
    if profiles['runner'] != read_json(root / files['runner']['path'])['profiles']['runner']:
        raise ValueError('approved Dino Run reference changed')
    for profile, pins in profiles.items():
        path = atlas_path(pack, 'helia', 16, profile)
        if path.relative_to(pack).as_posix() not in motion_seal['practice']:
            continue
        atlas = read_json(path)
        if digest(path) != pins['atlasSha256'] or digest(path.parent / atlas['meta']['image']) != pins['imageSha256']:
            raise ValueError(f'approved Helia profile changed: {profile}')
        if profile in ('lite', 'detail'):
            mode = 'normal' if profile == 'detail' else 'saveData'
            check_route(read_json(root / files[mode]['path']), atlas['animations'])
    index = read_json(root / files['presentationIndex']['path'])
    art = 'assets/starlight/helia/' + decision['presentationRevision']
    for directory in (root / 'public', root.parent / 'playable'):
        for path, integrity in index.items():
            actual = base64.b64encode(bytes.fromhex(digest(directory / art / path))).decode()
            if integrity != 'sha256-' + actual:
                raise ValueError(f'approved Helia presentation changed: {path}')
        for name in ('portrait', 'lobby'):
            item = files[name]
            if digest(directory / item['path'].removeprefix('public/')) != item['sha256']:
                raise ValueError(f'approved Helia {name} changed')
    return decision
