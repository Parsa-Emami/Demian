import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { spriteDrawMetrics } from '../resources/js/game/rendering2d/PixelActorRenderer.js';
import { drawCharacterFrame } from '../resources/js/game/characters/CharacterFrame.js';
import { characterReferenceBodyHeightRatio } from '../resources/js/game/characters/CharacterVisualContract.js';
import { RUNNER_CONFIG } from '../resources/js/game/games/dino-run/DinoRunModel.js';
import contract from '../resources/game/playable-human-animation-v1.json' with {type:'json'};

const [packArg, siteArg, outArg] = process.argv.slice(2);
assert.ok(packArg && siteArg && outArg,'usage: check_helia_rc1_geometry.mjs PACK SITE OUTPUT');
const pack=resolve(packArg), site=resolve(siteArg);
execFileSync('python3', [resolve(import.meta.dirname, 'check_helia_reference.py'), '--pack', pack, '--site', site],
    { stdio: 'inherit' });
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const hash=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const stamp=read(resolve(site,'helia-final-review.json'));
const qa=read(resolve(pack,'manifests/helia_qa_status_v16.json'));
assert.equal(stamp.artRevision,'16.6-final-rc1');
const report={schema:1,sourceCommit:stamp.sourceCommit,releaseId:stamp.releaseId,artRevision:stamp.artRevision,
    method:'actual renderer geometry functions; deterministic exhaustive draw argument replay; not live movement or art approval',
    physicalDeviceMeasured:false,profiles:{}};
for(const [profile,cell] of Object.entries(contract.geometry.profileCells)){
    const path=resolve(pack,profile==='runner'?'dino-run-v16/atlas.json':`helia-atlas-v16-${profile}.json`);
    const atlas=read(path), seal=qa.atlases[profile];
    assert.equal(hash(path),seal.atlasSha256);
    assert.equal(hash(resolve(dirname(path),atlas.meta.image)),seal.imageSha256);
    if(stamp.shippedAtlases[profile]) {
        assert.equal(stamp.shippedAtlases[profile].atlasSha256,seal.atlasSha256);
        assert.equal(stamp.shippedAtlases[profile].imageSha256,seal.imageSha256);
    }
    assert.equal(atlas.meta.artRevision,stamp.artRevision);
    assert.equal(atlas.meta.animationContract,contract.id);
    const mode=profile==='runner'?contract.runner:contract.world;
    const output={atlasSha256:seal.atlasSha256,imageSha256:seal.imageSha256,shipped:Boolean(stamp.shippedAtlases[profile]),routes:0,exposures:0,drawCases:0,maxAspectError:0,maxLogicalScaleError:0};
    for(const [clip,min] of Object.entries(mode.minimumDistinctFrames)){
        for(const direction of mode.directions){
            const route=atlas.animations[clip].framesByDirection[direction];
            assert.ok(route.length>=min);
            output.routes++;
            for(const name of route){
                const frame=atlas.frames[name];
                output.exposures++;
                for(const units of [.25,4,10,23.5,24,32]){
                    for(const pixelSnap of [false,true]){
                        const camera={pixelsPerUnit:units,pixelSnap,worldToScreen:()=>({x:101.25,y:202.75})};
                        const entity={atlas,visual:{width:1.2,height:.8,bob:2,tilt:.2},bodyRoot:{position:{y:1.5}}};
                        // For Runner the actual render method uses the same
                        // canonical ratio; test the trim transform separately.
                        const ideal=profile==='runner'?RUNNER_CONFIG.bodyHeight/characterReferenceBodyHeightRatio(atlas,{sideView:true})*units:3.75/.70*units;
                        const expected=profile==='runner'?ideal:Math.max(1,pixelSnap?Math.round(ideal):ideal);
                        const metrics=profile==='runner'?{frameWidth:ideal,frameHeight:ideal,pivotX:atlas.pivot.x,pivotY:atlas.pivot.y,rotation:0}:spriteDrawMetrics(camera,entity,frame);
                        const calls=[];
                        drawCharacterFrame({drawImage:(...args)=>calls.push(args)}, {},frame,
                            -metrics.pivotX*metrics.frameWidth,-metrics.pivotY*metrics.frameHeight,metrics.frameWidth,metrics.frameHeight);
                        assert.equal(calls.length,1);
                        const [,,,,,x,y,w,h]=calls[0],trim=frame.trim??{x:0,y:0,w:cell,h:cell};
                        const sx=w/frame.w,sy=h/frame.h;
                        const logicalX=frame.trim?sx*trim.w:w,logicalY=frame.trim?sy*trim.h:h;
                        const aspect=Math.abs(logicalX-logicalY);
                        const error=Math.max(Math.abs(logicalX-expected),Math.abs(logicalY-expected));
                        assert.ok(aspect<1e-8&&error<1e-8,`${profile}/${clip}/${direction}/${name} scale drift`);
                        assert.ok(Math.abs(x-(frame.trim?trim.x*sx:0)+metrics.pivotX*expected)<1e-8);
                        assert.ok(Math.abs(y-(frame.trim?trim.y*sy:0)+metrics.pivotY*expected)<1e-8);
                        assert.equal(metrics.rotation,0);
                        output.maxAspectError=Math.max(output.maxAspectError,aspect);
                        output.maxLogicalScaleError=Math.max(output.maxLogicalScaleError,error);
                        output.drawCases++;
                    }
                }
            }
        }
    }
    report.profiles[profile]=output;
}
report.status='PASS';
writeFileSync(outArg,JSON.stringify(report,null,2)+'\n');
console.log('Helia RC1 exhaustive logical transform audit PASS: '+Object.values(report.profiles).reduce((n,p)=>n+p.drawCases,0)+' draw cases; seven profiles.');
