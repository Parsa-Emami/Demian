#!/usr/bin/env python3
"""Fail closed on new or rebuilt installed playable-human packs; no synthetic approvals."""
import argparse
import json
import re
import subprocess
from pathlib import Path
from approved_helia import HEADINGS, verify_approved
from audit_playable_human_animation import audit_atlas, atlas_path, digest, read_json
from character_sheet_review import REVIEWS, SLUG, SURFACES, sheet_targets, verify_sheet
from classic_pair_standard import anchor_signature, check_textures, read_standard, verify_pair
from validate_character_scene_evidence import validate_scene_evidence

ROOT = Path(__file__).resolve().parents[1]
POLICY_PATH = ROOT / 'resources/game/character-generation-policy-v1.json'
MOTION_PATH = ROOT / 'resources/game/character-motion.json'
ART_REGISTRATIONS_PATH = ROOT / 'resources/game/character-art-registrations.json'
CONTRACT_PATH = ROOT / 'resources/game/playable-human-animation-v1.json'
ASSETS = 'demian/public/assets/characters/'
FIELDS = ('packVersion', 'assetManifest', 'artRevision', 'animationContract', 'identityContract')
SHA = re.compile(r'[a-f0-9]{40}')
HASH = re.compile(r'[a-f0-9]{64}')
RELEASE = re.compile(r'[a-f0-9]{16}')


def git(*args):
    return subprocess.check_output(['git', '-C', str(ROOT.parent), *args])


def registrations(motion, art=None):
    rows = {row['slug']: row for row in motion['characters']}
    for slug, descriptor in (art or {}).items():
        if slug not in rows or not set(FIELDS).issubset(descriptor):
            raise ValueError(f'{slug}: art registration requires an installed character and complete pack identity')
        rows[slug] = {**rows[slug], **descriptor}
    return rows


def signature(row):
    return {field: row.get(field) for field in FIELDS}


def affected(current, previous, paths, policy, installed_directories, *, include_existing=True):
    targets = {slug for slug, row in current.items()
               if slug not in previous or signature(row) != signature(previous[slug])
               or any(row.get(k) != previous[slug].get(k) for k in ('selectionPortrait', 'skin', 'accessories'))
               or (include_existing and signature(row) != policy['legacyRegistry'].get(slug))}
    installed = current.keys() | set(policy.get('practiceCandidates', ())) | installed_directories
    for path in paths:
        if not path.startswith(ASSETS):
            continue
        parts = path[len(ASSETS):].split('/')
        slug = parts[0]
        if len(parts) < 2 or not SLUG.fullmatch(slug) or slug not in installed:
            continue
        # Archived source files are not activated runtime assets.
        name = parts[-1]
        if (re.search(r'(?:atlas|spritesheet|selection|preview|portrait|face)[-_.]', name)
                or parts[1].startswith('dino-run-v')
                or re.fullmatch(r'character_manifest_v4(?:-v[0-9.]+)?\.json', name)):
            targets.add(slug)
    return targets


def checked_path(root, relative):
    if not isinstance(relative, str) or not relative or Path(relative).is_absolute():
        raise ValueError('expected a relative path')
    result = (root / relative).resolve()
    if not result.is_relative_to(root.resolve()) or not result.is_file():
        raise ValueError(f'missing or unsafe evidence path: {relative}')
    return result


def check_acceptance(root, record, policy, profiles):
    if record.get('status') != 'accepted' or record.get('reference') != policy['reference']:
        raise ValueError('production acceptance or pinned reference missing')
    if not SHA.fullmatch(record.get('sourceCommit', '')) or not RELEASE.fullmatch(record.get('releaseId', '')):
        raise ValueError('exact reviewed sourceCommit and releaseId required')
    if record.get('profiles') != profiles:
        raise ValueError('acceptance hashes differ from the reviewed seal')
    gates = record.get('gates', {})
    for gate in policy['requiredAcceptance']:
        item = gates.get(gate, {})
        if item.get('status') != 'PASS' or not isinstance(item.get('reviewer'), str) or not item['reviewer'].strip():
            raise ValueError(f'{gate}: named reviewer and PASS evidence required')
        if item.get('releaseId') != record['releaseId'] or item.get('sourceCommit') != record['sourceCommit']:
            raise ValueError(f'{gate}: exact build mismatch')
        evidence = checked_path(root, item.get('evidence'))
        if not HASH.fullmatch(item.get('sha256', '')) or digest(evidence) != item['sha256']:
            raise ValueError(f'{gate}: evidence digest mismatch')
        if gate in ('androidPhysical', 'iosPhysical'):
            if item.get('physical') is not True or not all(isinstance(item.get(key), str) and item[key].strip()
                                                          for key in ('model', 'os', 'browser')):
                raise ValueError(f'{gate}: physical device model, OS and browser required')


