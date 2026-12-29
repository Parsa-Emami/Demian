import { relayLens } from './RelayLens.js';
import { lightTier } from '../../rendering2d/CityLight.js';
import { glint } from '../../rendering2d/CutGlass.js';
import { rallyOn } from '../../rendering2d/RallySettings.js';

export function circuitTrim(ctx, rect, unit, dark, quality, seconds = 0, cinema = false) {
    if (unit < 8 || lightTier(quality) || !rallyOn('normals')) return;
    const left = rect.x + rect.width * .5;
    const depth = rect.height / unit;
    ctx.save();
    ctx.translate(left, rect.y);
    ctx.scale(unit, unit);
    ctx.strokeStyle = dark ? '#93bcff75' : '#ffc072a1';
    ctx.fillStyle = dark ? '#122643b8' : '#593122ba';
    ctx.lineWidth = .064;
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.beginPath();
        for (const offset of [0, .23]) {
            ctx.moveTo(6.485 + offset, 0);
            ctx.lineTo(6.485 + offset, 1.5);
            ctx.lineTo(4.485 + offset, 3.5);
            ctx.lineTo(4.485 + offset, depth - 3.5);
            ctx.lineTo(6.485 + offset, depth - 1.5);
            ctx.lineTo(6.485 + offset, depth);
        }
        if (cinema && rallyOn('occlusion')) {
            ctx.save();
            ctx.strokeStyle = '#0609239c';
            ctx.lineWidth = .19;
            ctx.stroke();
            ctx.restore();
        }
        ctx.stroke();
        if (!dark && seconds > 0 && rallyOn('motion')) {
            ctx.save();
            ctx.lineCap = 'round';
            ctx.lineDashOffset = side * (seconds * 3 % 8);
            ctx.setLineDash([.82, 7.18]);
            ctx.lineWidth = .32;
            ctx.strokeStyle = '#ffae463b';
            ctx.stroke();
            ctx.lineWidth = .071;
            ctx.strokeStyle = '#fff0b6';
            ctx.stroke();
            ctx.restore();
        }
        for (const level of [.25, .75]) {
            ctx.save();
            ctx.translate(4.6, depth * level);
            const lens = cinema && relayLens(ctx, dark);
            if (lens) {
                ctx.strokeStyle = dark ? '#a4e8ff' : '#fff4c8';
                ctx.lineCap = 'round';
            } else {
                ctx.beginPath();
                ctx.ellipse(0, 0, .67, .67, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            }
            ctx.lineWidth = .14;
            ctx.beginPath();
            ctx.moveTo(0, -.55);
            ctx.lineTo(0, -.27);
            ctx.lineTo(dark ? .35 : 0, .21);
            ctx.moveTo(0, .21);
            ctx.lineTo(0, .55);
            ctx.stroke();
            if (cinema) {
                ctx.lineWidth = .092;
                ctx.strokeStyle = dark ? '#93c8ff94' : '#ffe4a3c4';
                ctx.beginPath();
                for (let i = 0; i < 4; i++) {
                    const start = i * Math.PI * .5 + .31;
                    ctx.moveTo(.83 * Math.cos(start), .83 * Math.sin(start));
                    ctx.ellipse(0, 0, .83, .83, 0, start, start + .95);
                }
                ctx.stroke();
                if (!dark && rallyOn('reflection')) {
                    const pulse = rallyOn('motion') ? Math.cos(seconds * 2.4 + side * level * Math.PI) : 0;
                    glint(ctx, lens ? -.31 : 0, lens ? -.27 : 0, lens ? .36 : .54, false, .69 + .28 * pulse);
                }
            }
            ctx.restore();
        }
        ctx.restore();
    }
    ctx.restore();
}
