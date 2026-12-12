#!/usr/bin/env python3
"""Build exact-atlas review strips; no judgement is inferred from pixels."""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw
from audit_playable_human_animation import read_json, digest, logical_frame, atlas_path, CONTRACT


def generate(pack, site, output, *, stamp=None, seals=None):
    if stamp is None:
        stamp=read_json(site/'helia-final-review.json')
    slug=stamp.get('character','helia')
    if seals is None:
        seals=read_json(pack/'manifests/helia_qa_status_v16.json')['atlases']
    contract=read_json(CONTRACT)
    output.mkdir(parents=True,exist_ok=True)
    profile_inventory={}
    for profile,cell in contract['geometry']['profileCells'].items():
        path=atlas_path(pack,slug,16,profile)
        atlas=read_json(path)
        seal=seals[profile]
        image_path=path.with_name(atlas['meta']['image'])
        if digest(path)!=seal['atlasSha256'] or digest(image_path)!=seal['imageSha256']:
            raise ValueError(f'{profile}: invalid seal')
        if profile in stamp['shippedAtlases'] and any(stamp['shippedAtlases'][profile][k]!=seal[k] for k in ('atlasSha256','imageSha256')):
            raise ValueError(f'{profile}: review export differs')
        mode=contract['runner'] if profile=='runner' else contract['world']
        frames={}
        routes={}
        with Image.open(image_path) as source:
            image=source.convert('RGBA')
        for clip in mode['minimumDistinctFrames']:
            routes[clip]={}
            for direction in mode['directions']:
                route=atlas['animations'][clip]['framesByDirection'][direction]
                routes[clip][direction]=route
                for name in route:
                    if name not in frames:
                        logical=logical_frame(image,atlas['frames'][name],cell)
                        frames[name]={'bounds':logical.getbbox(),'landmarkStatus':'UNREVIEWED'}
            # One sheet per clip on the actual runtime and runner profiles.
            # Fixed cell coordinates; no per-frame rescaling.
            if profile not in ('runtime','runner'):
                continue
            gutter=64
            header=24
            cols=max(len(route) for route in routes[clip].values())
            sheet=Image.new('RGB',(gutter+cols*cell,header+len(mode['directions'])*(cell+header)),(224,224,224))
            draw=ImageDraw.Draw(sheet)
            draw.text((4,4),f'{profile} / {clip} / {stamp["artRevision"]}',fill=(20,20,20))
            for row,direction in enumerate(mode['directions']):
                y=header+row*(cell+header)
                draw.text((6,y+4),direction,fill=(20,20,20))
                for i,name in enumerate(routes[clip][direction]):
                    x=gutter+i*cell
                    for yy in range(0,cell,8):
                        for xx in range(0,cell,8):
                            color=198 if ((xx//8+yy//8)%2) else 238
                            draw.rectangle((x+xx,y+yy,x+min(xx+7,cell-1),y+min(yy+7,cell-1)),fill=(color,color,color))
                    ground=y+round(cell*contract['geometry']['pivot']['y'])
                    draw.line((x,ground,x+cell-1,ground),fill=(110,155,175))
                    sprite=logical_frame(image,atlas['frames'][name],cell)
                    sheet.paste(sprite,(x,y),sprite)
                    draw.text((x+3,y+cell+3),str(i),fill=(20,20,20))
            sheet.save(output/f'{profile}-{clip}.png',optimize=True)
        profile_inventory[profile]={'atlasSha256':seal['atlasSha256'],'imageSha256':seal['imageSha256'],
                                    'cell':cell,'frames':frames,'routes':routes,
                                    'shipped':profile in stamp['shippedAtlases']}
    common={key:stamp[key] for key in ('sourceCommit','releaseId','artRevision')}
    if slug!='helia':
        common['character']=slug
    (output/'frame-review-inventory.json').write_text(json.dumps({**common,'profiles':profile_inventory},indent=2)+'\n')
    (output/'landmarks.template.json').write_text(json.dumps({**common,'reviewer':'','landmarks':{}},indent=2)+'\n')
    (output/'external-acceptance.template.json').write_text(json.dumps({**common,'status':'NOT_ACCEPTED',
        'profiles':{k:{'atlasSha256':v['atlasSha256'],'imageSha256':v['imageSha256']} for k,v in profile_inventory.items()},
        'independentArt':{'status':'NOT_TESTED','reviewer':'','evidence':'','criteria':['identity','weightTransfer','joints','poseSilhouette','timing','transitionSeams','saluteDistinctness']},
        'androidPhysical':{'status':'NOT_TESTED','model':'','os':'','browser':'','lowMemoryEvidence':'','fps':None,'memory':None,'coldFirstPlayableMs':None,'warmFirstPlayableMs':None,'evidence':''},
        'iosPhysical':{'status':'NOT_TESTED','model':'','os':'','browser':'','fps':None,'memory':None,'coldFirstPlayableMs':None,'warmFirstPlayableMs':None,'evidence':''},
        'pwa':{'status':'NOT_TESTED','install':None,'offline':None,'upgrade':None,'rollback':None,'evidence':''}},indent=2)+'\n')
    print('Exact-build art review packet: 45 world and 38 Runner contact sheets; seven-profile inventory. External acceptance NOT_TESTED.')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--pack',type=Path,required=True)
    parser.add_argument('--site',type=Path,required=True)
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args()
    generate(args.pack,args.site,args.out)
