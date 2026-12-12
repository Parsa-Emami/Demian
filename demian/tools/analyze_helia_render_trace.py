#!/usr/bin/env python3
"""Analyse real browser draw traces; never infer anatomical contact from alpha."""
import argparse
import json
import math
from pathlib import Path
from audit_playable_human_animation import read_json, digest, logical_frame
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
RUNNER_HEIGHT = read_json(ROOT/'resources/game/runner-rules.json')['bodyHeight']
CONTRACT = read_json(ROOT/'resources/game/playable-human-animation-v1.json')


def transform(matrix, point):
    a,b,c,d,e,f = matrix
    x,y = point
    return [a*x+c*y+e,b*x+d*y+f]


def analyze(trace, stamp, pack, annotations=None, *, seals=None):
    for key in ('sourceCommit','releaseId','artRevision'):
        if trace.get(key) != stamp.get(key):
            raise ValueError(f'trace and review build differ: {key}')
    if trace.get('coordinateSpace') != 'camera-compensated-world':
        raise ValueError('missing world coordinate provenance')
    slug=stamp.get('character','helia')
    if trace.get('character','helia')!=slug or (annotations is not None and annotations.get('character','helia')!=slug):
        raise ValueError('wrong character for this trace')
    if seals is None:
        seals=read_json(pack/'manifests/helia_qa_status_v16.json')['atlases']
    if annotations is not None:
        for key in ('sourceCommit','releaseId','artRevision'):
            if annotations.get(key) != stamp.get(key):
                raise ValueError(f'annotation build mismatch: {key}')
        if not isinstance(annotations.get('reviewer'),str) or not annotations['reviewer'].strip():
            raise ValueError('named landmark reviewer required')
    labels=(annotations or {}).get('landmarks',{})
    atlases={}
    results=[]
    all_samples=0
    max_aspect=0.0
    max_scale_error=0.0
    measured=[]
    for index,batch in enumerate(trace['batches']):
        segments={}
        last={}
        variants=set()
        for sample in batch['samples']:
            variant=sample['variant']
            variants.add(variant)
            seal=seals[variant]
            if variant not in atlases:
                path=pack/('dino-run-v16/atlas.json' if variant=='runner' else f'{slug}-atlas-v16-{variant}.json')
                atlas=read_json(path)
                image=path.with_name(atlas['meta']['image'])
                if digest(path)!=seal['atlasSha256'] or digest(image)!=seal['imageSha256']:
                    raise ValueError('pack seal mismatch')
                with Image.open(image) as source:
                    atlases[variant]=(atlas,source.convert('RGBA'))
            atlas,image=atlases[variant]
            if sample['imageSha256']!=seal['imageSha256'] or sample['cell']!=atlas['meta']['frameSize']['w']:
                raise ValueError('drawn frame not from sealed atlas')
            if any(not math.isfinite(n) for n in sample['world']):
                raise ValueError('non-finite transform')
            a,b,c,d,_,_=sample['world']
            aspect=abs(math.hypot(a,b)-math.hypot(c,d))
            max_aspect=max(max_aspect,aspect)
            if aspect>1e-7 or abs(a*c+b*d)>1e-7:
                raise ValueError('non-uniform or sheared actual Canvas transform')
            units=1/sample['unitsPerCanvasPixel']
            if not math.isfinite(units) or units<=0:
                raise ValueError('invalid camera scale')
            height=RUNNER_HEIGHT if variant=='runner' else CONTRACT['geometry']['display']['worldHeight']
            ideal=height/CONTRACT['geometry']['render']['referenceBodyHeightRatio']*units
            expected=max(1,math.floor(ideal+.5)) if sample['cameraPixelSnap'] else ideal
            # Actual Canvas basis, including the actual draw crop transform.
            error=max(abs(math.hypot(a,b)*sample['cell']*units-expected),
                      abs(math.hypot(c,d)*sample['cell']*units-expected))
            max_scale_error=max(max_scale_error,error)
            if error>1e-6:
                raise ValueError(f'actual Canvas scale differs from canonical size: {variant}/{sample["frame"]}: {error}')
            all_samples+=1
            frame=atlas['frames'][sample['frame']]
            key=f"{variant}/{sample['frame']}"
            label=labels.get(key)
            # Only reviewer-labelled anatomical contacts are admissible;
            # the lowermost opaque pixel might be clothing or the other foot.
            if not label or not sample['grounded']:
                last.clear()
                continue
            if label.get('imageSha256')!=seal['imageSha256']:
                raise ValueError('landmark annotation atlas hash mismatch')
            foot, point=label.get('foot'),label.get('point')
            if foot not in ('left','right') or not isinstance(point,list) or len(point)!=2 or not all(type(v) in (int,float) and math.isfinite(v) for v in point):
                raise ValueError('invalid foot landmark')
            logical=logical_frame(image,frame,sample['cell'])
            x,y=map(math.floor,point)
            if not (0<=x<logical.width and 0<=y<logical.height and logical.getpixel((x,y))[3]>0):
                raise ValueError('foot landmark outside visible sprite')
            group=(variant,sample['clip'],sample['direction'],foot)
            old=last.get(group)
            # Do not connect unrelated tests, missing samples, wraps or
            # discontinuities caused by teleporting or switching direction.
            if old and sample['index']==old['index']+1 and sample['timeMs']-old['timeMs']<=100 and sample['frameIndex']>=old['frameIndex']:
                segment=old['segment']
            else:
                segment=(group,sample['index'])
            last={group:{**sample,'segment':segment}}
            segments.setdefault(segment,[]).append((sample['index'],transform(sample['world'],point)))
        for (group,start),points in segments.items():
            if len(points)<2:
                continue
            height=CONTRACT['geometry']['display']['worldHeight'] if group[0]!='runner' else RUNNER_HEIGHT
            drift=max(math.dist(a[1],b[1]) for a in points for b in points)/height
            measured.append({'batch':index,'variant':group[0],'clip':group[1],'direction':group[2],'foot':group[3],
                             'samples':len(points),'normalizedFootDrift':drift,'withinProposedTolerance':drift<=.01})
        results.append({'batch':index,'game':batch['gameId'],'viewport':[batch['width'],batch['height']],
                        'samples':len(batch['samples']),'variants':sorted(variants),'truncated':batch['truncated']})
    if not all_samples or not {'open-world','dino-run'} <= {r['game'] for r in results if r['samples']}:
        raise ValueError('missing actual renderer trace for world or runner')
    return {'schema':1,'sourceCommit':stamp['sourceCommit'],'releaseId':stamp['releaseId'],
            'artRevision':stamp['artRevision'],'actualDrawSamples':all_samples,'maxWorldBasisAspectError':max_aspect,
            'maxCanvasScaleErrorPx':max_scale_error,'transformStatus':'PASS','footSlidingStatus':'MEASURED_PARTIAL' if measured else 'BLOCKED_LANDMARK_REVIEW',
            'footSegments':measured,'batches':results,'fullSceneAcceptance':False,
            'reason':'Live input samples are not exhaustive; independent anatomical labels and full scene coverage required.'}


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--trace',type=Path,required=True)
    parser.add_argument('--site',type=Path,required=True)
    parser.add_argument('--pack',type=Path,required=True)
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--annotations',type=Path)
    args=parser.parse_args()
    result=analyze(read_json(args.trace),read_json(args.site/'helia-final-review.json'),args.pack,
                   read_json(args.annotations) if args.annotations else None)
    args.out.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
    print(f"Actual Canvas trace: {result['actualDrawSamples']} draws; transform {result['transformStatus']}; foot contact {result['footSlidingStatus']}")
