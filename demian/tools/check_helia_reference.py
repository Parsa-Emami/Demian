import argparse
import hashlib
import math
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image

from audit_playable_human_animation import (
    CONTRACT, ROOT, atlas_path, audit_atlas, digest, frame_fingerprint, logical_frame, read_json,
)

DOCS = ROOT / 'docs/character-standards/cqa-01'
GOLDEN = DOCS / 'helia-rc1.json'
POLICY = ROOT / 'resources/game/character-generation-policy-v1.json'
SOURCE = ROOT / 'sources/helia-v16-rebuild'
INSTALLED = ROOT / 'public/assets/characters/helia'
PRACTICE = ROOT.parent / 'playable/assets/characters/helia'
MANIFEST = 'manifests/character_manifest_v4-v16.json'
REVISION = '16.6-final-rc1'
PROFILES = ('lite', 'compact', 'runtime', 'mobile', 'desktop', 'detail', 'runner')


def same(actual, expected, label):
    if type(actual) is not type(expected) or actual != expected:
        raise ValueError(f'{label}: expected {str(expected)[:140]}, got {str(actual)[:140]}')


def inventory(base):
    result = {}
    for path in sorted(base.rglob('*')):
        if path.is_symlink():
            raise ValueError(f'{path}: symlinks are not reference files')
        if path.is_file():
            result[path.relative_to(base).as_posix()] = digest(path)
    return result


def check_files(base, expected):
    actual = inventory(base)
    for name in sorted(set(expected) | set(actual)):
        same(actual.get(name), expected.get(name), str(base / name))


def check_atlases(base, count):
    paths = [*base.glob('helia-atlas-*.json'), *base.glob('dino-run-*/atlas.json')]
    same(len(paths), count, f'{base} atlas count')
    for path in paths:
        atlas = read_json(path)
        meta = atlas['meta']
        image = path.with_name(meta['image'])
        same(digest(image), meta['imageRevision'], f'{image} revision')
        with Image.open(image) as source:
            same(meta['size'], {'w': source.width, 'h': source.height}, f'{path} dimensions')
            sheet = source.convert('RGBA')
        for frame in atlas['frames'].values():
            logical_frame(sheet, frame, meta['frameSize']['w'])
        for group in ('animations', 'sideViewAnimations'):
            for name, clip in atlas.get(group, {}).items():
                for route in [clip.get('frames', []), *clip.get('framesByDirection', {}).values()]:
                    missing = set(route).difference(atlas['frames'])
                    if missing:
                        raise ValueError(f'{path}/{name}: missing {sorted(missing)[:3]}')


def check_inputs(golden):
    same(golden['artRevision'], REVISION, 'reference revision')
    same(golden['character'], 'helia', 'reference character')
    same(golden['contract'], 'playable-human-animation-v1', 'contract')
    same(set(golden['profiles']), set(PROFILES), 'golden profiles')
    evidence = DOCS / 'evidence/reviewed-geometry.json'
    same(digest(evidence), golden['review']['geometrySha256'], 'historical geometry SHA-256')
    review = read_json(evidence)
    for field in ('sourceCommit', 'releaseId'):
        same(review[field], golden['review'][field], f'historical {field}')
    same(review['artRevision'], REVISION, 'historical revision')
    for name in PROFILES:
        for key in ('atlasSha256', 'imageSha256'):
            same(golden['profiles'][name][key], review['profiles'][name][key], f'{name} reviewed {key}')
    same(digest(CONTRACT), golden['contractSha256'], 'animation contract SHA-256')
    policy = read_json(POLICY)
    same(policy['reference'], dict(character='helia', revision=REVISION, contract=golden['contract'],
                                   commit=golden['policyCommit']), 'generation policy reference')
    same(set(policy['requiredProfiles']), set(PROFILES), 'required profiles')
    for key, base in [('sources', SOURCE), ('installed', INSTALLED)]:
        check_files(base, golden['inventory'][key])
    for base, count in [(INSTALLED, 14), (SOURCE / 'runtime', 7), (PRACTICE, 12)]:
        check_atlases(base, count)
    practice = read_json(DOCS / 'helia-v1612.json')
    same(practice['revision'], '16.12', 'Practice reference')
    check_files(PRACTICE, practice['practice'])
    same(read_json(PRACTICE / MANIFEST)['art_revision'], practice['revision'], 'Practice art')
    same(read_json(PRACTICE.parents[2] / 'release-version.json')['characterRevisions']['helia'],
         practice['revision'], 'Practice loader revision')


def describe_clips(path, mode, contract, manifest):
    atlas = read_json(path)
    routes = contract[mode]
    expected = set(routes['minimumDistinctFrames'])
    same(set(atlas['animations']), expected, f'{mode} animations')
    same(set(manifest['clips'][mode]), expected, f'{mode} manifest')
    cell = atlas['meta']['frameSize']['w']
    with Image.open(path.with_name(atlas['meta']['image'])) as image:
        sheet = image.convert('RGBA')
    hashes = {key: frame_fingerprint(logical_frame(sheet, rect, cell)) for key, rect in atlas['frames'].items()}
    clips = {}
    for name, clip in atlas['animations'].items():
        label = f'{mode}/{name}'
        row = manifest['clips'][mode][name]
        directions = clip['framesByDirection']
        same(set(directions), set(routes['directions']), label + ' directions')
        fps = clip['fps']
        if not math.isfinite(fps) or fps <= 0:
            raise ValueError(label + ' invalid FPS')
        ordered = hashlib.sha256()
        for direction in routes['directions']:
            frames = directions[direction]
            same(len(frames), row['exposures'], label + '/' + direction)
            for frame in frames:
                ordered.update(bytes.fromhex(hashes[frame]))
        same(round(row['exposures'] * 1000 / fps, 4), row['durationMs'], label + ' duration')
        clips[name] = dict(frames=row['exposures'], fps=round(fps, 8), nominalMs=row['durationMs'],
                           loop=clip['loop'], contacts=clip.get('contactFrames', []),
                           pixelsSha256=ordered.hexdigest())
    return dict(directions=routes['directions'], motion=atlas['motion'], clips=clips)


