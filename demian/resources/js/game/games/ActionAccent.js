import { rallyOn } from '../rendering2d/RallySettings.js';

const quarter = Math.PI / 2;

export function frameStation(ctx, x, y, radius, color, seconds, reduced) {
    if (!(radius > 0) || !Number.isFinite(x + y + radius)) return;
    const pulse = reduced || !rallyOn('motion') ? 0 : Math.sin(seconds * 3);
    const r = radius * (1 + .035 * pulse);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, .6);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
        const angle = quarter * i;
        ctx.moveTo(Math.cos(angle - .42) * r, Math.sin(angle - .42) * r);
        ctx.arc(0, 0, r, angle - .42, angle + .42);
    }
    const weight = Math.max(1.2, Math.min(3, r / 22));
    ctx.lineWidth = weight * 2.5;
    ctx.strokeStyle = '#152235b3';
    ctx.stroke();
    ctx.lineWidth = weight;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = '#fff4c8';
    const mark = weight * 1.65;
    for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(r - mark, 0);
        ctx.lineTo(r, -mark);
        ctx.lineTo(r + mark, 0);
        ctx.lineTo(r, mark);
        ctx.fill();
        ctx.rotate(quarter);
    }
    ctx.restore();
}

export function contactFan(ctx, x, y, radius, age, tint) {
    if (!(age >= 0 && age < 1) || !rallyOn('particles') || !rallyOn('motion')) return;
    const fade = 1 - age;
    const spread = 1 - fade * fade;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha *= .88 * fade;
    ctx.lineWidth = Math.max(.85, radius * .048);
    ctx.lineCap = 'round';
    ctx.strokeStyle = tint;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
        const side = i % 2 ? 1 : -1;
        const height = 1 + (i >> 1);
        const dx = radius * side * (.18 + spread * (1.3 - height * .21));
        const dy = -radius * (.035 + height * .65 * age * fade);
        ctx.moveTo(dx, dy);
        ctx.lineTo(dx + side * radius * fade * .13, dy - radius * fade * .022 * height);
    }
    ctx.stroke();
    ctx.restore();
}
