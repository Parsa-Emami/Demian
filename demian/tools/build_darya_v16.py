import json
from hashlib import sha256
from math import ceil, sqrt
from pathlib import Path

from PIL import Image, ImageChops

from darya_v16_motion import CELL, DIRECTIONS, GROUND, SIDE

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'sources/darya-v16-1'
DARYA = ROOT / 'public/assets/characters/darya'
PISHI = ROOT / 'public/assets/companions/pishi-v16'
ART_REVISION = '16.3'
MANIFEST = f'manifests/character_manifest_v4-v{ART_REVISION}.json'
VARIANTS = {'desktop': (110, 4096), 'mobile': (104, 2048), 'compact': (65, 2048),
            'runtime': (88, 2048), 'lite': (49, 2048), 'detail': (112, 4096), 'runner': (96, 2048)}
PIVOT = {'x': .5, 'y': GROUND / CELL}
WORLD_ALIASES = {'salute': 'wave', 'celebrate': 'win', 'skid': 'sprint-stop', 'dash': 'sprint',
                 'breathe': 'idle', 'ready': 'idle', 'tiptoe': 'walk', 'hop': 'jump', 'hover': 'jump', 'dodge': 'slide'}
RUNNER_ALIASES = {'breathe': 'idle', 'ready': 'idle', 'tiptoe': 'walk', 'hop': 'jump', 'hover': 'jump',
                  'dodge': 'slide', 'skid': 'stumble', 'dash': 'sprint'}
TRANSITIONS = {'idle:walk': 'start', 'idle:run': 'run-start', 'idle:sprint': 'sprint-start',
               'walk:idle': 'stop', 'run:idle': 'run-stop', 'sprint:idle': 'sprint-stop',
               'walk:run': 'walk-to-run', 'walk:sprint': 'walk-to-sprint', 'run:sprint': 'run-to-sprint'}
SLIDE_EXITS = [*(f'slide-exit-{index}' for index in range(7)), 'slide-exit']
STEPS = {'walk', 'run', 'sprint', 'crawl', 'dash', 'tiptoe'}
CLIP_SECONDS = {'start': .16, 'stop': .16, 'turn': .10, 'run-start': .16, 'sprint-start': .16,
                'run-stop': .18, 'sprint-stop': .22, 'walk-to-run': .13, 'walk-to-sprint': .15,
                'run-to-sprint': .13, 'land-walk': .13, 'land-run': .13, 'land-sprint': .13,
                'hard-landing': .23, 'slide-enter': .12, 'obstacle-hit': .30, 'stumble': .25,
                'recover': .30, 'record-break': 1.1, 'defeat': .7, **dict.fromkeys(SLIDE_EXITS, 1 / 6)}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def write(path, value, *, compact=False):
    path.parent.mkdir(parents=True, exist_ok=True)
    options = {'separators': (',', ':')} if compact else {'indent': 2}
    path.write_text(json.dumps(value, ensure_ascii=False, **options) + '\n', encoding='utf-8')


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def read_source(spec):
    path = SOURCE / spec['file']
    require(digest(path) == spec['sha256'], f'Unsealed source sheet: {path.name}')
    with Image.open(path) as sheet:
        require(sheet.mode == 'RGBA', f'Missing alpha channel: {path.name}')
        transparent, opaque = sheet.getchannel('A').getextrema()
        require(transparent == 0 and opaque >= 248, f'Missing alpha range: {path.name}')
        sheet.putalpha(sheet.getchannel('A').point([0] * 96 + list(range(96, 248)) + [255] * 8))
        return {key: sheet.crop((x, y, x + w, y + h)) for key, (x, y, w, h) in spec['boxes'].items()}


def legacy_atlas(variant):
    if variant == 'runner':
        return read(DARYA / 'dino-run-v15/atlas.json')
    return read(DARYA / f'darya-atlas-v15-{variant}.json')


def art_library(animations, runner=False):
    library, art = {}, {}
    for direction, clips in animations.items():
        routes = {}
        for clip, poses in clips.items():
            names = []
            for index, pose in enumerate(poses):
                name = f'side_{clip}_{direction}_{index:03d}' if runner else f'world_{direction}_{clip}-{index:02d}'
                art[name] = pose
                names.append(name)
            routes[clip] = names
        routes.update({name: routes[source] for name, source in (RUNNER_ALIASES if runner else WORLD_ALIASES).items()})
        library[direction] = routes
    return library, art


