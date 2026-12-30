import { beam, cityEnabled, halo, lightTier, rainBehind } from '../../rendering2d/CityLight.js';
import { classicRunnerPose, hasRunnerExposure } from '../../characters/motion/ClassicRunnerMotion.js';

const windows = [.312,.447,.578,.731];
const lamps = [.077,.22,.41,.682,.967];
const support = {
    'idle': [0,0,0,0,0,0,0,0],
    'run-start': [0,0,-1,0,4,-6],
    'run': [-6,20,-5,-5,-7,-9,-12,-25,-29,-31,-40,-41,-12,23,21,23,22,26,-8,-7,-8,-9,-13,-27,-32,-33,-38,-39,-13,23,22,23],
    'sprint': [23,25,-15,-14,-17,-33,-37,-54,-58,-66,-33,10,17,25,27,20,26,25,-22,-23,-28,-33,-34,-55,-62,-66,-26,-25,-19,-13,30,26],
    'slide-enter': [-7.5,-8.5,-7.5,-7.5],
    'slide': [-7.5,-8.5,-7.5,-7.5,-6.5,-7.5,-7.5,-6.5],
    'slide-exit': [-6.5,-5.5,-5.5,-7,-8,-8,-9,-8,-9,-9],
    'takeoff': [9,-6,-10,-12,-12,-11],
    'land': [1,3,5,7,8,7,23,-6],
    'hard-landing': [1,1,1,3,6,8,26,-6],
};

export function runnerFoot(name) {
    const detail = /^side_(idle|run|run-start|sprint|takeoff|slide|land|hard-landing|slide-enter|slide-exit)(?:-\d)?_([ew])_(?:v169_)?(\d+)$/.exec(name);
    if (!detail) return 0;
    return (support[detail[1]][Number(detail[3])] ?? 0)*(detail[2] === 'w' ? -1 : 1)/192;
}

const supportByFrame = new Map();

export function hannanehFoot(name) {
    if (supportByFrame.has(name)) return supportByFrame.get(name);
    if (!hasRunnerExposure(name)) return 0;
    const { mirror, legs } = classicRunnerPose(name);
    let total = 0, contact = 0;
    for (const [, , , , foot, roll] of legs) {
        const pitch = roll / 1000;
        const c = Math.cos(pitch), s = Math.sin(pitch);
        const floor = foot[1] + 6.85 * c + (pitch < 0 ? -5.4 : 12) * s;
        const weight = Math.max(0, 1 + floor / 2);
        const sole = 3.3 + Math.min(1, Math.max(-1, pitch * 5)) * 8.7;
        contact += weight * (foot[0] + sole * c - 6.85 * s);
        total += weight;
    }
    const x = total > 0 ? (mirror ? -1 : 1) * contact / (total * 160) : 0;
    supportByFrame.set(name, x);
    return x;
}

export function runnerSupport(avatar, name) {
    if (avatar.slug === 'helia' || (avatar.slug === 'hannaneh' && avatar.atlas?.classicRunner)) return runnerFoot(name);
    return avatar.slug === 'hannaneh' ? hannanehFoot(name) : 0;
}

export function runnerPatch(ctx, avatar, name, x, ground, size, planted) {
    if (!cityEnabled || !planted) return;
    const dx = runnerSupport(avatar, name) * size;
    ctx.save();
    ctx.fillStyle = '#190f2380';
    ctx.beginPath();
    ctx.ellipse(x+dx,ground,.075*size,Math.max(.8,size*.015),0,0,Math.PI*2);
    ctx.fill();
    ctx.restore();
}

export function litInterior(image) {
    if (!cityEnabled) return image;
    const plate = globalThis.document?.createElement('canvas');
    const ink = plate?.getContext('2d',{alpha:false});
    if (!ink) return image;
    plate.width = image.naturalWidth;
    plate.height = image.naturalHeight;
    ink.drawImage(image,0,0);
    arcadeLight(ink,0,plate.width,plate.height,plate.width,0,{reducedMotion:true});
    return plate;
}

export function arcadeLight(ctx,x,w,h,view,time,environment) {
    if (!cityEnabled) return;
    const light = lightTier(environment.tier);
    for (const lamp of lamps) {
        const u = x+w*lamp;
        if (u < -h*.17 || u > view+h*.17) continue;
        halo(ctx,u,h*.255,h*.13,h*.156,.42);
        halo(ctx,u,h*.824,h*.103,h*.029,.21);
    }
    const sun = x+w*.576;
    if (sun > -.4*h && sun < view+.4*h) {
        halo(ctx,sun,h*.35,h*.31,h*.28,.29);
        if (!light) beam(ctx,sun,h*.36,h*.51,h*.39,-.48,.21);
    }
    arcadeWeather(ctx,x,w,h,view,time,environment);
}

export function arcadeWeather(ctx,x,w,h,view,time,environment) {
    if (!cityEnabled || lightTier(environment.tier) || environment.reducedMotion) return;
    for (const pane of windows) {
        const u = x+w*pane;
        if (u < -.06*w || u > view+.06*w) continue;
        rainBehind(ctx,u-w*.047,h*.195,w*.094,h*.27,time,false,environment.tier);
    }
}
