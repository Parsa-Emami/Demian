import { paint } from '../paint.mjs';

const live=new Map();
const frames=new Map();
const width=208,height=176,left=104,top=76;
const castDensity=1.25;

export function clearExposures() {
    for (const pool of [live,frames]) {
        for (const {canvas} of pool.values()) canvas.width=canvas.height=0;
        pool.clear();
    }
}

export function paintExposure(ctx,actor,head,pose,interpolated) {
    const {a,b,c,d}=ctx.getTransform();
    const scaleSquared=Math.max(a*a+b*b,c*c+d*d);
    if (scaleSquared>(interpolated?castDensity*castDensity:1) || ctx.globalAlpha!==1
        || ctx.globalCompositeOperation!=='source-over' || ctx.shadowBlur || ctx.shadowOffsetX || ctx.shadowOffsetY
        || (ctx.filter && ctx.filter!=='none')) {
        return paint(ctx,actor,head,pose);
    }
    const pool=interpolated?live:frames;
    const key=JSON.stringify(pose);
    let entry=pool.get(key);
    const hit=entry?.actor===actor && entry.head===head;
    if (scaleSquared>1 && (!hit || scaleSquared>entry.density*entry.density)) {
        return paint(ctx,actor,head,pose);
    }
    const castMask=interpolated && ctx.canvas.width===128 && ctx.canvas.height===256;
    const density=castMask?castDensity:1;
    if (entry) pool.delete(key);
    if (!hit || entry.density<density) {
        if (pool.size>=(interpolated?1:48)) {
            const first=pool.keys().next().value;
            entry=pool.get(first);
            pool.delete(first);
        }
        const canvas=entry?.canvas ?? document.createElement('canvas');
        if (canvas.width!==width*density || canvas.height!==height*density) {
            canvas.width=width*density;
            canvas.height=height*density;
        }
        const target=canvas.getContext('2d');
        target.setTransform(density,0,0,density,left*density,top*density);
        target.clearRect(-left,-top,width,height);
        target.imageSmoothingQuality='high';
        paint(target,actor,head,pose);
        entry={actor,head,canvas,density};
    }
    pool.set(key,entry);
    ctx.save();
    ctx.imageSmoothingQuality='high';
    if (entry.density===1) ctx.drawImage(entry.canvas,-left,-top);
    else ctx.drawImage(entry.canvas,-left,-top,width,height);
    ctx.restore();
}
