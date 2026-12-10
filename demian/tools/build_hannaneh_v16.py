import argparse
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory

import cv2
import numpy as np
from PIL import Image, ImageOps

from audit_playable_human_animation import CONTRACT, atlas_path, audit_atlas
from build_helia_v16 import ROOT, digest, read, sheet, write
from build_helia_v164 import repack
from build_helia_v165 import sprint_pose
from build_helia_v166 import WAVE_SIDE, wave_arc
from build_helia_v16_rebuild import ART as HELIA_ART, rows, with_mirrors
from helia_motion_art import (
    airborne, box, breathe, grounded_bridge, offset, runner_motion, sample_keys,
    world_gaits, world_transitions,
)

DEFINITION = read(ROOT / 'resources/game/hannaneh-practice.json')
SLUG, VERSION, REVISION = (DEFINITION[key] for key in ('slug', 'packVersion', 'artRevision'))
ART = ROOT / f'sources/{SLUG}-v{REVISION.replace(".", "")}'
PACK = ROOT / 'public/assets/characters' / SLUG
SEAL = ROOT / f'docs/character-standards/acceptance/{SLUG}.json'
MANIFEST = 'character_manifest_v4-v16.json'
NEAREST = Image.Resampling.NEAREST
SLIDE_HEIGHT = .49


def register_frame(image, cell):
    frame = image.resize((cell, cell), NEAREST)
    pixels = np.asarray(frame).copy()
    _, labels, stats, _ = cv2.connectedComponentsWithStats((pixels[:, :, 3] > 0).astype(np.uint8),
                                                         connectivity=8)
    pixels[labels != 1 + stats[1:, cv2.CC_STAT_AREA].argmax()] = 0
    frame = Image.fromarray(pixels)
    bottom = round(box(image)[3] * cell / image.height)
    if box(image)[3] == round(image.height * .94):
        bottom = round(cell * .94)
    return offset(frame, 0, bottom - box(frame)[3])


def shared_palette(frames):
    samples = np.concatenate([np.asarray(frame).reshape(-1, 4) for frame in frames])
    samples = samples[samples[:, 3] == 255, :3]
    strip = Image.fromarray(samples.reshape(1, -1, 3))
    colors = strip.quantize(colors=127, method=Image.Quantize.MEDIANCUT).getpalette()[:127 * 3]
    palette = Image.new('P', (1, 1))
    palette.putpalette(colors)
    source = Image.new('P', (1, 1))
    source.putpalette([0, 0, 0, 0] + [value for i in range(0, len(colors), 3)
                                             for value in (*colors[i:i + 3], 255)], rawmode='RGBA')
    return palette, source, np.array(colors, dtype=np.uint8).reshape(-1, 3)


def palette_frame(frame, palette, colors):
    rgb = np.asarray(frame.convert('RGB').quantize(palette=palette, dither=Image.Dither.NONE))
    alpha = np.asarray(frame.getchannel('A'))
    pixels = np.dstack((colors[rgb], alpha))
    pixels[alpha == 0] = 0
    return Image.fromarray(pixels)


