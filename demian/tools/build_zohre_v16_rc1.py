from PIL import ImageOps

from build_helia_v16 import ROOT
from build_practice_character_v16 import cli, load_registered_sheets


LAYOUT = ROOT / 'sources/zohre-v16-clean-rc1/layout.json'


def load_sheets(art, layout):
    sheets = load_registered_sheets(art, layout)
    west = sheets['runner-west']
    sheets['runner-west'] = [*west[:28], ImageOps.mirror(sheets['runner-east'][22]), west[29]]
    return sheets


if __name__ == '__main__':
    cli('zohre', layout_path=LAYOUT, load_sheets=load_sheets)
