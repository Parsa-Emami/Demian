import argparse
import json
import os
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image

from analyze_helia_render_trace import analyze
from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, digest, logical_frame, read_json
from check_helia_reference import GOLDEN, MANIFEST, POLICY, PROFILES, same
from enforce_character_generation import validate
from generate_helia_review_packet import generate

PAIR = ('rez', 'zohre')
GAMES = {'open-world', 'dino-run', 'after-hours', 'cafe-rush', 'cafe-critters', 'coffee-crash', 'cafe-drift', 'boss-arena'}
BOARDS = {
    'rez': '2b04fafb29ce7ea34c87a94a3fe3e91841a25ff3d4c1d2e1c851f5452cbbd5f5',
    'zohre': '1c1238652d7dc7e10256818206f5da31881c91199403cdd60a4c97bff595cd91',
}


def save(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + '\n', encoding='utf-8')


def compare_routes(actual, reference, label):
    def timing(clip):
        return {key: value for key, value in clip.items()
                if key not in ('frames', 'framesByDirection', 'sharedFrameSource')}

    same(set(actual), set(reference), label + ' clips')
    routes = 0
    for name, template in reference.items():
        clip = actual[name]
        key = label + '/' + name
        same(timing(clip), timing(template), key + ' timing')
        same(set(clip['framesByDirection']), set(template['framesByDirection']), key + ' headings')
        for direction, frames in template['framesByDirection'].items():
            same(len(clip['framesByDirection'][direction]), len(frames), key + '/' + direction)
            routes += 1
        defaults = [d for d, seq in template['framesByDirection'].items() if seq == template['frames']]
        if defaults:
            same(clip['frames'], clip['framesByDirection'][defaults[0]], key + ' default route')
    return routes


def pixels(path, atlas):
    cell = atlas['meta']['frameSize']['w']
    ground = round(cell * atlas['pivot']['y'])
    with Image.open(path.with_name(atlas['meta']['image'])) as raw:
        sheet = raw.convert('RGBA')
    partial = sum(sheet.getchannel('A').histogram()[1:-1])
    heights, offsets = [], []
    for name, clip in atlas['animations'].items():
        for route in clip['framesByDirection'].values():
            for i in ([0] if name == 'idle' else clip.get('contactFrames', [])):
                box = logical_frame(sheet, atlas['frames'][route[i]], cell).getbbox()
                if name == 'idle':
                    heights.append(box[3] - box[1])
                else:
                    offsets.append(box[3] - ground)
    return dict(partialAlphaPx=partial, idleHeightPx=[min(heights), max(heights)], contactSamples=len(offsets),
                contactDeltaPx=[min(offsets), max(offsets)])


def shipped(site, path, slug, seals):
    release = read_json(site / 'release-version.json')
    registry = read_json(site / 'assets/characters/character-manifest-v4.json')
    rows = [r for r in registry['characters'] if r['slug'] == slug]
    same(len(rows), 1, slug + ' occurrence')
    base = site / path.relative_to(ROOT / 'public')
    same(rows[0]['manifest'], (base / MANIFEST).relative_to(site / 'assets/characters').as_posix(), slug + ' registry')
    manifest = read_json(path / MANIFEST)
    revision = manifest['art_revision']
    same(rows[0]['art_revision'], revision, slug + ' roster revision')
    same(release['characterRevisions'][slug], revision, slug + ' release revision')
    del manifest['runtime']['atlas_targets']['desktop']
    same(read_json(base / MANIFEST), manifest, slug + ' exported manifest')
    for file in (f'{slug}-preview-v16.png', f'{slug}-selection-v16.png', 'manifests/' + manifest['identity_contract']):
        same(digest(base / file), digest(path / file), file)
    profiles = {}
    for profile, seal in seals.items():
        atlas = atlas_path(base, slug, 16, profile)
        if profile == 'desktop':
            same(atlas.exists(), False, slug + ' unshipped desktop')
            continue
        same(digest(atlas), seal['atlasSha256'], str(atlas))
        image = atlas.with_name(read_json(atlas)['meta']['image'])
        same(digest(image), seal['imageSha256'], str(image))
        profiles[profile] = seal
    return dict(character=slug, releaseId=release['releaseId'], sourceCommit=release['sourceCommit'],
                artRevision=revision, shippedAtlases=profiles)


