import { actor, head, mark } from './session.mjs';
import { paint } from '../paint.mjs';
import { dress } from '../poses.mjs';
import { classicRunnerPose } from '../../../resources/js/game/characters/motion/ClassicRunnerMotion.js';
import { clearPlumage } from '../special.mjs';
import { clearExposures } from './exposures.mjs';
import { paintContour } from './contours.mjs';
import { clearHeliaMaterials as clearOriginal, drawActorFrame as drawOriginal, drawClassicRunner as original } from '../../../resources/js/game/rendering2d/HeliaNocturne.js';
import counts from 'virtual:ensemble-counts';

export * from '../../../resources/js/game/rendering2d/HeliaNocturne.js';

const frames=new Map();
export function clearHeliaMaterials() {
    clearOriginal();
    clearExposures();
    clearPlumage();
    for (const {canvas} of frames.values()) canvas.width=canvas.height=0;
    frames.clear();
}

export function drawClassicRunner(ctx,avatar,frame,name,x,y,width,height,state=avatar.state,reducedMotion=false) {
    if (!actor || avatar.slug!=='helia') return original(ctx,avatar,frame,name,x,y,width,height,state,reducedMotion);
    if (!head.naturalWidth) return;
    const key=name+'/'+state+'/'+Number(reducedMotion);
    let entry=frames.get(key);
    if (!entry) {
        const pose=classicRunnerPose(name,{state,reducedMotion});
        pose.still=reducedMotion;
        const p=dress(pose,name,counts.runner[name] ?? 0);
        const first=frames.size>=36?frames.keys().next().value:null;
        const canvas=frames.get(first)?.canvas ?? document.createElement('canvas');
        if (first) frames.delete(first);
        if (canvas.width!==320) canvas.width=canvas.height=320;
        const target=canvas.getContext('2d');
        target.setTransform(2,0,0,2,160,300.8);
        target.clearRect(-80,-150.4,160,160);
        paint(target,actor,head,p);
        entry={ canvas,heading:p.heading };
    }
    frames.delete(key);
    frames.set(key,entry);
    ctx.drawImage(entry.canvas,x,y,width,height);
    mark('runner',name,entry.heading);
}

export function drawActorFrame(ctx,entity,image,frame,x,y,width,height,reducedMotion=false) {
    const atlas=entity?.atlas;
    if (actor && atlas?.meta?.slug==='helia' && atlas.contours && frame.face && frame.trim) {
        const { data }=atlas.contours;
        const name=frame.contourName;
        const row=data.joints[data.world[name]];
        const lateral=data.joints[data.world[name.replace(/^world_[a-z]+_/,'world_e_')]];
        if (row && lateral) {
            const { trim }=frame;
            ctx.save();
            ctx.translate(x+trim.x*width/trim.w,y+trim.y*height/trim.h);
            ctx.scale(width/trim.w,height/trim.h);
            paintContour(ctx,row,frame.face,1,null,{name,lateral,reducedMotion});
            ctx.restore();
            return;
        }
    }
    drawOriginal(ctx,entity,image,frame,x,y,width,height,reducedMotion);
}
