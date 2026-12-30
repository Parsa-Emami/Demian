import { glassMask } from './ProjectedGlass.js';
import { skyRadiance } from './RallySky.js';
import { rallyOn } from './RallySettings.js';

export { rallyOn, rallyRevision } from './RallySettings.js';
export { paintMaterial } from './RallyMaterial.js';

const layers = new Map();
const clamp = x => Math.min(1,Math.max(0,x));
const tau = Math.PI * 2;

function bake(ctx, key, w, h, sample) {
    if (layers.has(key)) return layers.get(key);
    const canvas = ctx.canvas?.ownerDocument?.createElement?.('canvas');
    const ink = canvas?.getContext?.('2d');
    if (!ink?.createImageData) return;
    canvas.width = w;
    canvas.height = h;
    const frame = ink.createImageData(w,h);
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
        sample(frame.data,4*(x+y*w),(x+.5)/w,(y+.5)/h);
    }
    ink.putImageData(frame,0,0);
    layers.set(key,canvas);
    return canvas;
}

function stamp(ctx, image, x, y, w, h, alpha) {
    if (!image || !(alpha > 0 && w > 0 && h > 0)) return;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    ctx.globalAlpha *= clamp(alpha);
    ctx.drawImage(image,0,0,image.width,image.height,x,y,w,h);
    ctx.restore();
}

export function filmChannel(linear) {
    const x = Math.max(0,linear);
    const mapped = clamp((x * (2.51*x+.03)) / (x*(2.43*x+.59)+.14));
    return mapped <= .0031308 ? 12.92 * mapped : 1.055 * mapped ** (1 / 2.4) - .055;
}

let probe;
function sky(ctx, night, grade, fade) {
    probe ??= Float32Array.from(atob(skyRadiance), c => 2 ** (c.charCodeAt(0)/42) - 1);
    return bake(ctx,'sky'+night+grade+fade,64,28,(out,i,u,v) => {
        let bloom = 0;
        if (grade) {
            const x = Math.floor(u*64), y = Math.floor(v*28);
            for (let dy=-2;dy<=2;dy++) for (let dx=-2;dx<=2;dx++) {
                if (x+dx<0 || x+dx>=64 || y+dy<0 || y+dy>=28) continue;
                const radiance = probe[3*((y+dy)*64+x+dx)];
                bloom += Math.max(0,radiance-5) * .032 / (1 + dx*dx + dy*dy);
            }
        }
        const radius = Math.hypot((u-.64)*2, v-1);
        for (let c=0;c<3;c++) {
            const exposure = night ? [.008,.028,.064][c] : [.154,.125,.11][c];
            const value = (probe[i/4*3+c] + bloom) * exposure;
            out[i+c] = 255 * (grade ? filmChannel(value) : Math.sqrt(clamp(value)));
        }
        out[i+3] = 255 * clamp(.57 + .39 * v + .25 * (1-radius)) * (fade ? clamp((1-v)*1.9)**2 : 1);
    });
}

export function rallySky(ctx,x,y,w,h,alpha=1,night=false,fade=false) {
    if (!rallyOn('sky') || !(w>0 && h>0)) return;
    stamp(ctx,sky(ctx,!!night,rallyOn('grade'),!!fade),x,y,w,h,alpha);
}

export function sunGlow(ctx,x,y,rx,ry,alpha,night=false) {
    if (!rallyOn('scattering') || !(rx>0 && ry>0)) return;
    const image = bake(ctx,night ? 'cold' : 'warm',64,32,(out,i,u,v) => {
        const edge = clamp(1 - Math.hypot(2*u-1,2*v-1));
        out[i] = night ? 111 : 255;
        out[i+1] = night ? 194 : 170+77*edge;
        out[i+2] = night ? 255 : 86+106*edge;
        out[i+3] = 255 * edge * edge * (1.35 - .35*edge);
    });
    stamp(ctx,image,x-rx,y-ry,rx*2,ry*2,alpha);
}

function shaft(ctx, night) {
    return bake(ctx,night ? 'moonbeam' : 'sunbeam',64,96,(out,i,u,v) => {
        const angle = (u-.5)/(.28+.72*v);
        const falloff = clamp(1-4*angle*angle);
        const mask = .7 + .19*Math.sin(37*angle) + .11*Math.sin(61*angle);
        const jitter = (i*.618034)%1;
        let density = 0;
        for (let j=0;j<30;j++) {
            const t = (j+jitter)/30;
            const fog = .55 + .26*Math.sin(9*v+7*t) + .19*Math.sin(24*u+4*t+v*5);
            density += fog * (1-.45*t);
        }
        out[i] = night ? 138 : 255;
        out[i+1] = night ? 202 : 220;
        out[i+2] = night ? 255 : 148;
        out[i+3] = 255 * clamp(density/13 * mask * falloff * Math.min(v*13,1) * (1-v));
    });
}