def audit(pack, slug, out, site=None, sheets=False):
    golden, contract = read_json(GOLDEN), read_json(CONTRACT)
    config = read_json(ROOT / f'resources/game/{slug}-practice.json')
    directory = config.get('packDirectory', '')
    base = ROOT / 'public/assets/characters' / slug / directory
    seal = read_json(ROOT / f'docs/character-standards/acceptance/{slug}.json')
    same(config['slug'], slug, slug + ' registration')
    same(seal['status'], 'practice-candidate', slug + ' status')
    same(config['artRevision'], seal['artRevision'], slug + ' revision')
    validate(ROOT, slug, None, read_json(POLICY), contract, directory)
    provenance = ROOT / seal['identity']['poseProvenance']['path']
    layout = read_json(provenance)
    same(layout['referenceSha256'], BOARDS[slug], slug + ' concept board')
    same(layout['character'], slug, 'layout')
    for file, sha in layout['master'].items():
        same(digest(provenance.parent / file), sha, file)
    for sheet in layout['sheets'].values():
        same(digest(provenance.parent / sheet['file']), sheet['sha256'], sheet['file'])
    identity = read_json(base / f'manifests/{slug}_identity_contract_v16.json')
    same(identity, dict(character_key=slug, art_revision=config['artRevision'], identity=layout['identity'],
                        reference_sha256=BOARDS[slug], master_face_sha256=seal['identity']['masterFace']['sha256'],
                        turnaround_sha256=seal['identity']['turnaround']['sha256'],
                        provenance=seal['identity']['poseProvenance']['path']), slug + ' identity')
    out.mkdir(parents=True, exist_ok=True)
    geometry = out / 'geometry.json'
    subprocess.run(['node', 'tools/qa/helia_motion.mjs', str(base), slug, str(geometry.resolve())],
                   cwd=ROOT, check=True)
    report = read_json(geometry)
    report['sourcePoses'] = sum(s['sourcePoseCount'] for s in layout['sheets'].values())
    for profile in PROFILES:
        target = atlas_path(base, slug, 16, profile)
        helia = atlas_path(pack, 'helia', 16, profile)
        expected = golden['profiles'][profile]['atlasSha256']
        same(digest(helia), expected, 'golden ' + profile)
        same(layout['motionReferenceAtlases'][profile], expected, 'source ' + profile)
        a, h = read_json(target), read_json(helia)
        same(digest(helia.with_name(h['meta']['image'])), golden['profiles'][profile]['imageSha256'], profile)
        same(a['meta']['referenceSha256'], BOARDS[slug], 'atlas ' + slug)
        same(a['meta']['sourceKeyPoseCount'], report['sourcePoses'], 'source poses')
        for section in ('pivot', 'display', 'render', 'motion', 'movement', 'fallbacks'):
            same(a.get(section), h.get(section), profile + '/' + section)
        row = report['profiles'][profile]
        same(compare_routes(a['animations'], h['animations'], profile), row['routes'], profile)
        row['sideRoutes'] = compare_routes(a.get('sideViewAnimations', {}), h.get('sideViewAnimations', {}), profile)
        row['pixels'] = pixels(target, a)
        row['helia'] = pixels(helia, h)
        same(row['pixels']['partialAlphaPx'], 0, profile + ' candidate alpha')
        same(row['pixels']['contactSamples'], row['helia']['contactSamples'], 'contacts')
        same(row['pixels']['contactDeltaPx'], [0, 0], profile + ' marked ground contacts')
    report['external'] = dict(independentArt='NOT_TESTED', android='NOT_TESTED', iphone='NOT_TESTED',
                              footSliding='BLOCKED_LANDMARK_REVIEW')
    if site:
        stamp = shipped(site, base, slug, seal['profiles'])
        report['build'] = stamp
        if sheets:
            generate(base, site, out / 'art-review', stamp=stamp, seals=seal['profiles'])
    save(out / 'technical.json', report)
    return report


def check_pair(pack, out=None, site=None, sheets=False):
    with TemporaryDirectory() as tmp:
        return {slug: audit(pack, slug, (out or Path(tmp)) / slug, site, sheets) for slug in PAIR}


