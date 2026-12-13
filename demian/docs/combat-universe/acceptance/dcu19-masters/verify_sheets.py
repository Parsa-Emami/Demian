import json
from hashlib import sha256
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent
SHEETS = ROOT / 'sheets'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def audit():
    index = json.loads((SHEETS / 'index.json').read_text())
    pack = json.loads((ROOT.parents[3] / 'public/assets/combat/roster-v2/rigs.json').read_text())
    require(set(index['actors']) == set(pack['actors']), 'different actors')
    w, h = index['cell']
    cols = index['columns']
    clips = index['timelines']['clockwork-practice-v2']
    checked = 0
    sides = set()
    peak = 0
    worst = None
    supports = 0
    rear_peak = -1
    worst_rear = None
    for name, entry in index['actors'].items():
        path = SHEETS / entry['file']
        require(digest(path) == entry['sha256'], name)
        actor = json.loads(path.read_text())
        require(actor['characterId'] == name and actor['sourceHash'] == pack['sources'][name]['designHash'], name)
        texture = SHEETS / actor['atlasPath']
        require(digest(texture) == actor['contentHash'], name)
        seen = set()
        with Image.open(texture) as image:
            require(image.size == (cols*w, 30*h) and image.mode == 'RGBA', name)
            mask = image.getchannel('A').point([0]*100+[255]*156)
            for direction in ('left','right'):
                rows = actor['records'][direction]
                require(set(rows) == set(clips), name)
                signature = sha256()
                for label, frames in rows.items():
                    require(len(frames) == clips[label]['frameCount'], label)
                    planted = clips[label]['hitboxTimeline'] and label != 'jump-attack'
                    rear = None
                    for i, frame in enumerate(frames):
                        n = frame[0]
                        require(n not in seen and 0 <= n < 890, name)
                        seen.add(n)
                        x, y = n%cols*w, n//cols*h
                        glyph = mask.crop((x,y,x+w,y+h))
                        bounds = glyph.getbbox()
                        require(bounds and min(bounds[:2])>0 and bounds[2]<w and bounds[3]<h, (name,direction,label,i))
                        signature.update(glyph.tobytes())
                        for sx,sy in [frame[1:3], frame[3:5], frame[5:7], *frame[7:]]:
                            require(0<=sx<w and 0<=sy<h, (name,label,'socket'))
                        if frame[7:]:
                            error = abs(bounds[3]-index['pivot'][1])
                            if worst is None or error > peak:
                                peak = error
                                worst = dict(actor=name, direction=direction, clip=label, frame=i, cell=n)
                        if planted:
                            require(len(frame) > 7, (name, direction, label, i, 'missing support'))
                            if rear is None:
                                rear = frame[-1]
                            require(frame[-1] == rear, (name, direction, label, i, 'rear foot moved'))
                            sx, sy = rear
                            require(sy == index['pivot'][1], (name, direction, label, i, 'height'))
                            gap = min((abs(x-sx) for x in range(max(0, sx-5), min(w, sx+6))
                                       if any(glyph.getpixel((x,y)) for y in range(sy-2, sy+1))), default=6)
                            if gap > rear_peak:
                                rear_peak = gap
                                worst_rear = dict(actor=name, direction=direction, clip=label, frame=i, cell=n)
                            supports += 1
                        checked += 1
                sides.add(signature.hexdigest())
            require(len(seen)==890, name)
    require(len(sides)==46 and checked==20470 and peak<=2, 'review sheet regression')
    require(supports == 5704 and rear_peak <= 2, ('sole gap', rear_peak, worst_rear))
    return dict(actors=len(index['actors']), distinctDirectionalSequences=len(sides),
                decodedCells=checked, maxVerticalSupportErrorPx=peak, worstVertical=worst,
                groundedAttackFrames=supports, rearAnchorDriftPx=0, maxRearSoleHorizontalGapPx=rear_peak,
                worstRear=worst_rear, indexSha256=digest(SHEETS/'index.json'))


if __name__ == '__main__':
    print(json.dumps(audit(), indent=2))
