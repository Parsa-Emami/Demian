import argparse
from fractions import Fraction
from pathlib import Path
from tempfile import TemporaryDirectory

import cv2
import numpy as np
from PIL import Image

from audit_playable_human_animation import CONTRACT, atlas_path, audit_atlas
from build_helia_v16 import digest, read, write
from build_helia_v164 import repack, sample, unpack, visible_signature
from build_helia_v165 import sprint_pose
from build_helia_v166 import SPEC, build as build_practice, match_palette, visible_components
from build_helia_v16_rebuild import ART
from helia_motion_art import PoseSpan, box, grounded

REVISION = '16.6-final-rc1'
NEAREST = Image.Resampling.NEAREST
PILOTS = {
    's': ('open-world-front-diagonal', 4, 0, 103, 48, Fraction(5, 6), 'sprint-stop', 4),
    'se': ('open-world-front-diagonal', 4, 1, 100, 47, Fraction(5, 6), 'sprint-stop', 4),
    'ne': ('open-world-rear-diagonal', 2, 0, 163, 110, Fraction(3, 5), 'dodge', 3),
    'e': ('runner-right', 2, 0, 85, 69, Fraction(9, 10), 'ready', 2),
}
BRIDGES = {
    'run-to-sprint-b': ('run', 9, 'sprint', 9),
    'walk-to-sprint-b': ('walk', 9, 'run', 9),
    'sprint-stop-b': ('run', 9, 'walk', 9),
}


def load_studies():
    folder = ART / 'final-studies'
    descriptor = read(folder / 'studies.json')
    studies = {}
    for name, study in descriptor['studies'].items():
        path = folder / study['path']
        if digest(path) != study['sha256']:
            raise ValueError(f'Helia study source hash changed: {name}')
        with Image.open(path) as source:
            if list(source.size) != study['storedSize']:
                raise ValueError(f'Helia study dimensions changed: {name}')
            studies[name] = source.convert('RGBA'), study['grid']
    return studies, descriptor


def plant_study(base, study, column, row, waist_y, waist_x, scale):
    sheet, (columns, rows) = study
    x0, x1 = (round(x * sheet.width / columns) for x in (column, column + 1))
    y0, y1 = (round(y * sheet.height / rows) for y in (row, row + 1))
    pixels = np.array(sheet.crop((x0, y0, x1, y1)))
    _, components, stats, _ = cv2.connectedComponentsWithStats((pixels[:, :, 3] > 32).astype(np.uint8))
    main = 1 + stats[1:, cv2.CC_STAT_AREA].argmax()
    pixels[components != main] = 0
    pixels[components == main, 3] = 255
    silhouette = Image.fromarray(pixels)
    sole = box(silhouette)[3]
    lower = silhouette.crop((0, waist_y, silhouette.width, sole))
    factor = scale * Fraction(base.width, 160)
    lower = lower.resize((round(lower.width * factor), round(lower.height * factor)), NEAREST)
    cut = round(base.height * .94) - lower.height
    left, _, right, _ = box(base.crop((0, cut - 1, base.width, cut)))
    x = round((left + right) / 2 - waist_x * factor)
    result = base.copy()
    result.paste((0, 0, 0, 0), (0, cut, base.width, base.height))
    result.paste(lower, (x, cut))
    return result


def bridge_frames(keys, count):
    size = keys[0].size
    logical = [key.resize((160, 160), NEAREST) for key in keys]
    spans = [PoseSpan(first, last) for first, last in zip(logical, logical[1:])]
    seen = {visible_signature(keys[0]), visible_signature(keys[-1])}
    available = []
    for index, span in enumerate(spans):
        for step in range(16):
            frame = grounded(span.sample(step / 16).resize(size, NEAREST))
            fingerprint = visible_signature(frame)
            if fingerprint not in seen:
                seen.add(fingerprint)
                available.append((index + step / 16, frame))
    if len(available) < count - 2:
        raise ValueError(f'Only {len(available)} unique intermediate poses for {count} exposures')
    frames = [keys[0]]
    first = 0
    for index in range(1, count - 1):
        ideal = index * len(spans) / (count - 1)
        end = len(available) - (count - 2 - index)
        nearest = min(range(first, end), key=lambda candidate: abs(available[candidate][0] - ideal))
        frames.append(available[nearest][1])
        first = nearest + 1
    return [*frames, keys[-1]]


