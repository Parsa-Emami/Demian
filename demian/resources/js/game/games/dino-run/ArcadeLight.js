import { beam, cityEnabled, halo, lightTier, rainBehind } from '../../rendering2d/CityLight.js';

const windows = [.312,.447,.578,.731];
const lamps = [.077,.22,.41,.682,.967];
const support = {
    idle: [-2,-2,-2,-2,-2,-2,-2,-2],
    run: [23,17,11,3,-1,-3,-9,-18,-26,-29,-30,-6,24,22,23,23,24,18,12,3,-1,-3,-9,-18,-26,-29,-30,-6,24,22,23,23],
    sprint: [30,20,4,-6,-8,-20,-31,-35,-37,-42,-10,18,23,27,29,30,30,20,4,-6,-8,-20,-32,-35,-37,-42,-9,18,23,27,28,28],
    'run-start': [-2,-2,-2,8,15,23],
    'hard-landing': [5,9,11,11,12,22,23,23],
    'slide-enter': [-9,-9,-9,-9],
    takeoff: [11,4,-11,-14,-17,-20],
    slide: [-9,-9,-9,-9,-9,-9,-9,-9],
    land: [5,9,11,11,12,22,23,23],
    'slide-exit': [-9,-9,-2,0,-1,23,23,23,23,23],
};

export function runnerFoot(name) {
    const detail = /^side_(idle|run|run-start|sprint|takeoff|slide|land|hard-landing|slide-enter|slide-exit)(?:-\d)?_([ew])_(?:v169_)?(\d+)$/.exec(name);
    if (!detail) return 0;
    return (support[detail[1]][Number(detail[3])] ?? 0)*(detail[2] === 'w' ? -1 : 1)/192;
}

export function runnerPatch(ctx, avatar, name, x, ground, size, planted) {
    if (!cityEnabled || !planted) return;
    const dx = avatar.slug === 'helia' ? runnerFoot(name)*size : 0;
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
