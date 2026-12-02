import argparse
from os import environ
from pathlib import Path
from subprocess import run

from build_helia_v16_rebuild import ROOT


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    output = args.out.resolve()
    repo = ROOT.parent
    if output.is_relative_to(repo) or repo.is_relative_to(output):
        parser.error('Choose an output outside the checkout for the candidate preview')

    run(['node', 'tools/export_static.mjs', '--helia-preview', f'--out={output}'],
        cwd=ROOT, env={**environ, 'DEMIAN_ARCADE_API_URL': ''}, check=True)


if __name__ == '__main__':
    main()
