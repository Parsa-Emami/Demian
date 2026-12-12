import assert from 'node:assert/strict';
import { spriteDrawMetrics } from '../../resources/js/game/rendering2d/PixelActorRenderer.js';
import { drawCharacterFrame } from '../../resources/js/game/characters/CharacterFrame.js';
import { characterReferenceBodyHeightRatio } from '../../resources/js/game/characters/CharacterVisualContract.js';
import { RUNNER_CONFIG } from '../../resources/js/game/games/dino-run/DinoRunModel.js';
import contract from '../../resources/game/playable-human-animation-v1.json' with {type:'json'};

export function checkDrawGeometry(atlas, profile, seal, shipped) {
    const cell = contract.geometry.profileCells[profile];
    const mode=profile==='runner'?contract.runner:contract.world;
    const output={atlasSha256:seal.atlasSha256,imageSha256:seal.imageSha256,shipped,routes:0,exposures:0,drawCases:0,maxAspectError:0,maxLogicalScaleError:0};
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
    return output;
}
