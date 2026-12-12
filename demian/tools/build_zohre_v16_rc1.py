from PIL import ImageOps

from build_helia_v16 import ROOT, read
from build_practice_character_v16 import cli
from build_zohre_v16_rebuild import SourceArt


LAYOUT = ROOT / 'sources/zohre-v16-rebuild/rc1-layout.json'


def load_sheets(art, layout):
    source_layout = read(art / 'layout.json')
    for board, height in layout['boardStandingHeight'].items():
        source_layout['boards'][board]['standingHeight'] = height
    source = SourceArt(source_layout)
    sheets = {}
    for name, spec in layout['sheets'].items():
        frames = []
        for board, indices in spec['poses']:
            for index in indices:
                key = f'{board}-{index}'
                frame = source.frames.get(key)
                if frame is None:
                    source.pose(key, board, index)
                    frame = source.frames[key]
                frames.append(ImageOps.mirror(frame) if spec.get('mirrored') or
                              index in spec.get('mirrorIndices', ()) else frame)
        sheets[name] = frames
    slides = sheets['runner-slide']
    slides.extend(ImageOps.mirror(frame) for frame in slides[:])
    return sheets


if __name__ == '__main__':
    cli('zohre', layout_path=LAYOUT, load_sheets=load_sheets)
