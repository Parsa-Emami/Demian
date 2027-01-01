"""Check the isolated Helia RC1 export and the two current Classic Practice packs."""
import argparse
import json
from pathlib import Path

from approved_helia import verify_approved
from audit_playable_human_animation import CONTRACT, ROOT, atlas_path, digest, read_json
from check_helia_reference import POLICY, PROFILES, same, verify
from classic_pair_standard import verify_pair
from enforce_character_generation import validate
from validate_character_inventory import validate_inventory


def practice_profiles(slug, seal):
    base = ROOT.parent / 'playable/assets/characters' / slug
    manifest = read_json(base / 'manifests/character_manifest_v4-v16.json')
    same(manifest['character_key'], slug, 'pack identity')
    same(manifest['art_revision'], seal['artRevision'], slug + ' Practice revision')
    result = {}
    for profile in PROFILES:
        atlas = atlas_path(base, slug, 16, profile)
        if profile == 'desktop':
            same(atlas.exists(), False, slug + ' unshipped desktop')
            continue
        expected = seal['profiles'][profile]
        same(digest(atlas), expected['atlasSha256'], str(atlas))
        image = atlas.with_name(read_json(atlas)['meta']['image'])
        same(digest(image), expected['imageSha256'], str(image))
        result[profile] = expected
    return {'artRevision': seal['artRevision'], 'shippedAtlases': result}


def audit_practice():
    validate_inventory(ROOT)
    policy = read_json(POLICY)
    decision = verify_approved(ROOT, policy)
    subjects = verify_pair(ROOT)
    validate(ROOT, 'hannaneh', None, policy, read_json(CONTRACT), new_motion=True, decision=decision)
    seals = {'helia': decision['files']['motion']['path'], 'hannaneh': policy['acceptanceDirectory'] + '/hannaneh.json'}
    return {slug: practice_profiles(slug, read_json(ROOT / seals[slug])) for slug in subjects}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--reference', type=Path, required=True)
    parser.add_argument('--site', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    verify(args.reference.resolve(), args.site.resolve())
    stamp = read_json(args.site / 'helia-final-review.json')
    report = {'heliaReview': stamp, 'classicPractice': audit_practice(), 'productionAuthorization': False}
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / 'technical.json').write_text(json.dumps(report, indent=2) + '\n')
    print('Verified Helia RC1 and the shipped Helia and Hannaneh Practice profiles.')


if __name__ == '__main__':
    main()
