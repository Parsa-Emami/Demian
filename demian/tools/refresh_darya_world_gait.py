import argparse
import hashlib
import json

from PIL import Image

from build_character_pack_v15 import CHARACTERS, WALK, RUN, VARIANTS, load_world_art, read_json, world_name
from helia_world_identity import IDENTITY_TRANSITIONS


def refresh(slug):
    directory = CHARACTERS / slug
    source = directory / 'source-v15'
    layout = read_json(source / 'layout.json')
    art, sparse, _ = load_world_art(source, layout)
    gait = {world_name(pose + suffix, direction)
            for direction in layout['directions']
            for pose in (*WALK, *RUN)
            for suffix in ('', '-mid', '-exit')}
    transitions = IDENTITY_TRANSITIONS if slug == 'helia' else ('start-lean',)
    gait.update(world_name(pose, direction) for pose in transitions for direction in layout['directions'])
    for variant, cell in VARIANTS.items():
        atlas_path = directory / f'{slug}-atlas-v15-{variant}.json'
        atlas = read_json(atlas_path)
        meta = atlas['meta']
        image_path = directory / meta['image']
        if hashlib.sha256(image_path.read_bytes()).hexdigest() != meta['imageRevision']:
            raise ValueError(f'{variant}: image revision mismatch')
        with Image.open(image_path) as original:
            packed = original.convert('RGBA')
        def rect(name):
            bounds = atlas['frames'][name]
            return tuple(bounds[k] for k in ('x', 'y', 'w', 'h'))
        protected = {rect(name) for name in atlas['frames'] if name not in gait}
        changes = {}
        for name in sorted(gait):
            target = rect(name)
            if target in protected:
                raise ValueError(f'{variant}: gait overlaps protected frame {name}')
            source_name = sparse.get(name, name) if variant in ('lite', 'runtime') else name
            frame = art[source_name].resize((cell, cell), Image.Resampling.LANCZOS)
            if target in changes and changes[target].tobytes() != frame.tobytes():
                raise ValueError(f'{variant}: incompatible shared frame {name}')
            changes[target] = frame
        changed = False
        for (x, y, w, h), frame in changes.items():
            if w != cell or h != cell:
                raise ValueError(f'{variant}: invalid frame size')
            if packed.crop((x, y, x + w, y + h)).tobytes() != frame.tobytes():
                packed.paste(frame, (x, y))
                changed = True
        if changed:
            packed.save(image_path, optimize=True)
            meta['imageRevision'] = hashlib.sha256(image_path.read_bytes()).hexdigest()
            atlas_path.write_text(json.dumps(atlas, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
        print(f'{slug} {variant}: {len(changes)} world gait cells checked; other atlas cells preserved')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--character', choices=('darya', 'helia'), default='darya')
    refresh(parser.parse_args().character)