def revise(atlas, artwork, original, studies):
    animations = atlas['animations']
    profile = atlas['meta']['variant']
    runner = profile == 'runner'
    changes = {}

    def names(state, direction):
        return animations[state]['framesByDirection'][direction]

    def poses(state, direction):
        return [artwork[name] for name in names(state, direction)]

    def pilot(direction, state, base):
        study, column, row, waist_y, waist_x, scale, _, _ = PILOTS[direction]
        registered = plant_study(base, studies[study], column, row, waist_y, waist_x, scale)
        colors = palette
        if colors is None:
            pixels = np.asarray(base)
            colors = np.unique(pixels[pixels[:, :, 3] == 255], axis=0)
        registered = match_palette(registered, colors)
        detached, visible = visible_components(registered)
        if detached > max(3, round(visible * .018)):
            raise ValueError(f'{profile}/{state}/{direction}: {detached} detached pilot pixels')
        return registered

    palette = None
    if original.mode == 'P':
        original.apply_transparency()
        palette = np.asarray(original.getpalette('RGBA'), dtype=np.uint8).reshape(-1, 4)
        palette = palette[palette[:, 3] == 255]

    def register(state, direction, frames, indices=None):
        route = names(state, direction)
        new = list(route)
        for index in range(len(frames)) if indices is None else indices:
            name = f'{route[index]}-final'
            artwork[name] = frames[index]
            new[index] = name
        animations[state]['framesByDirection'][direction] = new
        animations[state]['frames'] = names(state, 'e')
        changes.setdefault(state, {})[direction] = len(set(map(visible_signature, frames)))

    if runner:
        for direction in ('e', 'w'):
            idle = poses('idle', direction)[0]
            start = poses('run-start', direction)
            load = poses('crouch', direction)[0]
            if direction == 'e':
                load = pilot(direction, 'ready', load)
            register('ready', direction, [idle, start[1], load, start[2]])
        return changes

    for direction in animations['idle']['framesByDirection']:
        gesture = names('wave', direction)
        animations['salute']['framesByDirection'][direction] = list(gesture)
        changes.setdefault('salute', {})[direction] = len(set(map(visible_signature, poses('wave', direction))))
        run_contact = names('run', direction)[8]
        sprint_contact = names('sprint', direction)[8]
        if visible_signature(artwork[run_contact]) == visible_signature(artwork[sprint_contact]):
            artwork[sprint_contact] = sprint_pose(artwork[sprint_contact], 0, 2, 0)
        for state, (gait_a, frame_a, gait_b, frame_b) in BRIDGES.items():
            original_frames = poses(state, direction)
            if len(set(map(visible_signature, original_frames))) == len(original_frames):
                continue
            keys = [original_frames[0], poses(gait_a, direction)[frame_a], poses(gait_b, direction)[frame_b],
                    original_frames[-1]]
            try:
                route = bridge_frames(keys, len(original_frames))
            except ValueError as error:
                raise ValueError(f'{profile}/{state}/{direction}: {error}') from error
            artwork.update(zip(names(state, direction)[1:-1], route[1:-1], strict=True))
            changes.setdefault(state, {})[direction] = len(set(map(visible_signature, route)))
        if direction in ('s', 'se', 'ne'):
            *_, state, index = PILOTS[direction]
            frames = poses(state, direction)
            frames[index] = pilot(direction, state, frames[index])
            frames[index - 1] = grounded(sample([frames[index - 2], frames[index]], 3)[1])
            frames[index + 1] = grounded(sample([frames[index], frames[index + 2]], 3)[1])
            register(state, direction, frames, range(index - 1, index + 2))
    animations['salute']['frames'] = names('salute', 'e')
    return changes


def build(output, practice):
    contract = read(CONTRACT)
    studies, provenance = load_studies()
    descriptor = read(ART / 'candidate.json')
    for filename, expected in read(ART / 'layout.json')['master'].items():
        if digest(ART / filename) != expected:
            raise ValueError(f'Master source changed: {filename}')
    for filename in descriptor['files']:
        target = output / filename
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes((practice / filename).read_bytes())

    profiles, changes = {}, {}
    for profile in contract['geometry']['profileCells']:
        path = atlas_path(output, 'helia', 16, profile)
        atlas = read(path)
        if atlas['meta']['artRevision'] != '16.6':
            raise ValueError(f'Expected Helia Practice V16.6 for {profile}')
        with Image.open(path.with_name(atlas['meta']['image'])) as raster:
            artwork = unpack(atlas, raster.convert('RGBA'))
            changes[profile] = revise(atlas, artwork, raster, studies)
            atlas['meta']['animationContract'] = contract['id']
            repack(atlas, artwork, raster, path, revision=REVISION, profile_limits=read(SPEC)['profileLimits'])
        seal = {'atlasSha256': digest(path), 'imageSha256': atlas['meta']['imageRevision']}
        profiles[profile] = audit_atlas(path, contract, 'helia', REVISION, profile, seal)
        if profiles[profile]['status'] != 'PASS':
            raise ValueError(f'{profile}: {profiles[profile]["issues"]}')

    folder = output / 'manifests'
    path = folder / 'character_manifest_v4-v16.json'
    manifest = read(path)
    manifest.update(art_revision=REVISION, baselineArtRevision='16.6',
                    display_name='Helia V16.6 Final RC1 / هلیا', animation_contract=contract['id'])
    write(path, manifest)

    identity_path = folder / 'helia_identity_contract_v16.json'
    identity = read(identity_path)
    identity.update(art_revision=REVISION, baselineArtRevision='16.6')
    write(identity_path, identity)

    path = folder / 'helia_animation_manifest_v16.json'
    manifest = read(path)
    manifest.update(art_revision=REVISION, baselineArtRevision='16.6')
    manifest['provenance']['refinement'] = 'Registered lower-body pilot keys, repaired bridges and shared greeting poses'
    for mode, profile in (('world', 'mobile'), ('runner', 'runner')):
        for state, changed in changes[profile].items():
            manifest['clips'][mode][state]['decodedPoses'].update(changed)
    write(path, manifest, compact=True)

    path = folder / 'helia_qa_status_v16.json'
    status = read(path)
    status.update(status='playable-review-candidate', art_revision=REVISION, baselineArtRevision='16.6',
                  independent_art_review='BLOCKED', physical_device_acceptance='NOT_TESTED',
                  sourceStudies={name: row['sha256'] for name, row in provenance['studies'].items()},
                  atlases=profiles, changedClips=changes)
    write(path, status, compact=True)
    print(f'Helia {REVISION}: {len(profiles)} profiles passed the decoded pack and geometry audit.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path)
    parser.add_argument('--practice', type=Path)
    args = parser.parse_args()
    if args.practice:
        build(args.out, args.practice)
    else:
        with TemporaryDirectory(prefix='helia-practice-') as scratch:
            practice = Path(scratch)
            build_practice(practice)
            build(args.out, practice)