def poses_from_keys(sheets, layout):
    source = {name: with_mirrors(rows(sheets, layout, name))
              for name in ('world-walk', 'world-gait', 'world-air', 'world-low-social', 'world-crawl')}
    standing = dict(zip(layout['directions'], sheets['turnaround'], strict=True))
    world = {}
    for direction, idle in standing.items():
        walk, run, sprint = world_gaits(direction, source['world-walk'][direction], source['world-gait'][direction])
        facing = {'e': 1, 'se': 1, 'ne': 1, 'w': -1, 'sw': -1, 'nw': -1}.get(direction, 0)
        sprint = [sprint_pose(pose, facing * (3 + index % 4), 2 + index % 3, facing)
                  for index, pose in enumerate(sprint)]
        crouch, crawl, slide, wave, win = source['world-low-social'][direction]
        launch, apex, descend, impact = source['world-air'][direction]
        apex = sprint_pose(apex, (facing or 1) * 6, -4, facing)
        rest = breathe(idle, 8)
        transitions = world_transitions(idle, walk, run, sprint)
        transitions.update({
            'sprint-stop-b': sample_keys([sprint[8], run[9], walk[9], idle], 8),
            'walk-to-sprint-b': sample_keys([walk[8], run[9], sprint[10], sprint[8]], 6),
            'run-to-sprint-b': sample_keys([run[8], run[9], sprint[10], sprint[8]], 6),
        })
        air = airborne(crouch, launch, apex, descend, impact, crouch, idle)
        air['takeoff'] = sample_keys([crouch, sprint_pose(crouch, -3, 5, 0), launch, air['jump'][0]], 6)
        for state, gait in (('walk', walk), ('run', run), ('sprint', sprint)):
            air['land-' + state] = grounded_bridge(impact, gait[0], 7, gait[2])
        palm_out = wave_arc(wave, WAVE_SIDE[direction], 8)
        palm_in = wave_arc(wave, WAVE_SIDE[direction], -6)
        settle = sprint_pose(idle, 2, 6, 1)
        raised = sprint_pose(win, -3, 2, 0)
        low_slide = sprint_pose(slide, 4, 4, 0)
        world[direction] = {
            'idle': rest, 'walk': walk, 'run': run, 'sprint': sprint,
            'turn': sample_keys([walk[0], walk[3], settle, idle], 6),
            'crouch': sample_keys([idle, settle, crouch], 6),
            'crawl': sample_keys(source['world-crawl'][direction], 8, loop=True),
            'crawl-idle': [crawl, sprint_pose(crawl, 3, 2, 1),
                           sprint_pose(crawl, 0, 4, 0), sprint_pose(crawl, -3, 2, -1)],
            'slide': sample_keys([crouch, slide, low_slide, crawl], 8),
            'dodge': sample_keys([run[0], crouch, low_slide, walk[4], rest[1]], 8),
            'wave': sample_keys([idle, wave, palm_out, palm_in, rest[-1]], 8),
            'celebrate': sample_keys([idle, settle, wave, raised, win, rest[-2]], 12),
            'win': sample_keys([idle, settle, win, raised, palm_in, rest[-1]], 12),
            'skid': transitions['sprint-stop'], 'dash': sprint,
            **transitions, **air,
        }

    east = list(sheets['runner-east'])
    east[15] = sprint_pose(east[15], 8, -5, 2)
    east[16] = sprint_pose(east[16], -4, 3, 0)
    mirrored = [ImageOps.mirror(pose) for pose in east]
    runner_source = {'runner-east': east, 'runner-west': [*mirrored, *mirrored[12:16]]}
    runner = {}
    for index, direction in enumerate(('e', 'w')):
        idle = standing[direction]
        keys = east if direction == 'e' else mirrored
        starts = sheets['runner-east-sprint']
        sprint = starts if direction == 'e' else [ImageOps.mirror(pose) for pose in starts]
        slides = sheets['runner-slide'][index * 8:(index + 1) * 8]
        slides = [sprint_pose(pose, 0, 2, 0) if box(pose)[3] - box(pose)[1] > 76 else pose for pose in slides]
        prepare, impact, hit, victory = keys[12], keys[17], keys[22], keys[23]
        if direction == 'w':
            runner_source['runner-west'][24:28] = [*keys[12:14], keys[16], impact]
        gait = runner_motion(runner_source, direction, idle, world[direction]['walk'], keys[:12], sprint, slides)
        contact = gait['run'][0]
        lean = -1 if direction == 'w' else 1
        brace = sprint_pose(impact, -5 * lean, 6, 0)
        recoil = sprint_pose(hit, -6 * lean, 4, 2)
        runner[direction] = {
            **gait, 'crouch': sample_keys([prepare, brace, impact], 4),
            'ready': sample_keys([idle, prepare, gait['idle'][3]], 4),
            'skid': sample_keys([contact, recoil, brace, idle], 8),
            'dash': gait['sprint'][::4], 'turn': sample_keys([idle, prepare, contact], 6),
            'obstacle-hit': sample_keys([hit, recoil, brace, impact], 8),
            'stumble': sample_keys([hit, recoil, brace, contact], 8),
            'recover': sample_keys([impact, brace, prepare, contact], 8),
            'defeat': sample_keys([hit, recoil, prepare, brace, impact], 12),
            'record-break': sample_keys([idle, prepare, victory, sprint_pose(victory, 3 * lean, 2, 0),
                                         gait['idle'][3]], 16),
        }
    return world, runner


