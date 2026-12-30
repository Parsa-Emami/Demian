import { paneCast } from './PrismLight.js';
import { coastline } from '../../rendering2d/CaspianBeacon.js';
import { glint } from '../../rendering2d/CutGlass.js';
import { harborWindow } from './Harbor.js';
import { contactShade, floorProjection, lightShaft, paintMaterial, rallyOn, rallySky, sparks, sunGlow } from '../../rendering2d/RallyLight.js';
import { lightTier } from '../../rendering2d/CityLight.js';

const panes = [.312,.447,.578,.731];
const sconces = [[47, 70], [135, 65], [250, 66], [415, 65], [570, 45], [592, 70]];

export function lampReflections(ctx, x, w, h, view, night, reduced) {
    if (!rallyOn('reflection') || h < 90) return;
    const steady = reduced || !rallyOn('motion');
    const unit = h / 256;
    for (const [u, v] of sconces) {
        const lamp = x + w * u / 612;
        if (lamp < -unit * 12 || lamp > view + unit * 12) continue;
        const phase = steady ? 0 : (lamp - view * .5) / h;
        const shine = steady ? .56 : .33 + .55 / (1 + phase * phase * 25);
        glint(ctx, lamp, v * unit, unit * (v === 45 ? 5 : 10), false, shine);
        ctx.save();
        ctx.globalAlpha *= shine * (.6 + .34 * night);
        ctx.fillStyle = '#ffdb8d';
        for (let i = 0; i < 6; i++) {
            const length = unit * (3 + 2.4 * Math.sin(i * 11 + phase * 7));
            const offset = unit * 2 * Math.cos(i * 7 - phase * 4);
            ctx.fillRect(lamp + offset - length, unit * (211 + i * 1.49), length * 2, unit * .55);
            ctx.globalAlpha *= .8;
        }
        ctx.restore();
    }
}

export function windowRelief(ctx, x, w, h, view, night, environment) {
    const lite = lightTier(environment.tier);
    for (let i=0;i<panes.length;i++) {
        const px = x + w * panes[i];
        if (px < -.32*h || px > view+.32*h) continue;
        const dusk = i===0 ? 1 : night;
        if (!lite && environment.cinema) paneCast(ctx, px, h, view, dusk, environment.reducedMotion);
        const drift = (.46-panes[i])*h*.84;
        if (dusk < 1) lightShaft(ctx,px,.205*h,.33*h,.66*h,drift,.55*(1-dusk));
        if (dusk > 0) lightShaft(ctx,px,.205*h,.33*h,.66*h,drift,.55*dusk,true);
        if (!lite) {
            contactShade(ctx,px+.084*w,.768*h,.14*h,.046*h,.51);
            contactShade(ctx,px+drift,.823*h,.058*h,.046*h,.49,i%2 ? -2.4 : 2.4);
            if (dusk < 1) sunGlow(ctx,px,.411*h,.169*h,.21*h,.54*(1-dusk));
            if (dusk > 0) sunGlow(ctx,px,.411*h,.169*h,.21*h,.54*dusk,true);
            if (rallyOn('sky') && ctx.clip) {
                ctx.save();
                ctx.beginPath();
                ctx.rect(px-.039*w,.222*h,.078*w,.267*h);
                ctx.clip();
                if (night < 1) rallySky(ctx,px-.17*w,.17*h,.26*w,.315*h,.24*(1-night));
                if (night > 0) rallySky(ctx,px-.17*w,.17*h,.26*w,.315*h,.24*night,true);
                ctx.restore();
            }
        }
        if (!lite && environment.cinema && rallyOn('sky')) {
            if (dusk < 1) floorProjection(ctx, 'harbor', px + drift, .835 * h, .41 * h, .088 * h, .4 * (1 - dusk));
            if (dusk > 0) floorProjection(ctx, 'harbor', px + drift, .835 * h, .41 * h, .088 * h, .4 * dusk, true);
        }
        if (rallyOn('reflection')) {
            ctx.save();
            ctx.fillStyle = dusk > .5 ? '#b5dbff' : '#ffde8a';
            for (let j=0;j<7;j++) {
                const rx = (.016+.012*Math.cos(j*16))*h;
                ctx.globalAlpha = .32*(1-j/7);
                ctx.fillRect(px-rx,h*(.837+j*.003),rx*2,.0016*h);
            }
            ctx.restore();
        }
    }
    if (!lite && rallyOn('sky')) harborWindow(ctx, x, w, h, view, environment.reducedMotion, coastline);
    if (!lite && environment.cinema) lampReflections(ctx, x, w, h, view, night, environment.reducedMotion);
}

export function runningFloor(ctx,game,frame,ground,view,scale) {
    const { environment, model } = game;
    if (lightTier(environment.tier)) return;
    const distance = environment.reducedMotion ? 0 : frame.distance * scale;
    const strip = 18 * scale;
    const useful = Math.min(view, ground*2.7);
    const origin = -distance % (128 * scale);
    paintMaterial(ctx,0,ground-strip,useful,strip,{kind:'wood',scale,offsetX:origin,offsetY:ground,alpha:.86});
    if (environment.reducedMotion || model.status !== 'running' || !rallyOn('motion')) return;
    const travel = Math.min(useful*.08, model.speed/60*scale);
    ctx.save();
    ctx.fillStyle = '#ffdb91';
    for (let i=0;i<18;i++) {
        const depth = .32+.68*(i%4)/3;
        const x = ((i*114.5*scale-distance*depth)%useful+useful)%useful;
        ctx.globalAlpha = depth*.33;
        ctx.fillRect(x,ground-strip*(1-depth*.94),travel*depth*3,Math.max(.5,.8*scale));
    }
    ctx.restore();
}

export function stepLight(ctx, model, environment, x, y, size, grounded) {
    if (!grounded) return;
    contactShade(ctx,x,y,.245*size,.036*size,.62);
    contactShade(ctx,x-.12*size,y-.025*size,.27*size,.05*size,.48,-2.5);
    if (!environment.reducedMotion && !lightTier(environment.tier) && model.status === 'running') {
        sparks(ctx,x-size*.08,y,size*(model.duck ? .75 : .46),model.time,model.duck ? .95 : .72);
    }
}
