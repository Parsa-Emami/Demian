import { halo, lightTier } from './CityLight.js';
import { rallyOn } from './RallySettings.js';

const tau = 2 * Math.PI;

export function stationLight(ctx, x, y, radius, color, active, time, quality, reduced) {
    const simple = lightTier(quality);
    ctx.save();
    ctx.translate(x, y);
    if (active && !simple && rallyOn('scattering')) {
        halo(ctx, 0, 0, radius * 2.2, radius * 1.06, .54, 0);
    }
    ctx.fillStyle = active ? '#164944bc' : '#18152e85';
    ctx.strokeStyle = color;
    ctx.lineWidth = active ? 1.6 : 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * .83, radius * .37, 0, 0, tau);
    ctx.fill();
    ctx.stroke();
    if (active && !simple) {
        ctx.save();
        ctx.scale(radius, radius * .45);
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            ctx.rotate(tau / 8);
            ctx.moveTo(.18, 0);
            ctx.quadraticCurveTo(.43, -.24, i % 2 ? .54 : .74, 0);
            ctx.quadraticCurveTo(.43, .24, .18, 0);
        }
        ctx.fillStyle = color;
        ctx.globalAlpha *= .7;
        ctx.fill();
        ctx.restore();
    }
    if (!simple || active) {
        ctx.beginPath();
        ctx.ellipse(0, 0, radius, radius * .5, 0, .18, Math.PI - .18);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, 0, radius, radius * .5, 0, Math.PI + .18, tau - .18);
        ctx.stroke();
        ctx.fillStyle = color;
        for (const sign of [-1, 1]) {
            const d = sign * radius;
            ctx.beginPath();
            ctx.moveTo(d, -radius * .14);
            ctx.lineTo(d + radius * .22, 0);
            ctx.lineTo(d, radius * .14);
            ctx.lineTo(d - radius * .22, 0);
            ctx.fill();
        }
        if (active && !simple && !reduced && rallyOn('motion')) {
            ctx.strokeStyle = '#fff8d7';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.ellipse(0, 0, radius, radius * .5, 0, time * 1.4, time * 1.4 + .56);
            ctx.stroke();
        }
    }
    ctx.restore();
}
