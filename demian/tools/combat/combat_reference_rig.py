import json
from hashlib import sha256
from math import hypot

from PIL import Image, ImageDraw, ImageEnhance

from darya_v16_motion import (
    CELL, DIRECTIONS, FRONT_ARM, GROUND, HEADING, JOINTS, Pose, capsule, chain, clamp,
    limb, masked, move, normalize, orient, region, rotate_layer, skin_masks, translate,
)

ARSAL_JOINTS = {
    's': ((88, 140, 88, 163, 86, 181, 84, 105, 78, 124, 81, 142),
          (111, 140, 111, 164, 112, 181, 114, 105, 122, 123, 115, 137)),
    'sw': ((87, 140, 87, 164, 84, 181, 88, 107, 81, 126, 80, 140),
           (108, 140, 107, 164, 111, 181, 111, 106, 115, 124, 109, 136)),
    'w': ((95, 140, 94, 164, 93, 181, 97, 105, 94, 124, 94, 139),
          (102, 140, 103, 163, 102, 181, 106, 105, 105, 126, 98, 141)),
    'nw': ((89, 140, 88, 162, 85, 180, 90, 106, 83, 125, 83, 142),
           (106, 140, 107, 163, 107, 181, 113, 107, 114, 128, 113, 142)),
    'n': ((89, 141, 88, 163, 88, 182, 87, 106, 80, 125, 83, 139),
          (109, 141, 111, 163, 113, 181, 112, 106, 118, 125, 116, 139)),
    'ne': ((91, 140, 90, 163, 91, 181, 88, 105, 86, 125, 88, 141),
           (110, 140, 112, 164, 116, 181, 111, 106, 118, 126, 115, 142)),
    'e': ((99, 140, 98, 163, 100, 181, 96, 104, 96, 123, 104, 139),
          (106, 140, 107, 164, 108, 181, 105, 105, 106, 124, 106, 139)),
    'se': ((88, 140, 88, 163, 86, 181, 87, 105, 80, 125, 82, 142),
           (110, 140, 113, 163, 115, 181, 111, 105, 119, 124, 113, 136)),
}
HELIA_JOINTS = {
    's': ((90, 139, 90, 162, 89, 182, 87, 105, 83, 121, 81, 135),
          (110, 139, 111, 162, 113, 182, 114, 105, 118, 121, 120, 135)),
    'se': ((91, 139, 91, 162, 90, 182, 88, 105, 84, 121, 82, 135),
           (109, 139, 112, 162, 114, 182, 112, 105, 116, 121, 119, 134)),
    'e': ((101, 139, 100, 162, 100, 182, 101, 105, 100, 121, 102, 135),
          (108, 139, 110, 162, 110, 182, 110, 105, 111, 121, 111, 135)),
    'ne': ((91, 139, 90, 162, 89, 182, 87, 105, 83, 121, 82, 135),
           (109, 139, 110, 162, 113, 182, 111, 105, 114, 121, 116, 134)),
    'n': ((90, 139, 89, 162, 88, 182, 86, 105, 83, 121, 81, 135),
          (110, 139, 111, 162, 112, 182, 113, 105, 117, 121, 119, 135)),
    'nw': ((91, 139, 90, 162, 87, 182, 89, 105, 86, 121, 84, 134),
           (110, 139, 110, 162, 112, 182, 113, 105, 117, 121, 118, 135)),
    'w': ((92, 139, 90, 162, 90, 182, 90, 105, 89, 121, 89, 135),
          (99, 139, 100, 162, 100, 182, 99, 105, 100, 121, 98, 135)),
    'sw': ((91, 139, 88, 162, 86, 182, 88, 105, 84, 121, 81, 134),
           (109, 139, 109, 162, 110, 182, 112, 105, 116, 121, 118, 135)),
}
FIST_CROPS = {
    ('helia', 'e'): (495, 224, 548, 287), ('helia', 'w'): (654, 224, 705, 287),
    ('darya', 'e'): (202, 134, 243, 174), ('darya', 'w'): (103, 741, 141, 781),
    ('arsal', 'e'): (193, 149, 229, 194), ('arsal', 'w'): (91, 707, 130, 753),
}
TURNAROUND_DIR = {'darya': 'darya-v16', 'arsal': 'arsal-v16-rebuild'}
GROUND_PIVOT = (CELL // 2, GROUND)


def file_hash(path):
    return sha256(path.read_bytes()).hexdigest()


def sources(root, slug):
    if slug == 'helia':
        base = root / 'sources/helia-v167'
        return {'layout': base / 'layout.json', 'turnaround': base / 'turnaround.png',
                'masterFace': base / 'portrait.png', 'poseStudies': base / 'combat.png',
                'reference': base / 'helia.webp'}
    base = root / 'sources' / TURNAROUND_DIR[slug]
    result = {
        'candidate': base / 'candidate.json',
        'layout': base / 'layout.json',
        'turnaround': base / 'turnaround.webp',
        'masterFace': base / ('master-face.webp' if slug == 'darya' else 'face-native.webp'),
        'poseStudies': root / 'sources/combat/references' / f'{slug}-pose-studies.webp',
    }
    legacy = root / f'public/assets/characters/{slug}'
    result['baselineManifest'] = legacy / 'manifests/character_manifest_v4.json'
    if slug == 'darya':
        result['locomotionManifest'] = legacy / 'manifests/character_manifest_v4-v16.json'
    else:
        result['locomotionManifest'] = base / 'runtime/manifests/character_manifest_v4.json'
    return result


def turnaround_poses(slug, files):
    layout = json.loads(files['layout'].read_text())
    image = Image.open(files['turnaround']).convert('RGBA')
    sheet = layout['sheets']['turnaround']
    if file_hash(files['turnaround']) != sheet['sha256']:
        raise ValueError(f'Turnaround SHA-256 mismatch for {slug}')
    if slug == 'darya':
        return {direction: image.crop((x, y, x + width, y + height))
                for direction, (x, y, width, height) in sheet['boxes'].items()}
    crops = {}
    columns, rows = sheet['grid']
    cell = sheet['cell']
    if slug == 'helia':
        import cv2
        import numpy as np
        width, height = cell
        if image.size != (columns * width, rows * height) or set(layout['directions']) != set(DIRECTIONS):
            raise ValueError('Helia turnaround grid mismatch')
        for index, direction in enumerate(layout['directions']):
            x, y = index % columns * width, index // columns * height
            sprite = image.crop((x, y, x + width, y + height))
            mask = (np.asarray(sprite.getchannel('A')) >= 128).astype('uint8')
            _, labels, stats, _ = cv2.connectedComponentsWithStats(mask)
            body = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
            sprite.putalpha(Image.fromarray((labels == body).astype('uint8') * 255))
            crops[direction] = sprite.crop(sprite.getbbox())
        return crops
    if (columns * cell, rows * cell) != image.size or set(layout['directions']) != set(DIRECTIONS):
        raise ValueError('Arsal source turnaround differs from the declared grid')
    for index, direction in enumerate(layout['directions']):
        x, y = index % columns * cell, index // columns * cell
        sprite = image.crop((x, y, x + cell, y + cell))
        crops[direction] = sprite.crop(sprite.getchannel('A').getbbox())
    return crops


def skin_patch(study, slug, direction):
    patch = study.crop(FIST_CROPS[slug, direction])
    _, patch = skin_masks(patch)
    box = patch.getchannel('A').getbbox()
    if box is None:
        raise ValueError(f'Missing combat hand study for {slug}/{direction}')
    patch = patch.crop(box)
    patch.thumbnail((13, 13), Image.Resampling.NEAREST)
    return patch


def length(start, end):
    return hypot(end[0] - start[0], end[1] - start[1])


class CombatRig:
    def __init__(self, source, direction, slug, study=None):
        self.heading, self.depth = HEADING[direction]
        self.near = FRONT_ARM[direction]
        self.slug = slug
        self.cell = normalize(source)
        base = {'darya': JOINTS, 'arsal': ARSAL_JOINTS, 'helia': HELIA_JOINTS}[slug]
        self.joints = [tuple(zip(row[::2], row[1::2], strict=True)) for row in base[direction]]
        self.side = direction in ('e', 'w')
        x = sum(joints[0][0] for joints in self.joints) / 2
        self.root = (x, 138)
        neck_y = 103 if slug == 'darya' else 99
        self.neck = (x + 2 * self.heading, neck_y)
        self.head = region(self.cell, 0, 0, CELL, neck_y + 4)
        cloth, arms = skin_masks(self.cell)
        shoulder_left, shoulder_right = sorted(joints[3][0] for joints in self.joints)
        if self.side:
            shoulder_left, shoulder_right = x - 9, x + 8
        torso = cloth.copy() if slug == 'darya' else self.cell
        self.torso = masked(torso, [(shoulder_left - 5, neck_y - 1), (shoulder_right + 6, neck_y - 1),
                                    (shoulder_right + 6, 116), (x + 12, 144), (x - 12, 144), (shoulder_left - 4, 116)])
        if slug == 'helia':
            self.torso = masked(self.cell, [(x - 12, 98), (x + 12, 98), (x + 12, 121),
                                            (x + 14, 142), (x - 14, 142), (x - 12, 121)])
            if self.side:
                self.torso = masked(cloth, [(x - 10, 106), (x + 12, 106), (x + 12, 142), (x - 11, 142)])
                self.torso.alpha_composite(region(self.cell, 0, 98, CELL, 112))
                underlay = Image.new('RGBA', self.cell.size)
                ImageDraw.Draw(underlay).rectangle((x - 9, 112, x + 9, 140), (30, 25, 30, 255))
                self.torso = Image.alpha_composite(underlay, self.torso)
            self.closed = self.head.copy()
            eyes = {'s': ((93, 79), (107, 79)), 'se': ((99, 79), (112, 79)), 'e': ((113, 79),),
                    'w': ((87, 79),), 'sw': ((88, 79), (101, 79))}
            for px, py in eyes.get(direction, ()):
                pen = ImageDraw.Draw(self.closed)
                pen.rounded_rectangle((px - 4, py - 4, px + 4, py + 4), 3, (239, 167, 112, 255))
                pen.line([(px - 3, py), (px, py + 1), (px + 3, py)], (51, 30, 22, 255))
        self.layers = []
        self.fist = skin_patch(study, slug, direction) if study is not None else None
        for index, (hip, knee, ankle, shoulder, elbow, hand) in enumerate(self.joints):
            flank = (0, round(x)) if index == 0 else (round(x), CELL - 1)
            lower = cloth if self.side else region(cloth, flank[0], 135, flank[1], CELL)
            shoes = self.cell if self.side else region(self.cell, flank[0], 174, flank[1], CELL)
            sleeves = region(self.cell, 0, 105, CELL, 132 if slug == 'darya' else 142)
            forearms = region(arms if slug == 'darya' else self.cell, 0, 119, CELL, 146)
            if slug == 'helia':
                if self.side:
                    shoes = region(shoes, ankle[0] - (8 if self.heading > 0 else 14), 175,
                                   ankle[0] + (14 if self.heading > 0 else 8), CELL)
                sleeves = region(self.cell, 0, 104, CELL, 131)
                forearms = region(cloth if self.fist else self.cell, 0, 118, CELL, 141)
                if self.side and not self.fist:
                    near_hand = self.joints[self.near][-1]
                    forearms = translate(forearms, hand[0] - near_hand[0], hand[1] - near_hand[1])
            shade = 1 if index == self.near else .76
            parts = (limb(lower, hip, knee, 10, 4), limb(lower, knee, ankle, 9, 4),
                     region(shoes, 0, 175, CELL, CELL), limb(sleeves, shoulder, elbow, 6, 2),
                     limb(forearms, elbow, hand, 5, 3))
            self.layers.append(tuple(ImageEnhance.Brightness(part).enhance(shade) for part in parts))

    def facing_pose(self, pose):
        front = self.heading if self.side else 1
        legs = [(front * x, y, front * angle) for x, y, angle in pose.feet]
        arms = [(front * x, y) for x, y in pose.hands]
        if self.side and self.near == 1:
            legs.reverse()
            arms.reverse()
        if self.side and self.slug == 'arsal':
            arms = [(x * .92, y) for x, y in arms]
        return Pose((front * pose.body[0], pose.body[1], front * pose.body[2]),
                    tuple(legs), tuple(arms), pose.clearance)

    def bend(self, index):
        if self.slug == 'helia':
            return self.heading or .22 * (2 * index - 1)
        return (1 if self.heading > 0 else -1) if self.heading else 2 * index - 1

    def render(self, pose):
        if pose.neutral:
            return self.cell.copy(), {}, []
        shift, drop, tilt = pose.body
        root = (self.root[0] + shift, self.root[1] + drop)
        image = Image.new('RGBA', self.cell.size)
        feet, hands = {}, {}
        order = (1 - self.near, self.near)
        for index in order:
            hip, knee, ankle, *_ = self.joints[index]
            thigh, shin, shoe, *_ = self.layers[index]
            joint = move(hip, self.root, root, tilt * .16)
            x, y, angle = pose.feet[index]
            mid, foot = chain(joint, (ankle[0] + x, ankle[1] + y),
                              length(hip, knee), length(knee, ankle), self.bend(index))
            draw = ImageDraw.Draw(image)
            dark, light = ((29, 28, 27, 255), (47, 45, 40, 255)) if self.slug == 'arsal' else (
                (40, 37, 33, 255), (55, 52, 47, 255))
            if self.slug == 'helia':
                dark, light = (26, 22, 27, 255), (37, 32, 38, 255)
            capsule(draw, joint, mid, 16, dark)
            capsule(draw, mid, foot, 13, light if index == self.near else dark)
            image.alpha_composite(orient(thigh, hip, knee, joint, mid))
            image.alpha_composite(orient(shin, knee, ankle, mid, foot))
            footwear = rotate_layer(shoe, ankle, foot, angle)
            image.alpha_composite(footwear)
            feet[index] = (foot, footwear.getchannel('A').getbbox()[3])

        for index in order:
            if index == self.near:
                image.alpha_composite(rotate_layer(self.torso, self.root, root, tilt))
            _, _, _, shoulder, elbow, hand = self.joints[index]
            _, _, _, upper, lower = self.layers[index]
            joint = move(shoulder, self.root, root, tilt)
            hx, hy = move(hand, self.root, root, tilt)
            dx, dy = pose.hands[index]
            mid, wrist = chain(joint, (hx + dx, hy + dy), length(shoulder, elbow) + 1,
                               length(elbow, hand) + 1, -self.bend(index))
            draw = ImageDraw.Draw(image)
            coat = (38, 34, 29, 255) if self.slug == 'arsal' else (30, 29, 34, 255)
            skin = (193, 126, 81, 255) if index == self.near else (143, 88, 55, 255)
            capsule(draw, joint, mid, 10, coat)
            capsule(draw, mid, wrist, 8, skin if self.slug == 'darya' else coat)
            image.alpha_composite(orient(upper, shoulder, elbow, joint, mid))
            image.alpha_composite(orient(lower, elbow, hand, mid, wrist))
            if self.fist:
                fist = self.fist if index == self.near else ImageEnhance.Brightness(self.fist).enhance(.79)
                image.alpha_composite(fist, (round(wrist[0] - fist.width / 2), round(wrist[1] - fist.height / 2)))
            hands[index] = wrist

        head_angle = clamp(.68 * tilt, -.7, .7)
        neck = move(self.neck, self.root, root, tilt)
        image.alpha_composite(rotate_layer(self.closed if self.slug == 'helia' and pose.blink else self.head, self.neck, neck, head_angle))
        dy = round(GROUND - image.getchannel('A').getbbox()[3] - pose.clearance)
        image = translate(image, 0, dy)
        sockets = {name: [round(hands[index][0]), round(hands[index][1] + dy)]
                   for name, index in (('nearHand', self.near), ('farHand', 1 - self.near))}
        support = [[round(foot[0]), bottom + dy] for foot, bottom in feet.values() if bottom + dy >= GROUND - 2]
        return image, sockets, support