def check_owner_activation(root, seal_path, record, policy):
    authorization = policy.get('ownerArtActivation', {}).get(record['character'])
    if authorization is None:
        return False
    path = checked_path(root, authorization['record'])
    if digest(path) != authorization['sha256']:
        raise ValueError('owner art activation record digest mismatch')
    approval = read_json(path)
    if (approval['character'] != record['character'] or approval['artRevision'] != record['artRevision']
            or approval['reviewSealSha256'] != digest(seal_path) or approval['scope'] != 'visual-pack-all-modes'
            or approval['status'] != 'owner-authorized' or not approval['owner'].strip()
            or set(approval['outstandingEvidence']) != {'independentArt', 'androidPhysical', 'iosPhysical', 'sceneMotion'}):
        raise ValueError('owner authorization must match the exact reviewed pack and outstanding art checks')
    if record.get('status') != 'practice-candidate':
        raise ValueError('owner authorization requires the sealed structural review record')
    verified = {}
    for kind in ('browser', 'loadingBudget'):
        evidence = approval['evidence'][kind]
        report_path = checked_path(root, evidence['path'])
        if digest(report_path) != evidence['sha256']:
            raise ValueError(f'{kind}: owner authorization evidence digest mismatch')
        verified[kind] = read_json(report_path)
    browser, budget = verified['browser'], verified['loadingBudget']
    if (browser.get('status') != 'passed' or browser.get('character') != record['character']
            or browser.get('candidateRevision') != record['artRevision']
            or browser.get('sourceCommit') != approval['sourceCommit'] or browser.get('releaseId') != approval['releaseId']):
        raise ValueError('matching browser gameplay evidence required')
    viewports = {view['width']: view for view in browser['viewports']}
    if (set(viewports) != {390, 1440}
            or any(len(set(view['games'])) != 8 or not view['selectedViaUi'] or view['failures'] for view in viewports.values())
            or viewports[390]['offlineRunner']['textureRevision'] != record['profiles']['runner']['imageSha256']
            or viewports[390]['offlineWorld']['variant'] != 'runtime'):
        raise ValueError('game matrix and offline Negar evidence required')
    samples = budget['candidate']
    if (budget.get('status') != 'passed' or {sample['profile'] for sample in samples} != {'phone', 'desktop'}
            or any(sample['slug'] != record['character'] or sample['passed'] is not True
                   or not 0 < sample['durationMs'] <= 3000 for sample in samples)):
        raise ValueError('Negar requires phone and desktop results within the three-second budget')
    return True


def check_world_locomotion(atlas, report, policy, contract):
    standard = policy['worldLocomotion']
    reference = policy['practiceGoldenReference']
    if (standard['reference'], standard['revision']) != (reference['character'], reference['revision']):
        raise ValueError('world movement reference mismatch')
    if standard.get('runnerReference') != policy['archivedDirectionalReference']['revision']:
        raise ValueError('16.9 Runner reference mismatch')
    if atlas.get('motion', {}).get('phaseAwareGaitTransitions') is not True:
        raise ValueError('gait changes must start from the displayed stride')
    for gait in standard['gaits']:
        clip = atlas['animations'][gait]
        if clip.get('contactFrames') != standard['contacts'] or clip.get('loop') is not True:
            raise ValueError(f'{gait}: looping gait with alternating support required')
        for direction in contract['world']['directions']:
            row = report['frames'][gait][direction]
            if row['exposures'] != standard['exposures'] or row['distinct'] != standard['distinctDecodedPoses']:
                raise ValueError(f'{gait}/{direction}: expected 32 distinct world poses')


def check_sprite_timing(atlas, baseline):
    for group in ('animations', 'sideViewAnimations', 'arenaAnimations'):
        for name, reference in baseline.get(group, {}).items():
            clip = atlas.get(group, {}).get(name, {})
            for field in ('fps', 'loop', 'cycleCount', 'contactFrames', 'frameDurations'):
                if clip.get(field) != reference.get(field):
                    raise ValueError(f'{group}/{name}: Helia timing mismatch for {field}')
            for direction, frames in reference['framesByDirection'].items():
                if len(clip.get('framesByDirection', {}).get(direction, [])) != len(frames):
                    raise ValueError(f'{group}/{name}/{direction}: Helia exposure count mismatch')
                if clip['framesByDirection'][direction] != frames:
                    raise ValueError(f'{group}/{name}/{direction}: Helia exposure order mismatch')
            if clip.get('frames') != reference.get('frames'):
                raise ValueError(f'{group}/{name}: Helia default exposure order mismatch')


