"""Reject stale character registrations or installed packs outside the Classic pair."""

from audit_playable_human_animation import ROOT, read_json

PAIR = ('helia', 'hannaneh')


def check_roster(policy, active, installed, published):
    if (set(active) != {'helia'} or set(policy['legacyRegistry']) != {'helia'}
            or policy['practiceCandidates'] != ['hannaneh'] or 'ownerArtActivation' in policy
            or set(installed) != set(PAIR) or sorted(published) != sorted(PAIR)):
        raise ValueError('expected only Helia and Hannaneh, with separate Practice and owner records')


def validate_inventory(root):
    game = root / 'resources/game'
    policy = read_json(game / 'character-generation-policy-v1.json')
    active = [row['slug'] for row in read_json(game / 'character-motion.json')['characters']]
    practice = read_json(game / 'hannaneh-practice.json')
    if (active != ['helia'] or practice['slug'] != 'hannaneh' or practice['after'] != 'helia'
            or set(read_json(game / 'character-art-registrations.json')) - set(active)
            or {p.name for p in game.glob('*-practice.json')} != {'hannaneh-practice.json'}):
        raise ValueError('motion and Practice registrations disagree with the Classic pair')
    for site in (root / 'public', root.parent / 'playable'):
        for surface in ('classic', 'starlight', 'lobby', 'combat/directional-jump-v1', 'combat/references/v16c-1'):
            folder = site / 'assets' / surface
            for path in folder.iterdir():
                if path.is_symlink() or (path.is_dir() and path.name not in PAIR):
                    raise ValueError(f'unregistered character art: {path}')
        directory = site / 'assets/characters'
        installed = set()
        for path in directory.iterdir():
            if path.is_symlink():
                raise ValueError(f'unexpected character symlink: {path}')
            if path.is_dir():
                installed.add(path.name)
            elif path.name not in {'character-manifest-v4.json', 'master-motion-v1.json'}:
                raise ValueError(f'unexpected character file: {path}')
        for filename in ('character-manifest-v4.json', 'master-motion-v1.json'):
            rows = read_json(directory / filename)['characters']
            check_roster(policy, active, installed, [row['slug'] for row in rows])
            if filename == 'character-manifest-v4.json':
                for row in rows:
                    slug = row['slug']
                    expected = f'{slug}/manifests/character_manifest_v4-v16.json'
                    if row['pack_version'] != 16 or row['manifest'] != expected:
                        raise ValueError(f'{slug}: unexpected active pack')
                    if read_json(directory / expected)['character_key'] != slug:
                        raise ValueError(f'{slug}: wrong manifest owner')
    published = read_json(root.parent / 'playable/characters.json')['data']
    check_roster(policy, active, installed, [row['slug'] for row in published])


if __name__ == '__main__':
    validate_inventory(ROOT)
    print('Verified Helia and Hannaneh in source, installed packs and published manifests.')
