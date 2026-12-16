import argparse
from pathlib import Path

from audit_playable_human_animation import CONTRACT, ROOT, digest, read_json
from check_helia_reference import GOLDEN, POLICY, PROFILES, same
from check_helia_v1611 import SEAL as PREVIOUS_SEAL
from helia_v1612_motion import SHEET
from check_helia_v1610 import verify_motion as verify_profile, verify_site as verify_pack

REVISION = '16.12'
SEAL = GOLDEN.with_name('helia-v1612.json')


def verify_motion(root, profile, expected):
    verify_profile(root, profile, expected, revision=REVISION)


def reference():
    record = read_json(SEAL)
    same(read_json(POLICY)['previousPracticeReference'], dict(character='helia', revision=REVISION,
         contract=read_json(CONTRACT)['id'], seal=SEAL.relative_to(ROOT).as_posix()), 'Practice policy')
    same(record['revision'], REVISION, 'Practice revision')
    same(record['artRevision'], REVISION, 'Practice art revision')
    same(record['character'], 'helia', 'Practice character')
    same(record['contractSha256'], digest(CONTRACT), 'motion contract')
    same(record['baselineSha256'], digest(GOLDEN), 'historical RC1')
    same(record['previousSha256'], digest(PREVIOUS_SEAL), '16.11 motion source')
    same(set(record['profiles']), set(PROFILES), 'profile coverage')
    same(record['profiles']['runner'], read_json(PREVIOUS_SEAL)['profiles']['runner'], 'Dino Run')
    same(record['referenceSha256'], digest(SHEET), 'Helia character sheet')
    return record


def verify_site(site):
    verify_pack(site, record=reference(), revision=REVISION)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--site', required=True, type=Path)
    verify_site(parser.parse_args().site)