def set_routes(clips, poses, artwork, prefix):
    for state, clip in clips.items():
        source = clip.get('sharedFrameSource', state)
        if state == 'dodge' and prefix == 'world':
            source = state
            clip.pop('sharedFrameSource', None)
        routes = {}
        for direction in clip['framesByDirection']:
            names = []
            for index, pose in enumerate(poses[direction][source]):
                name = (f'world_{direction}_idle' if prefix == 'world' and source == 'idle' and index == 0
                        else f'{prefix}_{source}_{direction}_{index:03d}')
                artwork[name] = pose
                names.append(name)
            routes[direction] = names
        previous_count = len(clip['frames'])
        clip.update(framesByDirection=routes, frames=routes['e'],
                    fps=clip['fps'] * len(routes['e']) / previous_count)
        if 'contactFrames' in clip:
            clip['contactFrames'] = [0, len(routes['e']) // 2]


def build_art(output, layout, contract):
    sheets = {name: sheet(spec, ART) for name, spec in layout['sheets'].items()}
    world, runner = poses_from_keys(sheets, layout)
    side = {direction: {**world[direction], **{name: runner[direction][name] for name in ('slide', 'crouch')},
                        'dodge': runner[direction]['slide']} for direction in ('e', 'w')}
    templates = {
        'world': read(HELIA_ART / 'runtime/helia-atlas-v16-mobile.json'),
        'runner': read(HELIA_ART / 'runtime/dino-run-v16/atlas.json'),
    }
    artworks = {'world': {}, 'runner': {}}
    set_routes(templates['world']['animations'], world, artworks['world'], 'world')
    set_routes(templates['world']['sideViewAnimations'], side, artworks['world'], 'side')
    set_routes(templates['runner']['animations'], runner, artworks['runner'], 'side')
    templates['world']['motion'].update(phaseAwareGroundStops=True, phaseAwareGaitTransitions=True)
    palette, indexed, colors = shared_palette([frame for strip in sheets.values() for frame in strip])
    limits = read(HELIA_ART / 'v16.6.json')['profileLimits']
    profiles = {}
    for profile, cell in contract['geometry']['profileCells'].items():
        mode = 'runner' if profile == 'runner' else 'world'
        atlas = deepcopy(templates[mode])
        path = atlas_path(output, SLUG, VERSION, profile)
        path.parent.mkdir(parents=True, exist_ok=True)
        image = 'sprites.webp' if mode == 'runner' else f'{SLUG}-spritesheet-v{VERSION}-{profile}.png'
        atlas['meta'].update(slug=SLUG, name=DEFINITION['displayName'], variant=profile, image=image,
                             frameSize={'w': cell, 'h': cell}, animationContract=contract['id'],
                             referenceSha256=layout['referenceSha256'], animationCount=len(atlas['animations']),
                             sourceKeyPoseCount=sum(source['sourcePoseCount'] for source in layout['sheets'].values()))
        distinct = {}
        frames = {}
        for name, frame in artworks[mode].items():
            if id(frame) not in distinct:
                distinct[id(frame)] = register_frame(palette_frame(frame, palette, colors), cell)
            frames[name] = distinct[id(frame)]
        if mode == 'runner':
            max_height = round(cell * SLIDE_HEIGHT)
            for direction in ('e', 'w'):
                for name in atlas['animations']['slide']['framesByDirection'][direction]:
                    _, top, _, ground = box(frames[name])
                    if ground - top > max_height:
                        raise ValueError(f'{direction}/{name}: slide exceeds clearance')
        repack(atlas, frames, indexed, path, revision=REVISION, profile_limits=limits)
        seal = {'atlasSha256': digest(path), 'imageSha256': atlas['meta']['imageRevision']}
        result = audit_atlas(path, contract, SLUG, REVISION, profile, seal)
        if result['issues']:
            raise ValueError(f'{profile}: {result["issues"]}')
        profiles[profile] = seal
        print(f'{profile}: {len(atlas["frames"])} logical frames, {atlas["meta"]["decodedBytes"]} decoded bytes',
              flush=True)

    def portrait(source, name, height):
        image = Image.open(ART / source).convert('RGBA')
        image = image.crop(image.getbbox())
        image.thumbnail((height, height), Image.Resampling.LANCZOS)
        canvas = Image.new('RGBA', (144, 144))
        canvas.paste(image, ((144 - image.width) // 2, (144 - image.height) // 2))
        canvas.save(output / f'{SLUG}-{name}-v{VERSION}.png', optimize=True)

    portrait('standing.webp', 'preview', 134)
    portrait('face.webp', 'selection', 132)
    return profiles, templates


def build(output):
    layout = read(ART / 'layout.json')
    contract = read(CONTRACT)
    for filename, expected in layout['master'].items():
        if digest(ART / filename) != expected:
            raise ValueError(f'Hannaneh master changed: {filename}')
    profiles, templates = build_art(output, layout, contract)
    manifests = output / 'manifests'
    manifests.mkdir(exist_ok=True)
    identity = f'{SLUG}_identity_contract_v16.json'
    write(manifests / MANIFEST, {
        'character_key': SLUG, 'display_name': DEFINITION['displayName'], 'production_status': 'practice_candidate',
        'pack_version': VERSION, 'art_revision': REVISION, 'animation_contract': contract['id'],
        'identity_contract': identity, 'animations': list(templates['world']['animations']),
        'activation': {'enabled': False, 'scope': 'unranked-static-practice'},
        'runtime': {
            'identity_manifest': identity, 'asset_manifest': MANIFEST,
            'atlas_targets': {profile: {'atlas': f'../{SLUG}-atlas-v{VERSION}-{profile}.json',
                                        'image': f'../{SLUG}-spritesheet-v{VERSION}-{profile}.png'}
                              for profile in profiles if profile != 'runner'},
            'runner': {'atlas': f'../dino-run-v{VERSION}/atlas.json', 'image': f'../dino-run-v{VERSION}/sprites.webp'},
        },
    })
    write(manifests / identity, {
        'character_key': SLUG, 'art_revision': REVISION, 'identity': layout['identity'],
        'reference_sha256': layout['referenceSha256'], 'master_face_sha256': layout['master']['face.webp'],
        'turnaround_sha256': layout['master']['turnaround.webp'],
        'provenance': (ART / 'layout.json').relative_to(ROOT).as_posix(),
    })
    return review_seal(contract, profiles)


def review_seal(contract, profiles):
    return {
        'character': SLUG, 'status': 'practice-candidate', 'artRevision': REVISION, 'contract': contract['id'],
        'reference': read(ROOT / 'resources/game/character-generation-policy-v1.json')['reference'],
        'identity': {key: {'path': (ART / name).relative_to(ROOT).as_posix(), 'sha256': digest(ART / name)}
                     for key, name in (('masterFace', 'face.webp'), ('turnaround', 'turnaround.webp'),
                                       ('poseProvenance', 'layout.json'))},
        'profiles': profiles,
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--verify', action='store_true')
    args = parser.parse_args()
    if args.verify:
        with TemporaryDirectory() as temporary:
            regenerated = Path(temporary)
            seal = build(regenerated)
            actual = {file.relative_to(regenerated): digest(file) for file in regenerated.rglob('*') if file.is_file()}
            expected = {file.relative_to(PACK): digest(file) for file in PACK.rglob('*') if file.is_file()}
            if actual != expected or seal != read(SEAL):
                raise ValueError('Hannaneh runtime pack or review seal differs from regenerated art')
    else:
        seal = build(PACK)
        SEAL.parent.mkdir(parents=True, exist_ok=True)
        write(SEAL, seal)
