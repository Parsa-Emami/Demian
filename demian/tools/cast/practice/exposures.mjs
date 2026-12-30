import { paint } from '../paint.mjs';

const live=new Map();
const frames=new Map();
const width=208,height=176,left=104,top=76;

export function clearExposures() {
    for (const pool of [live,frames]) {
        for (const {canvas} of pool.values()) canvas.width=canvas.height=0;
        pool.clear();
    }
}

export function paintExposure(ctx,actor,head,pose,interpolated) {
    const {a,b,c,d}=ctx.getTransform();
    if (Math.max(a*a+b*b,c*c+d*d)>1 || ctx.globalAlpha!==1
        || ctx.globalCompositeOperation!=='source-over' || ctx.shadowBlur || ctx.shadowOffsetX || ctx.shadowOffsetY
        || (ctx.filter && ctx.filter!=='none')) {
        return paint(ctx,actor,head,pose);
    }
    const pool=interpolated?live:frames;
    const key=JSON.stringify(pose);
    let entry=pool.get(key);
    if (entry) pool.delete(key);
    if (entry?.actor!==actor || entry.head!==head) {
        if (pool.size>=(interpolated?1:48)) {
            const first=pool.keys().next().value;
            entry=pool.get(first);
            pool.delete(first);
        }
        const canvas=entry?.canvas ?? document.createElement('canvas');
        if (!entry) {
            canvas.width=width;
            canvas.height=height;
        }
        const target=canvas.getContext('2d');
        target.setTransform(1,0,0,1,left,top);
        target.clearRect(-left,-top,width,height);
        target.imageSmoothingQuality='high';
        paint(target,actor,head,pose);
        entry={actor,head,canvas};
    }
    pool.set(key,entry);
    ctx.save();
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(entry.canvas,-left,-top);
    ctx.restore();
}
