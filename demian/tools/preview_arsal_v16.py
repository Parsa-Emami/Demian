import argparse
from os import environ
from pathlib import Path
from shutil import copy2, copytree, ignore_patterns
from subprocess import run
from tempfile import TemporaryDirectory

from build_arsal_v16 import ROOT, RUNTIME, read, write


def prepare_project(workspace, *, refine_gaits=False):
    project = workspace / 'demian'
    project.mkdir()
    for filename in ('package.json', 'vite.config.js'):
        copy2(ROOT / filename, project / filename)
    for directory in ('resources', 'tools', 'public', 'docs'):
        copytree(ROOT / directory, project / directory, ignore=ignore_patterns('__pycache__', 'build'))
    (project / 'node_modules').symlink_to(ROOT / 'node_modules', target_is_directory=True)
    for slug in ('helia', 'zohre'):
        relative = Path('playable/assets/characters') / slug
        copytree(ROOT.parent / relative, workspace / relative)

    motion = project / 'resources/game/character-motion.json'
    data = read(motion)
    character = next(entry for entry in data['characters'] if entry['slug'] == 'arsal')
    if character['packVersion'] != 15:
        raise ValueError('Arsal preview requires the recorded V15 runtime baseline')
    character['packVersion'] = 16
    write(motion, data)
    contract = project / 'resources/js/game/characters/CharacterVisualContract.js'
    before = 'export const DINO_RUN_CHARACTER_SLUGS = Object.freeze([\n'
    source = contract.read_text(encoding='utf-8')
    if source.count(before) != 1:
        raise ValueError('Dino Run resolver changed since the Arsal preview was prepared')
    contract.write_text(source.replace(before, before + "    'arsal',\n"), encoding='utf-8')
    character_assets = project / 'public/assets/characters/arsal'
    copytree(RUNTIME, character_assets, dirs_exist_ok=True)
    if refine_gaits:
        from refine_arsal_v16_gaits import refine
        refine(character_assets)
    return project


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--refine-gaits', action='store_true')
    args = parser.parse_args()
    output = args.out.resolve()
    repository = ROOT.parent
    if output.is_relative_to(repository) or repository.is_relative_to(output):
        parser.error('Choose an external directory for the isolated Arsal preview')
    if output.exists() and (not output.is_dir() or any(output.iterdir())):
        parser.error('Choose a new or empty preview directory')
    run(['python3', 'tools/build_arsal_v16.py', '--verify'], cwd=ROOT, check=True)
    env = {**environ, **dict.fromkeys(('DEMIAN_ARCADE_API_URL', 'DEMIAN_PUBLIC_ORIGIN',
                                     'DEMIAN_PAGES_CUSTOM_DOMAIN', 'DEMIAN_REQUIRE_COMPAT_ARCHIVE'), '')}
    with TemporaryDirectory(prefix='demian-arsal-art-') as path:
        project = prepare_project(Path(path), refine_gaits=args.refine_gaits)
        run(['npm', 'run', 'build'], cwd=project, check=True, env=env)
        run(['node', 'tools/export_static.mjs', f'--out={output}'], cwd=project, check=True, env=env)


if __name__ == '__main__':
    main()
