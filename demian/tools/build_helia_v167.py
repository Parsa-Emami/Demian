import argparse
import sys
from pathlib import Path

from PIL import Image, ImageChops

from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, audit_atlas, digest, read_json
from build_helia_v16 import BUDGETS, RUNNER_BUDGET, write
from build_helia_v164 import pack_skyline
from check_helia_v167 import REVISION, verify_pack
from darya_v16_motion import CELL
from helia_v167_motion import clips_for

sys.path.insert(0, str(ROOT / 'tools/combat'))
from combat_reference_rig import CombatRig, sources, turnaround_poses

ART = ROOT / 'sources/helia-v167'
BASE = ROOT / 'sources/helia-v16-rebuild'
GOLDEN = ROOT / 'docs/character-standards/cqa-01'
LIMITS = read_json(BASE / 'v16.6.json')['profileLimits']


def render_routes(contract, rigs, mode):
    native = {}
    routes = {}
    runner = mode == 'runner'
    for direction in contract[mode]['directions']:
        rig = rigs[direction]
        cache = {}
        clips = clips_for(direction, runner)
        for state, minimum in contract[mode]['minimumDistinctFrames'].items():
            poses = clips[state]
            if len(poses) != minimum:
                raise ValueError(f'{direction}/{state} expected {minimum}, got {len(poses)}')
            route = []
            for index, pose in enumerate(poses):
                name = f'side_{state}_{direction}_{index:03d}' if runner else f'world_{direction}_{state}-{index:02d}'
                route.append(name)
                if pose not in cache:
                    sprite = rig.render(pose)[0]
                    bounds = sprite.getbbox()
                    if not bounds or min(bounds[:2]) <= 0 or max(bounds[2:]) >= CELL:
                        raise ValueError(f'{name} clipped at {bounds}')
                    cache[pose] = (sprite, pose.clearance)
                native[name] = cache[pose]
            routes.setdefault(state, {})[direction] = route
    return native, routes


def build_atlas(template, routes, baseline, mode, cell, profile):
    atlas = read_json(template)
    atlas['motion'] = baseline['animation'][mode]['motion']
    atlas['animations'] = {}
    for state, timing in baseline['animation'][mode]['clips'].items():
        directions = routes[state]
        entry = dict(fps=timing['fps'], loop=timing['loop'], framesByDirection=directions, frames=directions['e'])
        if timing['contacts']:
            entry.update(contactFrames=timing['contacts'], cycleCount=1)
        if state in ('tiptoe', 'dash') or mode == 'runner' and state in ('walk', 'skid'):
            entry.update(cycleCount=1)
        atlas['animations'][state] = entry
    for name in atlas.get('sideViewAnimations', {}):
        entry = atlas['animations'][name]
        atlas['sideViewAnimations'][name] = dict(entry, framesByDirection={d: routes[name][d] for d in ('e', 'w')})
    atlas['meta'].update(artRevision=REVISION, animationContract=baseline['contract'],
                         sourceKeyPoseCount=8, variant=profile, frameSize=dict(w=cell, h=cell))
    return atlas


def sample(sprite, clearance, cell):
    image = sprite.resize((cell, cell), Image.Resampling.LANCZOS)
    mask = image.getchannel('A').point([0] * 128 + [255] * 128)
    x, y, right, bottom = mask.getbbox()
    pixels = Image.composite(image, Image.new('RGBA', image.size), mask)
    pixels.putalpha(mask)
    top = round(cell * .94) - round(clearance * cell / CELL) - (bottom - y)
    if top < 0:
        raise ValueError('Pose above logical cell')
    return pixels.crop((x, y, right, bottom)), dict(x=x, y=top, w=cell, h=cell)


