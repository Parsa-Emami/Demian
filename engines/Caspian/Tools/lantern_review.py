import argparse
import csv
import hashlib
import json
import math
import re
import statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HEROES = {'helia', 'hannaneh'}
PLATFORMS = {'android', 'ios', 'desktop'}
AUTOMATION = {'Demian.DinoRun59.' + key for key in ['Assets', 'Replay', 'Combat2D']}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def p95(series):
    return round(sorted(series)[math.ceil(len(series)*.95)-1], 3)


def profile(path, after=None):
    if path.is_dir():
        require(after is not None, 'A new capture start marker is required')
        candidates = [p for p in path.glob('*.csv') if p.stat().st_mtime_ns > after.stat().st_mtime_ns]
        require(len(candidates) == 1, 'Expected exactly one fresh Unreal CSV')
        path = candidates[0]
    with path.open(encoding='utf-8-sig', newline='') as stream:
        reader = csv.reader(stream)
        columns = [x.strip() for x in next(reader)]
        target = [columns.index('Demian2D/' + k) for k in ('Scenario','Draws','ResidentMiB','PeakMiB')]
        gpu = {i: k for i,k in enumerate(columns) if k.startswith('GPU/')}
        require(gpu, 'Missing hardware GPU pass times')
        counts = [0]*30
        passes = {k: [] for k in gpu.values()}
        samples = []
        peak = 0
        for row in reader:
            if len(row) != len(columns) or row[target[0]] in ('', columns[target[0]]):
                continue
            scene, draws, rss, maximum = [float(row[i] or 0) for i in target]
            if not scene or draws <= 0:
                continue
            require(scene.is_integer() and 1 <= scene <= 30, 'Unknown scenario')
            counts[int(scene)-1] += 1
            if rss > 0:
                require(math.isfinite(rss) and math.isfinite(maximum) and maximum >= rss, 'Invalid memory sample')
                samples.append(rss)
                peak = max(peak, maximum)
            for i,key in gpu.items():
                ms = float(row[i] or 0)
                require(math.isfinite(ms) and ms >= 0, 'Invalid pass timing')
                if ms:
                    passes[key].append(ms)
    require(min(counts) >= 1100 and len(samples) >= 1100, 'Incomplete two-cycle profile')
    require(any(len(v) >= 30000 for v in passes.values()), 'Missing sustained GPU measurements')
    return dict(file=path.name, sha256=digest(path), frames=sum(counts), perScenario=counts,
                peakResidentMiB=peak, residentChangeMiB=round(statistics.median(samples[-60:])-statistics.median(samples[:60]), 3),
                gpuMs={k:dict(p95=p95(v), samples=len(v)) for k,v in passes.items() if v})


