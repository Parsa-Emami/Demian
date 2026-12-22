import json
import sys
from contextlib import redirect_stdout

from approved_helia import verify_approved
from audit_playable_human_animation import digest, read_json
from enforce_character_generation import (
    ART_REGISTRATIONS_PATH, CONTRACT_PATH, MOTION_PATH, POLICY_PATH, ROOT, checked_path, registrations, signature, validate,
)


def audit_roster():
    policy, contract = read_json(POLICY_PATH), read_json(CONTRACT_PATH)
    approved = verify_approved(ROOT, policy)
    active = registrations(read_json(MOTION_PATH), read_json(ART_REGISTRATIONS_PATH))
    roster = []
    for slug in dict.fromkeys([*active, *policy['practiceCandidates']]):
        registration = active.get(slug)
        legacy = policy['legacyRegistry'].get(slug)
        record = ROOT / policy['acceptanceDirectory'] / f'{slug}.json'
        if record.is_file() and (not registration or signature(registration) != legacy):
            candidate = read_json(record)
            with redirect_stdout(sys.stderr):
                authorization = validate(ROOT, slug, registration, policy, contract)
            roster.append({'slug': slug, 'revision': candidate['artRevision'],
                           'status': authorization or ('production-accepted' if registration else 'practice-structural-pass'),
                           'reviewSeal': record.relative_to(ROOT).as_posix(), 'reviewSealSha256': digest(record)})
        elif registration and signature(registration) == legacy:
            identity = checked_path(ROOT / 'public', legacy['identityContract'])
            roster.append({'slug': slug, 'installedPack': registration['packVersion'], 'status': 'legacy-installed',
                           'identity': identity.relative_to(ROOT).as_posix(), 'identitySha256': digest(identity)})
        else:
            roster.append({'slug': slug, 'status': 'review-seal-pending'})
        if slug == approved['character']:
            item = roster[-1]
            item['installedStatus'] = item['status']
            item.update(status='owner-approved-reference', version=approved['version'],
                        releaseId=approved['releaseId'], sourceCommit=approved['sourceCommit'])
    return {'reference': policy['reference'], 'approvedCharacterReference': policy['approvedCharacterReference'],
            'roster': roster}


if __name__ == '__main__':
    print(json.dumps(audit_roster(), indent=2, ensure_ascii=False))
