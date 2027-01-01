import { rallyOn } from './RallySettings.js';
import { lightTier } from './CityLight.js';

const trims = {
    jump: '#ffcb76', short: '#ffdca4', double: '#ff9b79', duck: '#94eee9', run: '#dbefa3',
};

function marker(ctx, x, width, action) {
    const color = trims[action];
    if (!color || width < 20) return;
    const radius = Math.min(18, width * .5);
    ctx.save();
    ctx.translate(x + width / 2, 11);
    ctx.fillStyle = '#110e22e6';
    ctx.strokeStyle = color;
    ctx.lineWidth = .85;
    ctx.beginPath();
    ctx.moveTo(-radius, 0);
    ctx.lineTo(-radius + 6, -7.5);
    ctx.lineTo(radius - 6, -7.5);
    ctx.lineTo(radius, 0);
    ctx.lineTo(radius - 6, 7.5);
    ctx.lineTo(-radius + 6, 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    for (const side of [-1, 1]) ctx.fillRect(side * (radius - 5) - 1, -1, 2, 2);
    if (action === 'duck') ctx.rotate(Math.PI);
    if (action === 'run') ctx.rotate(Math.PI / 2);
    ctx.lineWidth = 2.1;
    ctx.lineJoin = 'round';
    const twice = action === 'double';
    const rise = action === 'short' ? 2.8 : twice ? 3.5 : 5.6;
    ctx.beginPath();
    for (let i = 0; i < (twice ? 2 : 1); i++) {
        const y = (twice ? i * 5 - 2.5 : 0) + rise / 2;
        ctx.moveTo(-6, y);
        ctx.lineTo(0, y - rise);
        ctx.lineTo(6, y);
    }
    ctx.stroke();
    if (action === 'short') ctx.fillRect(-5, -4.8, 10, 1.5);
    ctx.restore();
}

export function railEnds(ctx, x, y, width, supported, accent) {
    const span = Math.min(14, width * .22);
    ctx.save();
    ctx.translate(x, y);
    for (const side of [0, 1]) {
        if (side) { ctx.translate(width, 0); ctx.scale(-1, 1); }
        ctx.fillStyle = '#0a192a';
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.lineTo(span * 1.3, 2);
        ctx.lineTo(span, 11);
        ctx.lineTo(3, 16);
        ctx.lineTo(0, 12);
        ctx.fill();
        ctx.fillStyle = supported ? '#fff8c5' : accent;
        ctx.fillRect(0, 0, span, supported ? 3 : 2);
        ctx.fillRect(0, 2, 2, 8);
        ctx.fillRect(4, 6, 3, 3);
        ctx.fillStyle = '#fbba6d';
        ctx.fillRect(3, 12, 3, 1.6);
    }
    if (supported) {
        ctx.fillStyle = '#68fcd7';
        ctx.fillRect(span, 0, width - 2 * span, 1.7);
    }
    ctx.restore();
}

export function trackSigns(ctx, game, frame, ground) {
    const { width, shift, scale, environment, model } = game;
    if (!(scale > 0) || frame.y < 0 || lightTier(environment.tier) || !rallyOn('normals')) return;
    const west = -shift / scale, east = (width - shift) / scale;
    ctx.save();
    ctx.translate(shift, ground);
    ctx.scale(scale, scale);
    for (const item of frame.obstacles ?? []) {
        if (item.x > east || item.x + item.w < west || item.appearance === 'awning') continue;
        marker(ctx, item.x, item.w, item.response);
    }
    for (const gap of frame.gaps ?? []) {
        if (gap.x - 36 > east || gap.x + gap.w + 22 < west) continue;
        marker(ctx, gap.x - 36, 32, gap.double ? 'double' : 'jump');
        ctx.fillStyle = '#a2ffdb';
        ctx.fillRect(gap.x + gap.w, 0, 22, 2);
        ctx.fillRect(gap.x + gap.w, 2, 3, 8);
    }
    for (const lift of frame.platforms ?? []) {
        if (lift.x > east || lift.x + lift.w < west) continue;
        const supported = model?.grounded && model.body.surface === lift.anchor;
        railEnds(ctx, lift.x, -lift.y, lift.w, supported, '#7cdcd4');
    }
    ctx.restore();
}
