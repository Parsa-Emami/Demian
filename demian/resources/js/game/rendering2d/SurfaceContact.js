import { rallyOn } from './RallySettings.js';
import { cityEnabled, halo, lightTier } from './CityLight.js';
import { decodeContour } from './HeliaContours.js';
import { exposure, worldInterval } from './ClassicFootPlant.js';
import { projectWorldPose } from './HeliaWorldPose.js';
import { inside, radiusX, radiusZ, splashSlots } from '../shared/cafe/WetFloor.js';

let mirror;
const soles = new WeakMap();
const tau = 2*Math.PI;
const lifetime = .32;

export function surfacePath(ctx, at, rx, ry) {
    ctx.beginPath();
    ctx.ellipse(at.x,at.y,rx,ry,0,0,tau);
}

function drawRipples(ctx, camera, entity, light) {
    const pool = splashSlots(entity);
    if (!pool) return;
    const p = camera.pixelsPerUnit;
    for (const step of pool) {
        const age = (entity.presentationTime-step.time)/lifetime;
        if (!(age>=0 && age<1)) continue;
        const { mask, strength, drift } = step;
        const at = camera.worldToScreen(step);
        ctx.save();
        surfacePath(ctx,camera.worldToScreen(mask),p*radiusX(mask),p*radiusZ(mask));
        ctx.clip();
        ctx.globalAlpha *= (1-age)*.83;
        ctx.strokeStyle = ctx.fillStyle = '#ffedcf';
        ctx.lineWidth = Math.max(.8,p*.035);
        const size = (.09+.58*age)*p*strength;
        surfacePath(ctx,at,size,size*.46);
        ctx.stroke();
        const count = light ? 0 : Math.round(8*strength);
        for (let i=0; i<count; i++) {
            const u = at.x + (Math.cos(i*2.4)-drift*.52)*size;
            const v = at.y - (1-age)*age*(1.9-.3*(i%4))*strength*p;
            const d = Math.max(1,p*.059);
            ctx.fillRect(u,v,d,d);
        }
        ctx.restore();
    }
}

function support(atlas, name) {
    const frame = atlas?.frames?.[name];
    if (!frame || !atlas.contours?.data?.world) return 0;
    if (soles.has(frame)) return soles.get(frame);
    const anchor = exposure(atlas, name);
    if (!anchor) return 0;
    const { legs } = projectWorldPose(decodeContour(anchor.row), name, anchor.lateral);
    const a = legs[0][4], b = legs[1][4];
    const weight = Math.max(0, Math.min(1, .5 + (a[1] - b[1]) * .35));
    const dx = anchor.x - .5 + anchor.side * (a[0] * weight + b[0] * (1 - weight)) / 160;
    soles.set(frame, dx);
    return dx;
}

export function contactOffset(atlas, sample) {
    if (!sample) return 0;
    if (!(sample.progress > 0) || !atlas?.frames?.[sample.nextFrameName]) return support(atlas, sample.frameName);
    const { frameName, nextFrameName, progress } = worldInterval(atlas, sample);
    const from = support(atlas, frameName);
    return from + progress * (support(atlas, nextFrameName) - from);
}

function mirroredPose(ctx,m,paint,wave) {
    if (!mirror) {
        const canvas = ctx.canvas?.ownerDocument?.createElement('canvas');
        if (!canvas) return;
        canvas.width = 160;
        canvas.height = 96;
        const ink = canvas.getContext('2d');
        if (!ink) return;
        const fade = ink.createLinearGradient(0,0,0,96);
        fade.addColorStop(0,'#fff');
        fade.addColorStop(.52,'#ffffff8f');
        fade.addColorStop(1,'#ffffff00');
        mirror = { ink,fade };
    }
    const { ink,fade } = mirror;
    const { x,y } = m.screen;
    const width = m.frameWidth;
    const glaze = rallyOn('reflection');
    const height = m.frameHeight * (glaze ? .53 : .47);
    ink.clearRect(0,0,160,96);
    ink.save();
    ink.translate(80,0);
    ink.scale(160/width,-96*.38/height);
    ink.translate(-x,-y);
    paint(ink);
    ink.restore();
    ink.save();
    ink.globalCompositeOperation = 'destination-in';
    ink.fillStyle = fade;
    ink.fillRect(0,0,160,96);
    if (glaze) {
        ink.globalCompositeOperation = 'destination-out';
        ink.fillStyle = '#00000053';
        for (let i = 1; i < 7; i++) {
            ink.fillRect(0, i * 11 + 4 * Math.sin(i * 3.8 + wave), 160, i * .44);
        }
    }
    ink.restore();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    ctx.globalAlpha *= (glaze ? .51 : .36) / (1+m.jumpHeight*.65);
    ctx.drawImage(ink.canvas,x-width/2+wave,y,width,height);
}

export function floorDetail(ctx,camera,entity,sprite,quality,reduced,water,paint) {
    if (!cityEnabled) return;
    const { metrics:m,pose,frame } = sprite;
    const { x,y } = m.screen;
    const p = camera.pixelsPerUnit;
    const light = lightTier(quality);
    if (water?.length) {
        const mask = water.find(area => inside(area,pose.x,pose.z));
        if (mask && !light && m.jumpHeight < 2.8) {
            ctx.save();
            surfacePath(ctx,camera.worldToScreen(mask),radiusX(mask)*p,radiusZ(mask)*p);
            ctx.clip();
            const wave = Math.sin((entity.presentationTime ?? 0)*4+pose.x)*Math.min(.62,p*.016);
            mirroredPose(ctx,m,paint,reduced ? 0 : wave);
            ctx.restore();
        }
        if (!reduced) drawRipples(ctx,camera,entity,light);
    }
    if (m.jumpHeight > .01 || m.flight?.airborne || entity.grounded === false) return;
    const foot = m.anchorX + m.frameWidth*contactOffset(entity.atlas, sprite.exposure ?? sprite.sample ?? { frameName: frame?.contourName });
    if (!light && rallyOn('occlusion')) {
        halo(ctx,foot,y + .006*m.bodyHeight,m.bodyHeight*.18,m.bodyHeight*.045,.52,2);
    }
    halo(ctx,foot,y,m.bodyHeight*.112,Math.max(1.3,m.bodyHeight*.026),.84,2);
}
