import { glint } from '../../rendering2d/CutGlass.js';
import { rallyOn } from '../../rendering2d/RallySettings.js';
import { halo } from '../../rendering2d/CityLight.js';

const turn = 2 * Math.PI;

export function dialBounds(width, height, floor) {
    const depth = height - floor;
    if (!(width > 0 && depth > 36)) return null;
    const radius = Math.min(width * .448, depth * 1.93);
    const rise = Math.min(radius * .315, depth * .30);
    return { radius, rise, y: floor + rise + Math.min(18, depth * .09) };
}

function inlaidDial(ctx, gold, tint) {
    const brass = ctx.createLinearGradient(-100, 0, 100, 0);
    for (const [offset, color] of [[0, '#805335'], [.18, gold], [.33, '#a26b43'],
        [.55, '#ffefbc'], [.73, '#805137'], [.91, gold], [1, '#9f6533']]) brass.addColorStop(offset, color);
    const glass = ctx.createRadialGradient(-8, -14, 0, 0, 0, 101);
    glass.addColorStop(0, tint + '77');
    glass.addColorStop(.3, '#153749dc');
    glass.addColorStop(.76, '#0c1b30bb');
    glass.addColorStop(1, '#050b1bc4');
    ctx.strokeStyle = brass;
    ctx.beginPath();
    ctx.arc(0, 0, 100, 0, turn);
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.lineWidth = .85;
    ctx.stroke();
    ctx.lineWidth = .44;
    ctx.beginPath();
    for (const r of [103, 98, 94, 81, 79, 62, 29, 24, 10]) {
        ctx.moveTo(r, 0);
        ctx.arc(0, 0, r, 0, turn);
    }
    for (let i = 0; i < 96; i++) {
        ctx.rotate(turn / 96);
        ctx.moveTo(93, 0);
        ctx.lineTo(i % 4 ? 90 : 85, 0);
        if (i % 8) continue;
        ctx.moveTo(79, 0);
        ctx.quadraticCurveTo(51, 22, 24, 0);
        ctx.quadraticCurveTo(51, -22, 79, 0);
    }
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
        ctx.rotate(turn / 12);
        const size = i % 3 ? 51 : 76;
        ctx.fillStyle = i % 3 ? tint + '99' : brass;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(size, 0);
        ctx.lineTo(20, 6);
        ctx.fill();
        ctx.fillStyle = '#143448';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(size, 0);
        ctx.lineTo(20, -6);
        ctx.fill();
        ctx.fillStyle = tint;
        ctx.beginPath();
        ctx.arc(87, 0, i % 3 ? 1.8 : 2.4, 0, turn);
        ctx.fill();
    }
    ctx.fillStyle = '#0b192b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, turn);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, turn);
    ctx.fill();
}

export function paintObservatory(ctx, width, height, floor, padding, court, gold) {
    const bounds = dialBounds(width, height, floor);
    if (!bounds || !court || !rallyOn('grade')) return;
    const { radius, rise, y } = bounds;
    const { accent, ink } = court;
    const center = width / 2 + padding;
    const depth = height - floor;
    ctx.save();
    ctx.translate(center, floor);
    const marble = ctx.createLinearGradient(0, 0, 0, depth);
    marble.addColorStop(0, '#14273800');
    marble.addColorStop(.11, ink + '91');
    marble.addColorStop(.32, '#102439ed');
    marble.addColorStop(.62, '#08101f');
    marble.addColorStop(1, '#040813');
    ctx.fillStyle = marble;
    ctx.fillRect(-center, 0, center * 2, depth);
    if (rallyOn('normals')) {
        ctx.lineWidth = .85;
        ctx.strokeStyle = gold + '40';
        ctx.beginPath();
        for (let i = -8; i <= 8; i++) {
            ctx.moveTo(radius * .16 * i, 2);
            ctx.lineTo(radius * .62 * i, depth);
        }
        for (const t of [.096,.16,.27,.43,.67,.98]) {
            ctx.moveTo(-center, depth * t);
            ctx.lineTo(center, depth * t);
        }
        ctx.stroke();
    }
    if (rallyOn('reflection')) {
        for (const sign of [-1, 1]) {
            const x = sign * width * .358;
            halo(ctx, x, depth * .19, radius * .25, depth * .22, .25);
            for (let j = 0; j < 31; j++) {
                const t = j / 31;
                const extent = radius * (.05 + .043 * Math.sin(j * 79)) * (1 - t);
                ctx.fillStyle = j % 3 ? gold + '54' : '#d9ffff47';
                ctx.fillRect(x * (1 + .28 * t) - extent, (t * t * .42 + .018) * depth, extent * 2, .85);
            }
        }
    }
    ctx.translate(0, y - floor);
    if (rallyOn('scattering')) halo(ctx, 0, 0, radius * 1.22, rise * 1.85, .23, 1);
    ctx.scale(radius / 100, rise / 100);
    ctx.globalAlpha *= .8;
    inlaidDial(ctx, gold, accent);
    ctx.restore();
    return bounds;
}

export function movingGleam(ctx, bounds, center, tick, reduced) {
    if (!bounds || reduced || !rallyOn('motion') || !rallyOn('roughness')) return;
    const { radius, rise, y } = bounds;
    const angle = tick * .005 + .52;
    const dx = radius * Math.cos(angle);
    const dy = rise * Math.sin(angle);
    const size = Math.min(9, radius * .039);
    glint(ctx, center + dx, y + dy, size, false, .54);
    glint(ctx, center - dx * .79, y - dy * .79, size * .65, true, .44);
}