export function floorProjection(ctx, motif, x, y, width, height, alpha, night = false) {
    if (!rallyOn('grade') || !rallyOn('reflection') || globalThis.navigator?.connection?.saveData
        || !(width > 0 && height > 0 && alpha > 0) || !Number.isFinite(width + height + x + y + alpha)) return;
    const key = 'projection:' + motif + (night ? ':moon' : ':sun');
    let plate = layers.get(key);
    if (!plate) {
        const sample = glassMask(motif, night);
        if (!sample) return;
        plate = bake(ctx, key, 96, 48, sample);
    }
    stamp(ctx, plate, x - width / 2, y - height / 2, width, height, alpha);
}

export function lightShaft(ctx,x,y,width,height,lean,alpha=1,night=false,motif=null) {
    if (!rallyOn('volumetric') || !ctx.transform || !(width>0 && height>0)) return;
    const image = shaft(ctx,!!night);
    if (!image) return;
    ctx.save();
    ctx.transform(1,0,lean/height,1,x,y);
    stamp(ctx,image,-width/2,0,width,height,alpha);
    if (motif) floorProjection(ctx, motif, 0, height * .88, width, Math.min(height * .24, width * .5), alpha * .57, night);
    ctx.restore();
}

function corners(ctx,night) {
    return bake(ctx,night ? 'indigo' : 'amber',128,96,(out,i,u,v) => {
        const x = 2*u-1, y = 2*v-1;
        const edge = clamp((Math.abs(x)-.06)*1.1) ** 1.28 * clamp((Math.abs(y)-.06)*1.1) ** 1.45;
        const rim = Math.max(0,Math.abs(x)-.82) * 1.4;
        const key = clamp((.34+.42*x-.42*y) * (night ? .32 : 1) - edge*.26);
        const n = Math.imul(i+3,0x45d9f3b);
        const grain = (((n ^ n>>>13) * 7919) & 255) * .21 - 27;
        out[i] = 255 * filmChannel(.012 + key**3 * 1.6 + Math.max(x,0)*rim) + grain;
        out[i+1] = 255 * filmChannel(.035 + key**2 * .42) + grain;
        out[i+2] = 255 * filmChannel(.102 + key * .08 + Math.max(-x,0)*rim) + grain;
        out[i+3] = 97 * edge;
    });
}

export function finishRally(ctx,w,h,time,night=false,reduced=false,quality) {
    if (!rallyOn('grade') || !(w>0 && h>0)) return;
    const image = corners(ctx,!!night);
    if (!image) return;
    const lite = quality === 'performance' || globalThis.navigator?.connection?.saveData;
    const phase = reduced || lite || !Number.isFinite(time) ? 0 : Math.floor(time*24);
    ctx.save();
    ctx.globalAlpha *= lite ? .67 : 1;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    const sx = phase & 1, sy = (phase >>> 1) & 1;
    const width = w*.18, height = h*.23;
    ctx.drawImage(image,sx,sy,62,46,0,0,width,height);
    ctx.drawImage(image,66-sx,sy,62,46,w-width,0,width,height);
    ctx.drawImage(image,sx,50-sy,62,46,0,h-height,width,height);
    ctx.drawImage(image,66-sx,50-sy,62,46,w-width,h-height,width,height);
    ctx.restore();
}

export function contactShade(ctx,x,y,rx,ry,alpha,cast=0) {
    if (!rallyOn(cast ? 'shadows' : 'occlusion') || !(rx>0 && ry>0)) return;
    const shade = bake(ctx,'shade',80,48,(out,i,u,v) => {
        const d = clamp(1 - (2*u-1)**2 - (2*v-1)**2);
        out[i] = 14;
        out[i+1] = 10;
        out[i+2] = 31;
        out[i+3] = 255 * d*d;
    });
    if (cast && ctx.transform) {
        ctx.save();
        ctx.transform(1,0,cast,1,x,y);
        stamp(ctx,shade,-rx,-ry,2*rx,2*ry,alpha);
        ctx.restore();
    } else stamp(ctx,shade,x-rx,y-ry,2*rx,2*ry,alpha);
}

export function sparks(ctx,x,y,span,time,intensity,night=false) {
    if (!rallyOn('particles') || !Number.isFinite(time) || !(intensity > 0 && span > 0)) return;
    ctx.save();
    const strength = ctx.globalAlpha * clamp(intensity);
    for (let i=0;i<15;i++) {
        const k = i%3;
        const t = (time * (1.3 + k*.7) + i*.618034) % 1;
        const px = x - span * (1-Math.exp(-2.2*t))*(.2+.8*((i*17)%19)/19);
        const py = y - span * ((.3+.11*k)*t - .55*t*t);
        const size = span * (.012 + .009*k);
        ctx.globalAlpha = strength * (1-t) * (k ? 1 : .45);
        ctx.fillStyle = k===2 ? '#ffbd6c' : night ? '#a5dcff' : '#fff3ca';
        ctx.fillRect(px,Math.min(y-size,py),size*(k===0 ? 4 : 1),size);
    }
    ctx.restore();
}