def validate(root, slug, row, policy, contract, pack_directory='', *, new_motion=False, decision=None):
    pack = root / 'public/assets/characters' / slug / pack_directory
    manifests = pack / 'manifests'
    manifest_path = manifests / 'character_manifest_v4-v16.json'
    if row:
        if row.get('animationContract') != contract['id'] or row.get('packVersion') != 16:
            raise ValueError('new/rebuilt active registration must declare the RC1-derived V16 contract')
        if not isinstance(row.get('assetManifest'), str):
            raise ValueError('active registration must specify its asset manifest')
        manifest_path = checked_path(root / 'public', row['assetManifest'])
        if not manifest_path.is_relative_to(manifests.resolve()):
            raise ValueError('asset manifest must belong to this character')
    manifest = read_json(manifest_path)
    revision = manifest.get('art_revision')
    if (manifest.get('character_key') != slug or manifest.get('pack_version') != 16
            or manifest.get('animation_contract') != contract['id']
            or not isinstance(revision, str) or not re.fullmatch(r'16\.[0-9]+(?:-[a-z0-9.-]+)?', revision)
            or (row and row.get('artRevision') != revision)):
        raise ValueError('character manifest, revision, contract or active registry mismatch')
    seal_path = root / policy['acceptanceDirectory'] / f'{slug}.json'
    record = read_json(seal_path)
    if (record.get('character') != slug or record.get('artRevision') != revision
            or record.get('contract') != contract['id'] or record.get('reference') != policy['reference']):
        raise ValueError('missing or mismatched RC1-derived review seal')
    identity = record.get('identity', {})
    if not isinstance(identity, dict) or set(identity) != {'masterFace', 'turnaround', 'poseProvenance'}:
        raise ValueError('target-owned Master Face, turnaround and pose provenance evidence required')
    for name, item in identity.items():
        if not isinstance(item, dict) or set(item) != {'path', 'sha256'}:
            raise ValueError(f'{name}: path and sha256 required')
        file = checked_path(root, item['path'])
        if not HASH.fullmatch(item['sha256']) or digest(file) != item['sha256']:
            raise ValueError(f'{name}: identity or provenance hash mismatch')
        if slug not in file.relative_to(root.resolve()).as_posix().split('/') and slug not in file.name:
            # Source directories may encode the slug with a revision suffix.
            if not any(part.startswith(slug + '-') for part in file.relative_to(root.resolve()).parts):
                raise ValueError(f'{name}: evidence must belong to the target character')
    profiles = record.get('profiles', {})
    if set(profiles) != set(policy['requiredProfiles']):
        raise ValueError('exact seven-profile seal required')
    if new_motion:
        verify_sheet(root, slug, policy, decision, record, pack)
        subjects = read_standard(root)['subjects']
        classic = root / 'public/assets/classic' / slug / '17.0'
        has_classic = classic.is_dir() or (root.parent / 'playable/assets/classic' / slug / '17.0').is_dir()
        if has_classic and slug not in subjects:
            check_textures(classic, subjects, slug)
        anchors = subjects.get(slug, {}).get('worldAnchorSha256')
        reference = root.parent / 'playable/assets/characters/helia'
        world_reference = read_json(atlas_path(reference, 'helia', 16, 'lite'))
        runner_reference = read_json(atlas_path(reference, 'helia', 16, 'runner'))
    audited = {}
    for profile, seal in profiles.items():
        if set(seal) != {'atlasSha256', 'imageSha256'} or not all(HASH.fullmatch(v) for v in seal.values()):
            raise ValueError(f'{profile}: invalid seal')
        result = audit_atlas(atlas_path(pack, slug, 16, profile), contract, slug, revision, profile, seal)
        audited[profile] = result
        if result['status'] != 'PASS':
            raise ValueError(f'{profile}: {result["issues"][:5]}')
        if new_motion:
            atlas = read_json(atlas_path(pack, slug, 16, profile))
            check_sprite_timing(atlas, runner_reference if profile == 'runner' else world_reference)
            if profile != 'runner':
                check_world_locomotion(atlas, result, policy, contract)
                if has_classic and slug != 'helia':
                    profile_anchors = anchor_signature(atlas)
                    if anchors is not None and anchors != profile_anchors:
                        raise ValueError(f'{slug}/{profile}: incompatible subject anchors')
                    anchors = profile_anchors
    if row or manifest.get('activation', {}).get('enabled') is True:
        if row and check_owner_activation(root, seal_path, record, policy):
            if manifest.get('activation') != {'enabled': True, 'scope': 'all-modes', 'basis': 'owner-authorized-art-release'}:
                raise ValueError(f'{slug}: missing explicit owner activation on the visual manifest')
            print(f'{slug}: verified seven-profile structural gate; exact pack authorized by owner')
            return 'owner-authorized'
        check_acceptance(root, record, policy, profiles)
        scene_path = checked_path(root, record['gates']['sceneMotion']['evidence'])
        validate_scene_evidence(read_json(scene_path), record['sourceCommit'], record['releaseId'], audited)
    elif manifest.get('activation', {}).get('enabled') is not False:
        raise ValueError('inactive review manifest must explicitly disable activation')
    print(f'{slug}: verified seven-profile structural gate; active={bool(row)}')


