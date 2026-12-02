import argparse
from pathlib import Path
from shutil import copy2, copytree
from subprocess import run
from tempfile import TemporaryDirectory

from build_helia_v16_rebuild import ART, ROOT, RUNTIME, REVISION, digest, read


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    output = args.out.resolve()
    repo = ROOT.parent
    if output.is_relative_to(repo) or repo.is_relative_to(output):
        parser.error('Choose an output outside the checkout for the candidate preview')
    if not (ROOT / 'public/build/manifest.json').is_file():
        parser.error('Run npm run build in demian before exporting the preview')
    descriptor = read(ART / 'candidate.json')
    if descriptor['active'] or descriptor['artRevision'] != REVISION:
        raise ValueError('Expected the inactive Helia candidate')
    for relative, expected in descriptor['files'].items():
        target = (RUNTIME / relative).resolve()
        if not target.is_relative_to(RUNTIME) or digest(target) != expected:
            raise ValueError(f'Candidate asset failed verification: {relative}')

    with TemporaryDirectory(prefix='demian-helia-preview-') as scratch:
        temporary = Path(scratch)
        project = temporary / 'demian'
        project.mkdir()
        (temporary / 'playable').symlink_to(repo / 'playable', target_is_directory=True)
        for directory in ('public', 'resources', 'tools', 'docs'):
            copytree(ROOT / directory, project / directory, symlinks=True)
        copy2(ROOT / 'package.json', project)
        destination = project / 'public/assets/characters/helia'
        for relative in descriptor['files']:
            source = RUNTIME / relative
            target = destination / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            copy2(source, target)
        run(['node', 'tools/export_static.mjs', f'--out={output}'], cwd=project, check=True)


if __name__ == '__main__':
    main()