def compile_clips(library, baseline, *, runner=False):
    aliases = RUNNER_ALIASES if runner else WORLD_ALIASES
    clips = {}
    for name in library['e']:
        routes = {direction: clips[name] for direction, clips in library.items()}
        frames = routes['e']
        old = baseline.get(name, {})
        old_duration = len(old['frames']) / old['fps'] if old else .4
        duration = CLIP_SECONDS.get(name.removesuffix('-b'), old_duration)
        loop = old.get('loop', False) and name not in ('skid', 'turn')
        clip = {**old, 'frames': frames, 'framesByDirection': routes, 'fps': len(frames) / duration, 'loop': loop}
        if name in STEPS:
            clip['contactFrames'] = [0, len(frames) // 2]
        if name in aliases:
            clip['sharedFrameSource'] = aliases[name]
        clips[name] = clip
    require(baseline.keys() <= clips.keys(), f'Missing legacy clips: {baseline.keys() - clips.keys()}')
    return clips


def pack_rows(items, width, cap):
    rows, positions = [], {}
    height = 0
    for name, pixels, _ in items:
        outer_width, outer_height = pixels.width + 4, pixels.height + 4
        if outer_width > width:
            return None
        row = max((row for row in rows if row[2] + outer_width <= width), key=lambda row: row[2], default=None)
        if row is None:
            row = [height, outer_height, 0]
            height += outer_height
            if height > cap:
                return None
            rows.append(row)
        positions[name] = {'x': row[2] + 1, 'y': row[0] + 1, 'w': pixels.width, 'h': pixels.height}
        row[2] += outer_width
    return max(row[2] for row in rows), height, positions


def extrude(page, sprite, x, y):
    w, h = sprite.size
    page.paste(sprite, (x, y))
    for target, box in (((x-1,y),(0,0,1,h)), ((x+w,y),(w-1,0,w,h)),
                        ((x,y-1),(0,0,w,1)), ((x,y+h),(0,h-1,w,h))):
        page.paste(sprite.crop(box), target)
    for sx, sy, vx, vy in ((0,0,-1,-1), (w-1,0,w,-1), (0,h-1,-1,h), (w-1,h-1,w,h)):
        page.putpixel((x+vx,y+vy), sprite.getpixel((sx,sy)))


def bake(path, image_name, atlas, art, cell, cap, budget):
    unique, frame_sources, by_image = {}, {}, {}
    for name, master in art.items():
        signature = sha256(master.tobytes()).digest()
        original = by_image.setdefault(signature, name)
        frame_sources[name] = original
        if original != name:
            continue
        sized = master.resize((cell, cell), Image.Resampling.LANCZOS)
        alpha = sized.getchannel('A').point([0] * 96 + [255] * 160)
        box = alpha.getbbox()
        require(box and min(box[0], box[1], cell - box[2], cell - box[3]) >= 1, f'Clipped frame: {name} {box}')
        sized.putalpha(alpha)
        cropped = Image.new('RGBA', (box[2] - box[0], box[3] - box[1]))
        cropped.paste(sized.crop(box), (0, 0), alpha.crop(box))
        unique[name] = (name, cropped, {'x': box[0], 'y': box[1], 'w': cell, 'h': cell})
    items = sorted(unique.values(), key=lambda item: (-item[1].height, -item[1].width, item[0]))
    area = ceil(sqrt(sum((image.width + 4) * (image.height + 4) for _, image, _ in items)))
    widths = {min(cap, round(area * factor)) for factor in (.88, 1, 1.15, 1.30, 1.45)}
    pages = [layout for width in sorted(widths) if (layout := pack_rows(items, width, cap))]
    require(pages, f'No packing fits {path.name} ({cell}px, {cap}px GPU cap, {len(items)} physical frames)')
    w, h, positions = min(pages, key=lambda item: (item[0] * item[1], max(item[:2])))
    require(w * h * 4 <= budget, f'{path.name} exceeds legacy decoded budget: {w * h * 4} > {budget}')
    page = Image.new('RGBA', (w, h))
    for name, sprite, trim in items:
        frame = positions[name]
        extrude(page, sprite, frame['x'], frame['y'])
        frame['trim'] = trim
    image = path.with_name(image_name)
    image.parent.mkdir(parents=True, exist_ok=True)
    if image.suffix == '.png':
        page.quantize(colors=256, method=Image.Quantize.FASTOCTREE).save(image, optimize=True)
    elif atlas['meta'].get('variant') == 'runner':
        alpha = page.getchannel('A')
        indexed = page.convert('RGB').quantize(colors=256, method=Image.Quantize.MEDIANCUT,
                                               dither=Image.Dither.NONE).convert('RGB')
        indexed = indexed.quantize(colors=112, method=Image.Quantize.MEDIANCUT,
                                   dither=Image.Dither.NONE).convert('RGBA')
        indexed.putalpha(alpha)
        indexed.paste((0, 0, 0, 0), mask=ImageChops.invert(alpha))
        indexed.save(image, lossless=True, exact=True, method=6)
        atlas['meta']['paletteColors'] = 112
    else:
        page.save(image, lossless=True, exact=True, method=5)
    atlas['meta'].update(image=image_name, imageRevision=digest(image), size={'w': w, 'h': h},
                         frameSize={'w': cell, 'h': cell}, decodedBytes=w * h * 4,
                         generatedFrameCount=len(art), packedPhysicalFrameCount=len(items),
                         animationCount=len(atlas['animations']), extrusion=1, transparentPadding=2)
    atlas['frames'] = {name: positions[key] for name, key in frame_sources.items()}
    write(path, atlas, compact=True)


def pack_darya(world, side, master_portrait, pose_count):
    world_library, world_art = art_library(world)
    runner_library, runner_art = art_library(side, runner=True)
    for variant, (cell, cap) in VARIANTS.items():
        base = legacy_atlas(variant)
        runner = variant == 'runner'
        atlas = {key: value for key, value in base.items() if key not in ('frames', 'animations', 'sideViewAnimations')}
        atlas['meta'].update(version=16, artRevision=ART_REVISION, sourceTurnaround=SOURCE.name,
                             artIntegrity='valid', sourceKeyPoseCount=pose_count)
        atlas['meta'].pop('grid', None)
        atlas['pivot'] = PIVOT
        atlas['render']['smoothSampling'] = False
        atlas['animations'] = compile_clips(runner_library if runner else world_library, base['animations'], runner=runner)
        atlas['motion'].update(timingVersion=f'darya-dcs-v{ART_REVISION}', transitionClips={'run:sprint': 'run-to-sprint'} if runner else TRANSITIONS)
        if runner:
            atlas['render']['paceByTrackProfile'] = True
            atlas['motion'].update(slideExitClips=SLIDE_EXITS, runHandoffClips=['run-start', 'land', 'hard-landing', 'slide-exit'])
        else:
            atlas['motion'].update(phaseAwareGroundStops=True, turnClip='turn', movingLandingClips={name: 'land-' + name for name in ('walk', 'run', 'sprint')})
            atlas['sideViewAnimations'] = {name: {**atlas['animations'][name], 'framesByDirection': {
                direction: atlas['animations'][name]['framesByDirection'][direction] for direction in SIDE}}
                for name in base['sideViewAnimations']}
        path = DARYA / ('dino-run-v16/atlas.json' if runner else f'darya-atlas-v16-{variant}.json')
        filename = 'sprites.webp' if runner else f'darya-spritesheet-v16-{variant}.png'
        bake(path, filename, atlas, runner_art if runner else world_art, cell, cap, base['meta']['decodedBytes'])
    subject = master_portrait.copy()
    subject.thumbnail((196, 196), Image.Resampling.LANCZOS)
    portrait = Image.new('RGBA', (224, 224))
    portrait.alpha_composite(subject, ((portrait.width - subject.width) // 2, (portrait.height - subject.height) // 2))
    portrait.save(DARYA / 'darya-preview-v16.png', optimize=True)
    height = master_portrait.height
    side = round(height * .50)
    left = round(height * .235 - side * .50)
    top = round(height * .19 - side * .56)
    selection = master_portrait.crop((left, top, left + side, top + side))
    selection.resize((224, 224), Image.Resampling.LANCZOS).save(DARYA / 'darya-selection-v16.png', optimize=True)


def pack_pishi(animations, portrait):
    atlas = read(PISHI.parent / 'pishi/atlas.json')
    atlas['meta'].update(version=16, artRevision=ART_REVISION)
    atlas['meta'].pop('grid', None)
    atlas['animations'] = {}
    art = {}
    for state, fps in (('idle', 4), ('walk', 8), ('run', 12)):
        routes = {}
        for direction, clips in animations.items():
            routes[direction] = [f'pishi_{direction}_{state}-{index:02d}' for index in range(len(clips[state]))]
            art.update(zip(routes[direction], clips[state], strict=True))
        atlas['animations'][state] = {'frames': routes['s'], 'framesByDirection': routes, 'fps': fps, 'loop': True}
    bake(PISHI / 'atlas.json', 'pishi.webp', atlas, art, 52, 1024, 1024 ** 2)
    portrait = portrait.copy()
    portrait.thumbnail((160, 160), Image.Resampling.LANCZOS)
    portrait.save(PISHI / 'portrait.webp', lossless=True, exact=True)


def seal(layout):
    targets = {variant: {'atlas': f'../darya-atlas-v16-{variant}.json', 'image': f'../darya-spritesheet-v16-{variant}.png'}
               for variant in VARIANTS if variant != 'runner'}
    identity = 'darya_identity_contract_v16.json'
    animation = 'darya_animation_manifest_v16.json'
    mobile = read(DARYA / 'darya-atlas-v16-mobile.json')
    write(DARYA / 'manifests' / identity, {
        'character_key': 'darya', 'pack_version': 16, 'art_revision': ART_REVISION,
        'referenceName': layout['referenceName'], 'turnaroundSha256': layout['sheets']['turnaround']['sha256'],
        'masterPortraitSha256': layout['masterPortrait']['sha256'],
        'masterFaceSha256': layout['masterFace']['sha256'], 'directions': list(DIRECTIONS), 'mirroredDirections': [],
        'invariants': ['layered shoulder-length chestnut hair', 'dark brown eyes', 'warm tan skin',
                       'navy short-sleeve Demian tee', 'loose charcoal trousers', 'black shoes with ivory soles'],
        'companion': {'slug': 'pishi', 'layering': 'separate-entity', 'collision': 'cosmetic'},
    })
    write(DARYA / 'manifests' / animation, {
        'character_key': 'darya', 'pack_version': 16, 'art_revision': ART_REVISION,
        'method': 'Illustrated full-body keys with silhouette interpolation', 'root_motion': 'physics-authoritative',
        'world_transition_foundation': {'character': 'helia', 'art_revision': '16.3',
                                        'commit': '3f8e77b7e5b85330c94068ab38cadb6dd0c3d729'},
        'source_pose_counts': {name: len(sheet['boxes']) for name, sheet in layout['sheets'].items()},
        'mirrored_motion_directions': {'world': ['ne', 'e', 'se'], 'runner': ['w'], 'pishi': ['ne', 'e', 'se']},
        'world': '../darya-atlas-v16-mobile.json', 'runner': '../dino-run-v16/atlas.json', 'pivot': PIVOT,
        'world_aliases': WORLD_ALIASES, 'runner_aliases': RUNNER_ALIASES,
    })
    write(DARYA / MANIFEST, {
        'character_key': 'darya', 'display_name': 'DARYA / دریا', 'pack_version': 16, 'art_revision': ART_REVISION,
        'production_status': 'candidate', 'activation': {'enabled': False, 'fallbackPackVersion': 15,
                                                        'fallback': 'character_manifest_v4.json'},
        'source_of_truth': {'reference_manifest': identity}, 'identity_contract': identity,
        'animations': list(mobile['animations']),
        'runtime': {'identity_manifest': identity, 'asset_manifest': Path(MANIFEST).name,
                    'animation_manifest': animation, 'motion_profile': 'darya_motion_profile.json',
                    'ability_profile': 'darya_ability_profile.json', 'atlas_targets': targets,
                    'runner': {'atlas': '../dino-run-v16/atlas.json', 'image': '../dino-run-v16/sprites.webp'},
                    'pishi': '../../../companions/pishi-v16/atlas.json', 'preview': '../darya-preview-v16.png',
                    'selection_portrait': '../darya-selection-v16.png'},
    })
    world = [MANIFEST, f'manifests/{identity}', f'manifests/{animation}',
             'darya-preview-v16.png', 'darya-selection-v16.png', 'dino-run-v16/atlas.json', 'dino-run-v16/sprites.webp']
    world.extend(path[3:] for target in targets.values() for path in target.values())
    archive = {'world': {name: digest(DARYA / name) for name in world},
               'companion': {name: digest(PISHI / name) for name in ('atlas.json', 'pishi.webp', 'portrait.webp')}}
    write(SOURCE / 'candidate.json', {'character': 'darya', 'version': 16, 'artRevision': ART_REVISION, 'active': False,
                                      'layoutSha256': digest(SOURCE / 'layout.json'), 'files': archive})


if __name__ == '__main__':
    from darya_v16_art import companion, locomotion

    layout = read(SOURCE / 'layout.json')
    sheets = {name: read_source(spec) for name, spec in layout['sheets'].items()}
    world, side = locomotion(sheets, layout)
    pack_darya(world, side, read_source(layout['masterPortrait'])['darya'], sum(map(len, sheets.values())))
    pack_pishi(companion(sheets['pishi'], layout['sheets']['pishi']), sheets['pishi']['0'])
    seal(layout)