def review_paths(playable, paths, deleted):
    if not deleted:
        return paths
    roster = {row['slug'] for row in read_json(playable / 'characters.json')['data']}
    manifest = read_json(playable / 'assets/characters/character-manifest-v4.json')
    if not roster or roster != {row['slug'] for row in manifest['characters']}:
        raise ValueError('published character manifests disagree during removal')
    retired = set()
    for path in deleted:
        for surface in SURFACES:
            prefix = f'playable/assets/{surface}/'
            if not path.startswith(prefix):
                continue
            slug, _, asset = path[len(prefix):].partition('/')
            if (asset and SLUG.fullmatch(slug) and slug not in roster
                    and all(not (playable / 'assets' / folder / slug).exists() for folder in SURFACES)):
                retired.add(path)
    return [path for path in paths if path not in retired]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--base', required=True)
    args = parser.parse_args()
    if not SHA.fullmatch(args.base):
        parser.error('trusted full base SHA required')
    policy, contract = read_json(POLICY_PATH), read_json(CONTRACT_PATH)
    decision = verify_approved(ROOT, policy)
    verify_pair(ROOT)
    if (policy['reference']['contract'] != contract['id']
            or set(policy['requiredProfiles']) != set(contract['geometry']['profileCells'])
            or contract['world']['directions'] != list(HEADINGS)
            or policy['sheetWorkflow']['reviewDirectory'] != REVIEWS.as_posix()):
        raise ValueError('policy and contract mismatch')
    current = registrations(read_json(MOTION_PATH), read_json(ART_REGISTRATIONS_PATH))
    old_art_file = f'{args.base}:{ART_REGISTRATIONS_PATH.relative_to(ROOT.parent).as_posix()}'
    old_art_exists = subprocess.run(['git', '-C', str(ROOT.parent), 'cat-file', '-e', old_art_file],
                                    capture_output=True, check=False).returncode == 0
    old_art = json.loads(git('show', old_art_file)) if old_art_exists else None
    previous = registrations(json.loads(git('show', f'{args.base}:demian/resources/game/character-motion.json')), old_art)
    paths = git('diff', '--name-only', '--no-renames', '-z', args.base, 'HEAD', '--').decode().split('\0')
    installed_directories = {path.name for path in (ROOT.parent / ASSETS).iterdir() if path.is_dir()}
    targets = affected(current, previous, paths, policy, installed_directories)
    changed = affected(current, previous, paths, policy, installed_directories, include_existing=False)
    deleted = set(git('diff', '--name-only', '--no-renames', '--diff-filter=D', '-z', args.base, 'HEAD',
                      '--', 'playable/assets/').decode().split('\0')) - {''}
    reviewed = review_paths(ROOT.parent / 'playable', paths, deleted)
    reviews = changed | sheet_targets(ROOT, reviewed, current.keys() | installed_directories)
    for slug in sorted(targets | reviews):
        if not SLUG.fullmatch(slug):
            raise ValueError('invalid sheet review slug')
        row = current.get(slug)
        legacy_practice = (slug in policy.get('practiceCandidates', ()) and row is not None
                           and slug in previous and signature(row) == signature(previous[slug])
                           and signature(row) == policy['legacyRegistry'].get(slug))
        pack_directory = ''
        if legacy_practice:
            definition = read_json(ROOT / 'resources/game' / f'{slug}-practice.json')
            pack_directory = definition.get('packDirectory', '')
            if pack_directory not in ('', 'practice-v16'):
                raise ValueError(f'{slug}: invalid Practice pack directory')
            prefix = f'{ASSETS}{slug}/'
            changed_legacy = [path for path in paths if path.startswith(prefix)
                              and not (path.startswith(prefix + pack_directory + '/') if pack_directory
                                       else re.search(r'(?:[-_]v16(?:[-.]|$)|/dino-run-v16/)', path))]
            if changed_legacy:
                raise ValueError(f'{slug}: Practice rebuild changed the legacy source pack: {changed_legacy}')
        validate(ROOT, slug, None if legacy_practice else row, policy, contract, pack_directory,
                 new_motion=slug in reviews, decision=decision)
    print(f'Helia {decision["version"]} owner reference and {policy["spriteReference"]["version"]} sprite standard verified, '
          f'{len(reviews)} sheet reviews, '
          f'{len(targets | reviews)} structural checks. Existing packs receive no new approvals.')


if __name__ == '__main__':
    main()