def pack(output, atlas, native):
    meta = atlas['meta']
    cell = meta['frameSize']['w']
    profile = meta['variant']
    axis, budget = LIMITS.get(profile, (4096 if profile in ('desktop', 'detail') else 2048,
                                       RUNNER_BUDGET if profile == 'runner' else BUDGETS[profile]))
    items, names, aliases = [], {}, {}
    for name, pair in native.items():
        key = names.setdefault(id(pair), name)
        aliases[name] = key
        if key == name:
            items.append((name, *sample(*pair, cell)))
    items.sort(key=lambda slot: (-slot[1].height, -slot[1].width, slot[0]))
    area = sum(image.width * image.height for _, image, _ in items)
    layouts = [layout for width in range(axis, axis // 2, -96) if (layout := pack_skyline(items, width, axis))]
    if not layouts:
        raise ValueError(f'{profile} area {area} cannot fit {axis}px')
    w, h, positions = min(layouts, key=lambda a: (a[0] * a[1], max(a[:2])))
    if w * h * 4 > budget * 1024 ** 2:
        raise ValueError(f'{profile} requires {w*h*4} bytes for {len(items)} poses, budget {budget} MiB')
    raster = Image.new('RGBA', (w, h))
    for name, pixels, trim in items:
        slot = positions[name]
        raster.paste(pixels, (slot['x'], slot['y']))
        slot['trim'] = trim
    atlas['frames'] = {name: positions[key] for name, key in aliases.items()}
    path = output.with_name(meta['image'])
    path.parent.mkdir(parents=True, exist_ok=True)
    raster.save(path, lossless=True, exact=True, method=5)
    with Image.open(path) as decoded:
        if ImageChops.difference(decoded.convert('RGBA'), raster).getbbox(alpha_only=False):
            raise ValueError(f'{profile} changed pixels during encoding')
    meta.update(imageRevision=digest(path), size=dict(w=w, h=h), decodedBytes=w * h * 4,
                generatedFrameCount=len(aliases), packedPhysicalFrameCount=len(items), animationCount=len(atlas['animations']))
    write(output, atlas, compact=True)


def manifests(output, baseline, audits, layout):
    directory = output / 'manifests'
    directory.mkdir(exist_ok=True)
    keys = dict(art_revision=REVISION, baselineArtRevision=baseline['artRevision'])
    name = 'character_manifest_v4-v16.json'
    manifest = read_json(BASE / 'runtime/manifests' / name)
    manifest.update(**keys, display_name='Helia V16.7 / هلیا', animation_contract=baseline['contract'],
                    animations=list(baseline['animation']['world']['clips']))
    write(directory / name, manifest)
    name = 'helia_identity_contract_v16.json'
    identity = read_json(BASE / 'runtime/manifests' / name)
    identity.update(**keys, source='demian/sources/helia-v167/layout.json',
                    turnaround_sha256=layout['masters']['turnaround.png'])
    identity['capabilities'].append('combat-reference')
    write(directory / name, identity)
    name = 'helia_animation_manifest_v16.json'
    animation = read_json(BASE / 'runtime/manifests' / name)
    animation.update(**keys, provenance=dict(source=identity['source'], motionSourceRevision=baseline['artRevision'],
                     generator='tools/helia_v167_motion.py', rig='tools/combat/combat_reference_rig.py'))
    for mode, profile in [('world', 'mobile'), ('runner', 'runner')]:
        animation['clips'][mode] = {state: dict(exposures=clip['frames'], durationMs=clip['nominalMs'],
            decodedPoses={d: row['distinct'] for d, row in audits[profile]['frames'][state].items()})
            for state, clip in baseline['animation'][mode]['clips'].items()}
    write(directory / name, animation, compact=True)
    write(directory / 'helia_qa_status_v16.json', dict(**keys, character_key='helia', pack_version=16,
          status='technical-reference', independent_art_review='BLOCKED', physical_device_acceptance='NOT_TESTED',
          sourceStudies=layout['masters'], atlases=audits), compact=True)


def build(output):
    contract = read_json(CONTRACT)
    baseline = read_json(GOLDEN / 'helia-rc1.json')
    layout = read_json(ART / 'layout.json')
    if digest(CONTRACT) != baseline['contractSha256'] or layout['masters']['helia.webp'] != read_json(
            BASE / 'v16.6.json')['referenceAttachmentSha256']:
        raise ValueError('Helia reference or animation contract mismatch')
    for name, expected in layout['masters'].items():
        if digest(ART / name) != expected:
            raise ValueError(f'Helia master mismatch for {name}')
    views = turnaround_poses('helia', sources(ROOT, 'helia'))
    rigs = {d: CombatRig(view, d, 'helia') for d, view in views.items()}
    audits = {}
    for mode in ('world', 'runner'):
        native, routes = render_routes(contract, rigs, mode)
        for profile, cell in contract['geometry']['profileCells'].items():
            if (mode == 'runner') != (profile == 'runner'):
                continue
            path = atlas_path(output, 'helia', 16, profile)
            atlas = build_atlas(BASE / 'runtime' / path.relative_to(output), routes, baseline, mode, cell, profile)
            pack(path, atlas, native)
            seal = {'atlasSha256': digest(path), 'imageSha256': atlas['meta']['imageRevision']}
            report = audits[profile] = audit_atlas(path, contract, 'helia', REVISION, profile, seal)
            print(profile, atlas['meta']['decodedBytes'], len(report['issues']), report['issues'][:5], flush=True)
            if report['issues']:
                raise ValueError(report['issues'][:12])
    with Image.open(ART / 'portrait.png') as image:
        image.resize((224, 224), Image.Resampling.LANCZOS).save(output / 'helia-preview-v16.png')
    manifests(output, baseline, audits, layout)
    verify_pack(output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path)
    build(parser.parse_args().out)
