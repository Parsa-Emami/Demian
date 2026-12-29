import { rallyOn } from '../../../rendering2d/RallySettings.js';
import { halo } from '../../../rendering2d/CityLight.js';

const tau = 2 * Math.PI;
const bezels = new WeakMap();
const branches = new WeakMap();

function disc(ctx, radius, fill, edge, width) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, tau);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.strokeStyle = edge;
    ctx.lineWidth = width;
    ctx.stroke();
}

function bezel(ctx) {
    if (bezels.has(ctx)) return bezels.get(ctx);
    const tile = ctx.canvas.ownerDocument.createElement('canvas');
    tile.width = tile.height = 384;
    const ink = tile.getContext('2d');
    if (!ink) return null;
    ink.translate(192, 192);
    const gold = ink.createLinearGradient(-126, -140, 79, 164);
    for (const [p, c] of [[0,'#ffefae'], [.2,'#af7646'], [.39,'#ffda85'], [.6,'#815035'], [.8,'#d59748'], [1,'#fff0a2']]) gold.addColorStop(p, c);
    const glass = ink.createRadialGradient(-34, -50, 10, 0, 0, 168);
    glass.addColorStop(0, '#54858256');
    glass.addColorStop(.56, '#1047566b');
    glass.addColorStop(.85, '#0a283ebd');
    glass.addColorStop(1, '#2e1723de');
    disc(ink, 171, glass, '#2f1d25', 6);
    disc(ink, 169, null, gold, 3);
    disc(ink, 159, null, '#ffd486', 1.2);
    disc(ink, 132, null, gold, 4);
    disc(ink, 93, null, '#ffe1ad92', 1.8);
    const petal = new Path2D('M0 -162C-34 -153 -26 -125 0 -103C26 -125 34 -153 0 -162Z');
    const vein = new Path2D('M0 -160L0 -108Q24 -144 0 -160Z');
    const stem = new Path2D('M0 -160V-105M-15 -142L0 -125L15 -142M-10 -149L0 -139L10 -149');
    for (let i = 0; i < 16; i++) {
        ink.rotate(tau / 16);
        ink.fillStyle = i % 2 ? '#066765' : '#5a3127';
        ink.fill(petal);
        ink.lineWidth = 1.6;
        ink.strokeStyle = gold;
        ink.stroke(petal);
        ink.fillStyle = i % 2 ? '#42d1b3b0' : '#ecac50a6';
        ink.fill(vein);
        ink.strokeStyle = '#fff5bd88';
        ink.lineWidth = 1;
        ink.stroke(stem);
        ink.save();
        ink.rotate(tau / 32);
        ink.translate(0, -151);
        disc(ink, 4.1, '#ffebb3', '#7e4936', 1.5);
        ink.restore();
    }
    bezels.set(ctx, tile);
    return tile;
}

export function waystoneSetting(ctx, radius, awake, time) {
    if (radius < 25 || !ctx.canvas?.ownerDocument || !globalThis.Path2D) return;
    const image = bezel(ctx);
    if (!image) return;
    const r = radius * 1.245;
    ctx.save();
    if (rallyOn('occlusion')) halo(ctx, 0, .095 * r, 1.26 * r, 1.21 * r, .79, 2);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    ctx.globalAlpha *= awake ? .94 : .68;
    ctx.drawImage(image, -r, -r, r * 2, r * 2);
    if (awake && rallyOn('scattering')) {
        const phase = time && rallyOn('motion') ? time * .51 : 0;
        for (let i = 0; i < 2; i++) {
            const angle = phase + Math.PI * i;
            halo(ctx, r * .79 * Math.cos(angle), r * .79 * Math.sin(angle), .26 * r, .22 * r, .72, i);
        }
    }
    ctx.restore();
}

function canopyShadow(ctx) {
    if (branches.has(ctx)) return branches.get(ctx);
    const tile = ctx.canvas.ownerDocument.createElement('canvas');
    tile.width = 336;
    tile.height = 196;
    const ink = tile.getContext('2d');
    if (!ink) return null;
    const leaf = new Path2D('M0 0Q-19 -13 0 -35Q14 -16 0 0Z');
    ink.strokeStyle = '#1c132a';
    ink.fillStyle = '#17152b';
    for (let stem = 0; stem < 3; stem++) {
        ink.save();
        ink.translate(14 + stem * 14, 187);
        ink.rotate(-.93 + stem * .25);
        for (let i = 0; i < 8; i++) {
            ink.rotate(.22 - i * .025);
            ink.lineWidth = 4 - i * .45;
            ink.beginPath();
            ink.moveTo(0, 1);
            ink.lineTo(0, -34);
            ink.stroke();
            ink.translate(0, -32);
            for (const side of [-1, 1]) {
                ink.save();
                ink.rotate(side * (1.33 - i * .06));
                ink.scale(1 - i * .055, 1.44 - i * .09);
                ink.fill(leaf);
                ink.restore();
            }
        }
        ink.restore();
    }
    const fade = ink.createRadialGradient(151, 93, 26, 151, 93, 151);
    fade.addColorStop(0, '#17152b');
    fade.addColorStop(1, '#17152b00');
    ink.globalCompositeOperation = 'destination-in';
    ink.fillStyle = fade;
    ink.fillRect(0, 0, tile.width, tile.height);
    branches.set(ctx, tile);
    return tile;
}

export function dappledShade(ctx, cx, cy, scale, z, seconds, reduced) {
    if (!ctx.canvas?.ownerDocument || !globalThis.Path2D || !rallyOn('sky') || !rallyOn('shadows')) return;
    const shade = canopyShadow(ctx);
    if (!shade) return;
    const t = reduced || !rallyOn('motion') ? 0 : Math.sin(seconds * .63 + z) * .045;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.imageSmoothingQuality = 'low';
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, side);
        ctx.translate(-5.2, 2.8);
        ctx.rotate(t - .87);
        ctx.globalAlpha *= .28;
        ctx.drawImage(shade, -2.2, -3.2, 6.8, 4.2);
        ctx.restore();
    }
    ctx.restore();
}