def sheets():
    from PIL import Image
    sizes = {'Foundry': (1152,768),'West': (624,456),'East': (624,456),'Rabbit': (320,64),
             'Helia': (4032,3696),'Hannaneh': (4032,3696), 'Court': (2592,2916), 'Rooms': (1536,1024)}
    pins = (ROOT/'Reports/combat.sha256').read_text().splitlines()
    require(len(pins)==len(sizes), 'Missing pins')
    table = (ROOT/'Source/DinoRun59/Private/Combat/Grips.inl').read_text()
    hands = [tuple(map(int, p)) for p in re.findall(r'{(-?\d+),(-?\d+)}', table)]
    require(len(hands)==526, 'Incomplete grips')
    results = {}
    for line in pins:
        pin, name = line.split('  ')
        path = ROOT/name
        require(path.suffix==('.jpg' if path.stem=='Rooms' else '.png') and digest(path)==pin, name)
        with Image.open(path) as im:
            require(im.size == sizes.pop(path.stem), name)
            if path.stem=='Court':
                poses=set()
                for row in range(18):
                    for col in range(12):
                        cell=im.crop((216*col,162*row,216*(col+1),162*(row+1)))
                        x,y,right,bottom=cell.getchannel('A').getbbox()
                        require(min(x,y,216-right,162-bottom)>=2, 'Court cell lacks padding')
                        poses.add(hashlib.sha256(cell.tobytes()).digest())
                require(len(poses)==216, 'Missing a distinct boss exposure')
            if path.stem.lower() not in HEROES:
                continue
            alpha = im.getchannel('A')
            hits = []
            for i,(x,y) in enumerate(hands):
                u = 84 + round(x*106/960)
                v = 152 + round(y*106/960)
                require(0<=u<168 and 0<=v<168, 'Grip outside cell')
                origin = (168*(i%24),168*(i//24))
                hits.append(alpha.getpixel((origin[0]+u, origin[1]+v)))
                x0,y0,x1,y1=alpha.crop((*origin,origin[0]+168,origin[1]+168)).getbbox()
                require(min(x0,y0,168-x1,168-y1)>0, 'Clipped sprite')
            require(min(hits)>192, 'Transparent grip at '+path.stem)
            results[path.stem] = dict(cells=len(hits), minimumGripAlpha=min(hits), sha256=pin)
    require(not sizes, 'Missing sheets')
    return results


def read_matrix():
    def csv_rows(name):
        with (ROOT/'CharacterLab'/name).open(encoding='utf-8',newline='') as stream:
            return list(csv.DictReader(stream))
    rows = csv_rows('classic-2d.csv')
    ids = [r['id'] for r in rows]
    require(len(rows)==len(set(ids))==70 and ids==[r['id'] for r in csv_rows('work.csv')], 'Incomplete matrix')
    require(all(r['evidence'] in {'open','browser','trace','bake','seal','pose'} and r['remaining_test'] for r in rows), 'Invalid row')
    return rows


def evidence(root, artifact):
    path = (root/artifact['path']).resolve()
    require(path.is_relative_to(root.resolve()) and path.is_file() and path.stat().st_size>0 and
            digest(path)==artifact['sha256'], 'Missing or mismatched evidence')
    return path


def device_matrix(data, root):
    devices = data['devices']
    require({r['platform'] for r in devices} >= PLATFORMS, 'Missing Android, iOS or desktop')
    captures = set()
    for device in devices:
        require(device['physical'] is True and device['model'].strip() and device['os'].strip(), 'Physical hardware required')
        require(set(device['actors'])==HEROES, 'Missing actor')
        for actor in device['actors'].values():
            require(type(actor['coldMs']) in (int,float) and 0<actor['coldMs']<3000, 'Cold load budget missed')
            require(all(actor[k] is True for k in ['controls','resume','offline','reducedMotion']), 'Device regression')
            proof = evidence(root,actor['capture'])
            require(digest(proof) not in captures,'Reused capture')
            captures.add(digest(proof))
    return len(devices)


def check_release(root, fingerprint, rows):
    manifest=load(root/'review.json')
    require(manifest['candidate']==fingerprint, 'Evidence belongs to another candidate')
    ue=load(evidence(root,manifest['automation']))
    passed={t['fullTestPath'] for t in ue['tests'] if t['state']=='Success'}
    require(not ue['failed'] and AUTOMATION<=passed and manifest['engine'].split('.')[:2]==['5','9'], 'UE tests incomplete')
    evidence(root,manifest['packagedViewport'])
    timings=profile(evidence(root,manifest['gpu']))
    devices=device_matrix(manifest,root)
    author=manifest['operator'].strip().casefold()
    reviewer=manifest['reviewer'].strip().casefold()
    require(author and reviewer and author!=reviewer, 'Separate review required')
    require(manifest['accepted'] is True and set(manifest['items'])=={r['id'] for r in rows}, 'Outstanding review')
    for item in manifest['items'].values():
        require(item['passed'] is True, 'Review is incomplete')
        evidence(root,item['evidence'])
    for key in ['approval','deployRehearsal','rollbackRehearsal']:
        evidence(root,manifest[key])
    return dict(profile=timings, devices=devices, reviewFormatComplete=True)


def audit(release, external):
    rows=read_matrix()
    summary=sheets()
    key=hashlib.sha256()
    for path in [ROOT/'Reports/combat.sha256',ROOT/'CharacterLab/classic-2d.csv',
                 *sorted((ROOT/'Source').rglob('*')), *sorted((ROOT/'Config').rglob('*')),
                 *sorted(release.rglob('*'))]:
        if path.is_file():
            prefix = 'web/' + str(path.relative_to(release)) if path.is_relative_to(release) else str(path.relative_to(ROOT))
            key.update((prefix+'\0'+digest(path)+'\n').encode())
    require((release/'index.html').is_file() and (release/'offline-packs.json').is_file(), 'No static candidate')
    fingerprint=key.hexdigest()
    result=dict(candidate=fingerprint, version=load(release/'release-version.json')['version'], sprites=summary,
                rows=len(rows), outstanding=[r['id'] for r in rows if r['evidence']=='open'],
                technicalEvidence={r['id']:r['evidence'] for r in rows}, reviewFormatComplete=False, autoApproved=False)
    if external:
        result.update(check_release(external,fingerprint,rows))
    return result


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('task', choices=['profile','audit','accept'])
    parser.add_argument('path', type=Path)
    parser.add_argument('--after', type=Path)
    parser.add_argument('--review', type=Path)
    args=parser.parse_args()
    if args.task=='profile':
        reply=profile(args.path,args.after)
    else:
        if args.task=='accept' and not args.review:
            parser.error('External verification package is required')
        reply=audit(args.path.resolve(),args.review)
    print(json.dumps(reply,indent=2))