def probes(report, stamp):
    for key in ('character', 'releaseId', 'sourceCommit'):
        same(report[key], stamp[key], 'browser ' + key)
    same(report['candidateRevision'], stamp['artRevision'], 'browser revision')
    same(report['status'], 'passed', 'browser checks')
    same(report['physicalPhoneMeasured'], False, 'emulated devices')
    same([(row['width'], row['height']) for row in report['viewports']],
         [(390, 844), (1440, 900)], 'viewports')
    results = []
    for row in report['viewports']:
        same(set(row['games']), GAMES, 'entry points')
        same(len(row['games']), len(GAMES), 'entry count')
        same(row['errors'], [], 'console errors')
        same(row['failures'], [], 'missing assets')
        for field in ('selectedViaUi', 'previewLoaded', 'selectionSurvivesReload', 'birdCleared'):
            same(row[field], True, field)
        if row['width'] == 390:
            same(row['offlineWorld']['slug'], stamp['character'], 'offline world')
            same(row['offlineRunner']['slug'], stamp['character'], 'offline runner')
        for game, draw in row['renderedAtlases'].items():
            same(draw['slug'], stamp['character'], game + ' actor')
            same(draw['artRevision'], stamp['artRevision'], game + ' art')
        same(set(row['renderedAtlases']), GAMES - {'cafe-critters', 'coffee-crash', 'cafe-drift'}, 'draws')
        same(set(row['renderedPortraits']), {'cafe-critters', 'coffee-crash', 'cafe-drift'}, 'portraits')
        results.append({k: row[k] for k in ('arenaProbe', 'runnerProbe', 'worldPhysics')})
    same(results[0], results[1], 'phone/desktop fixed-step parity')
    return results[0]


def check_browser(pack, site, out, reports, annotations=None):
    ref = read_json(site / 'helia-final-review.json')
    ref['character'] = 'helia'
    comparison = None
    for slug in ('helia', *PAIR):
        path = out / slug
        stamp = ref if slug == 'helia' else reports[slug]['build']
        same(stamp['releaseId'], ref['releaseId'], slug + ' shared release')
        same(stamp['sourceCommit'], ref['sourceCommit'], slug + ' shared commit')
        result = probes(read_json(path / f'{slug}-browser-checks.json'), stamp)
        if comparison is None:
            comparison = result
        same(result, comparison, slug + ' physics, collision and balance')
        trace = read_json(path / f'{slug}-render-trace.json')
        labels = read_json(annotations / f'{slug}.json') if annotations and (annotations / f'{slug}.json').exists() else None
        base = pack
        if slug != 'helia':
            config = read_json(ROOT / f'resources/game/{slug}-practice.json')
            base = ROOT / 'public/assets/characters' / slug / config.get('packDirectory', '')
        scene = analyze(trace, stamp, base, labels, seals=stamp['shippedAtlases'])
        same({(r['game'], r['viewport'][0]) for r in scene['batches'] if r['samples']},
             {(game, width) for game in ('open-world', 'dino-run') for width in (390, 1440)}, 'trace coverage')
        if any(batch['truncated'] for batch in scene['batches']):
            raise ValueError(f'{slug}: truncated Canvas evidence')
        save(path / 'scene.json', dict(character=slug, **scene))
        save(path / 'balance.json', dict(character=slug, sourceCommit=stamp['sourceCommit'],
             releaseId=stamp['releaseId'], artRevision=stamp['artRevision'], arenaSeed=42,
             runnerSeed=271, **result))
        print(slug, '8 games, 2 viewports, fixed-step parity PASS, Canvas samples', scene['actualDrawSamples'],
              scene['transformStatus'], scene['footSlidingStatus'])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--reference', type=Path, required=True)
    parser.add_argument('--site', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--annotations', type=Path)
    parser.add_argument('--reuse-browser', action='store_true')
    args = parser.parse_args()
    site, out = args.site.resolve(), args.out.resolve()
    commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    same(read_json(site / 'release-version.json')['sourceCommit'], commit, 'site commit')
    reports = check_pair(args.reference, out, site, True)
    if not args.reuse_browser:
        for slug in ('helia', *PAIR):
            path = out / slug
            env = dict(os.environ, DEMIAN_QA_CQA02='true', DEMIAN_QA_SITE=str(site),
                       DEMIAN_QA_REPORT_DIR=str(path), DEMIAN_QA_SCREENSHOT_DIR=str(path / 'screens'))
            subprocess.run(['node', 'tools/check_character_v15.mjs', slug], cwd=ROOT, env=env, check=True)
    check_browser(args.reference, site, out, reports, args.annotations)


if __name__ == '__main__':
    main()
