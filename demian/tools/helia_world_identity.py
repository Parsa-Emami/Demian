import hashlib

from PIL import Image, ImageDraw

GAIT_POSES = ('walk-a', 'walk-pass-a', 'walk-b', 'walk-pass-b',
              'run-a', 'run-float-a', 'run-b', 'run-float-b')


IDENTITY_TRANSITIONS = ('breath', 'start-lean', 'recover')


def validate_identity_reference(source, layout):
    reference = layout['identity_reference']
    path = source / reference['source']
    if hashlib.sha256(path.read_bytes()).hexdigest() != reference['sha256']:
        raise ValueError('Helia approved reference revision mismatch')
    with Image.open(path) as sheet:
        if sheet.size != tuple(reference['size']):
            raise ValueError('Helia approved turnaround dimensions mismatch')
        width, height = reference['cell']
        if sheet.size != (width * len(reference['views']), height):
            raise ValueError('Helia approved turnaround grid mismatch')
        for index in range(len(reference['views'])):
            frame = sheet.crop((index * width, 0, (index + 1) * width, height)).convert('RGBA')
            left, top, right, bottom = visible_bounds(frame)
            if right - left < width // 3 or bottom - top < height * .8:
                raise ValueError('Helia approved reference pose is incomplete')


def visible_bounds(frame):
    bounds = frame.getchannel('A').point(lambda value: 255 if value > 32 else 0).getbbox()
    if bounds is None:
        raise ValueError('Helia frame has no visible silhouette')
    return bounds


def crown_center(frame, top, depth):
    band = frame.getchannel('A').crop((0, top, frame.width, top + depth))
    left, _, right, _ = visible_bounds(Image.merge('RGBA', (band, band, band, band)))
    return (left + right) / 2


def preserve_neutral_head(frame, neutral):
    if frame.size != neutral.size:
        raise ValueError('Helia head reference and pose must share a cell')
    _, top, _, bottom = visible_bounds(neutral)
    _, pose_top, _, pose_bottom = visible_bounds(frame)
    height = bottom - top
    crown_depth = max(3, round(height * .20))
    head_depth = round(height * .45)
    seam = max(3, round(height * .06))
    if pose_top + head_depth + seam >= pose_bottom:
        raise ValueError('Helia locomotion pose is too short for head alignment')
    shift_x = round(crown_center(frame, pose_top, crown_depth) - crown_center(neutral, top, crown_depth))
    shift_y = pose_top - top
    reference = Image.new('RGBA', frame.size)
    reference.paste(neutral, (shift_x, shift_y))
    mask = Image.new('L', frame.size, 0)
    draw = ImageDraw.Draw(mask)
    cut = pose_top + head_depth
    draw.rectangle((0, 0, frame.width - 1, cut - 1), fill=255)
    for index in range(seam):
        weight = round(255 * (seam - index) / (seam + 1))
        draw.line((0, cut + index, frame.width - 1, cut + index), fill=weight)
    result = Image.composite(reference, frame, mask)
    if visible_bounds(result)[3] != pose_bottom:
        raise ValueError('Helia head correction changed the foot baseline')
    return result
