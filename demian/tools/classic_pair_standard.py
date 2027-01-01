"""Verify the paired Classic 3.42.0 design measurements without conferring approval."""
import hashlib
import json
from pathlib import Path
from PIL import Image
from approved_helia import APPROVAL, DUET_SHA, GAITS, SPRITE, PRE_MESH, mesh_revision
from audit_playable_human_animation import digest, read_json

STANDARD = Path('docs/character-standards/cqa-01/classic-pair-3.42.0.json')
STANDARD_SHA = 'b1ac907b9e0a0a3f591066191557a276aa909bb26a6eb3430be0e00de3b62c8b'
SEPARATE_DECISIONS = ('ownerApprovalTransferred', 'independentReview', 'physicalDeviceMeasured', 'productionAuthorization')


def read_standard(root):
    path = root / STANDARD
    if digest(path) != STANDARD_SHA:
        raise ValueError('Classic 3.42.0 technical standard changed')
    standard = read_json(path)
    if (standard['identityDecision'] != Path(APPROVAL).name or standard['motionDecision'] != Path(SPRITE).name
            or standard['runtimeSha256'] != DUET_SHA or digest(path.with_name(standard['runtime'])) != DUET_SHA
            or any(standard[k] is not False for k in SEPARATE_DECISIONS)):
        raise ValueError('Classic reference lineage or scope mismatch')
    standard['subjects']['helia']['activeTextures'] = mesh_revision(root)['textures']
    return standard


def check_textures(folder, subjects, slug, current=None):
    reference = current or subjects.get(slug)
    for name in ('portrait', 'turnaround', 'nocturne'):
        path = folder / (name + '.webp')
        if path.is_symlink() or not path.is_file():
            raise ValueError(f'{slug}: missing Classic {name}')
        limits = [s['textures'][name] for s in subjects.values()]
        encoded = path.stat().st_size
        if encoded > max(v[2] for v in limits):
            raise ValueError(f'{slug}: {name} transfer exceeds paired texture budget')
        fingerprint = digest(path)
        if any(t[3] == fingerprint for key, s in subjects.items() if key != slug
               for bank in (s['textures'], s.get('activeTextures', {})) for t in bank.values()):
            raise ValueError(f'{slug}: copied Classic {name}')
        with Image.open(path) as image:
            if reference and [*image.size, encoded, fingerprint] != reference['textures'][name]:
                raise ValueError(f'{slug}: technical {name} changed')
            if image.width * image.height > max(v[0] * v[1] for v in limits):
                raise ValueError(f'{slug}: {name} decoded texture exceeds paired budget')
            if name != 'nocturne' and list(image.size) != limits[0][:2]:
                raise ValueError(f'{slug}: invalid Classic {name} dimensions')
            if image.format != 'WEBP' or image.mode != 'RGBA' or image.is_animated:
                raise ValueError(f'{slug}: expected one transparent WebP for {name}')
            alpha = image.getchannel('A')
            if alpha.getextrema() != (0, 255):
                raise ValueError(f'{slug}: invalid alpha range for {name}')
            if name == 'turnaround':
                step = image.width // 5
                views = set()
                for x in range(0, image.width, step):
                    crop = image.crop((x, 0, x + step, image.height))
                    if not crop.getchannel('A').point(lambda a: 255 if a > 63 else 0).getbbox():
                        raise ValueError(f'{slug}: missing turnaround view {x // step}')
                    views.add(hashlib.sha256(crop.tobytes()).digest())
                if len(views) != 5:
                    raise ValueError(f'{slug}: repeated turnaround views')


def anchor_signature(atlas):
    frames = atlas['frames']
    next_key = {}
    for gait in GAITS:
        for route in atlas['animations'][gait]['framesByDirection'].values():
            next_key.update(zip(route, route[1:] + route[:1]))
    if len(next_key) != 768:
        raise ValueError('Expected 768 named stride anchors')
    anchors = {}
    for key, frame in frames.items():
        neck, half = frame.get('neck'), frame.get('midNeck')
        if (key in next_key) != (half is not None):
            raise ValueError(f'{key}: incorrect half-step coverage')
        for point in (neck, half) if half is not None else (neck,):
            if (not isinstance(point, list) or len(point) != 3 or not all(type(n) is int for n in point)
                    or max(abs(point[0]), abs(point[1])) > 16000 or abs(point[2]) != 1):
                raise ValueError(f'{key}: invalid neck anchor')
        anchors[key] = [neck, half]
    for key, after in next_key.items():
        if key not in anchors or after not in anchors:
            raise ValueError(f'{key}: missing stride anchor')
        if not (anchors[key][0][2] == anchors[key][1][2] == anchors[after][0][2]):
            raise ValueError(f'{key}: broken half-step facing')
    return hashlib.sha256(json.dumps(anchors, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def verify_pair(root):
    subjects = read_standard(root)['subjects']
    published = root.parent / 'playable/assets'
    check_textures(root / PRE_MESH, subjects, 'helia')
    revised = mesh_revision(root)
    for slug, record in subjects.items():
        if digest(root / record['source']) != record['sheetSha256']:
            raise ValueError(f'{slug}: technical source sheet changed')
        for directory in (root / 'public/assets', published):
            check_textures(directory / 'classic' / slug / '17.0', subjects, slug, revised if slug == 'helia' else None)
    return subjects