def check_pack(pack, golden):
    check_files(pack, golden['inventory']['review'])
    contract = read_json(CONTRACT)
    manifest = read_json(pack / 'manifests/helia_animation_manifest_v16.json')
    qa = read_json(pack / 'manifests/helia_qa_status_v16.json')
    same(read_json(pack / MANIFEST)['activation']['enabled'], False, 'isolated RC1')
    same(set(qa['atlases']), set(PROFILES), 'QA profiles')
    same(qa['independent_art_review'], 'BLOCKED', 'no automatic art approval')
    same(qa['physical_device_acceptance'], 'NOT_TESTED', 'no simulated physical approval')
    for name in ('runtime', 'runner'):
        mode = 'runner' if name == 'runner' else 'world'
        clips = describe_clips(atlas_path(pack, 'helia', 16, name), mode, contract, manifest)
        expected = golden['animation'][mode]
        for key in ('directions', 'motion'):
            same(clips[key], expected[key], mode + ' ' + key)
        same(set(clips['clips']), set(expected['clips']), mode + ' clip inventory')
        for clip, values in clips['clips'].items():
            same(values, expected['clips'][clip], f'{mode}/{clip} timing or pixels')
    for profile in PROFILES:
        path = atlas_path(pack, 'helia', 16, profile)
        result = audit_atlas(path, contract, 'helia', REVISION, profile, golden['profiles'][profile])
        if result['status'] != 'PASS':
            raise ValueError(f'{profile}: {result["issues"][:3]}')
        same(result, qa['atlases'][profile], profile + ' decoded QA')
    subprocess.run(['node', 'tools/qa/helia_motion.mjs', str(pack.resolve())], cwd=ROOT, check=True)


def check_site(site, golden):
    release = read_json(site / 'release-version.json')
    stamp = read_json(site / 'helia-final-review.json')
    commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    same(stamp['sourceCommit'], commit, 'review commit')
    roster = read_json(site / 'assets/characters/character-manifest-v4.json')
    same([row['manifest'] for row in roster['characters'] if row['slug'] == 'helia'],
         ['helia/' + MANIFEST], 'unique Helia registry entry')
    same(release['sourceCommit'], commit, 'release commit')
    same(release['releaseId'], stamp['releaseId'], 'release ID')
    same(release['characterRevisions']['helia'], REVISION, 'release art')
    same(stamp['artRevision'], REVISION, 'stamp art')
    same(stamp['status'], 'preview', 'review status')
    if release['deploymentChannel'] not in ('pull-request', 'final-review'):
        raise ValueError('RC1 requires an isolated review export')
    marker = f'<meta name="demian-helia-preview" content="{REVISION}">'
    same((site / 'index.html').read_text(encoding='utf-8').count(marker), 1, 'review loader')
    base = site / 'assets/characters/helia'
    check_files(base, golden['inventory']['export'])
    check_atlases(base, 12)
    activation = read_json(base / MANIFEST)['activation']
    same(activation['scope'], 'unranked-art-review', 'activation scope')
    same(activation['enabled'], True, 'review activation')
    same(set(stamp['shippedAtlases']), set(PROFILES) - {'desktop'}, 'exported profiles')
    for profile, row in stamp['shippedAtlases'].items():
        path = atlas_path(base, 'helia', 16, profile)
        image = path.with_name(read_json(path)['meta']['image'])
        expected = dict(golden['profiles'][profile], path=path.relative_to(base).as_posix(),
                        image=image.relative_to(base).as_posix())
        same(row, expected, profile + ' release stamp')
        same(digest(path), expected['atlasSha256'], profile + ' exported atlas')
        same(digest(image), expected['imageSha256'], profile + ' exported image')
    offline = read_json(site / 'offline-packs.json')
    same(offline['release'], stamp['releaseId'], 'offline release')
    core = {row['path']: row for row in offline['core']}
    runner = {row['path']: row for game in offline['games'] if game['id'] == 'dino-run' for row in game['files']}
    for profile, files in [('lite', core), ('runner', runner)]:
        for key in ('path', 'image'):
            relative = 'assets/characters/helia/' + stamp['shippedAtlases'][profile][key]
            if relative not in files:
                raise ValueError(f'missing offline asset: {relative}')
            same(files[relative]['bytes'], (site / relative).stat().st_size, relative + ' offline bytes')
            if key == 'path':
                same(files[relative]['sha256'], golden['profiles'][profile]['atlasSha256'], relative + ' offline hash')


def verify(pack=None, site=None, *, on_verified_pack=None):
    golden = read_json(GOLDEN)
    check_inputs(golden)
    if pack is None:
        from build_helia_v166 import build as practice
        from build_helia_v166_final import build as refine
        with TemporaryDirectory() as tmp:
            base, final = Path(tmp) / 'practice', Path(tmp) / 'final'
            practice(base)
            refine(final, base)
            check_pack(final, golden)
            if on_verified_pack:
                on_verified_pack(final)
    else:
        check_pack(pack, golden)
        if on_verified_pack:
            on_verified_pack(pack)
    if site is not None:
        check_site(site, golden)
    print('CQA-01: Helia RC1 technical reference verified. Independent art and device evidence remain separate.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--pack', type=Path)
    parser.add_argument('--site', type=Path)
    args = parser.parse_args()
    verify(args.pack, args.site)
