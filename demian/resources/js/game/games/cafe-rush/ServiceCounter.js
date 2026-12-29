import { lightTier } from '../../rendering2d/CityLight.js';
import { glint } from '../../rendering2d/CutGlass.js';
import { contactShade } from '../../rendering2d/RallyLight.js';
import { rallyOn } from '../../rendering2d/RallySettings.js';
import { FOYER } from '../open-world/render/FoyerLayout.js';
import { SALON_PIECES } from '../open-world/render/SalonLayout.js';
import { steam } from '../open-world/render/SalonCanvas.js';

const bars = [SALON_PIECES.find(piece => piece.kind === 'espresso'), FOYER.returnCounter];
const surfaces = new WeakMap();
const turn = Math.PI * 2;

function tray(ctx, color, x, y, width, height, radius) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
}

function disc(ctx, color, x, y, radius, depth = radius) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, radius, depth, 0, 0, turn);
    ctx.fill();
}

function brewer(ctx, brass) {
    tray(ctx, '#0a1e28', 8, 24, 144, 143, 13);
    tray(ctx, brass, 10, 23, 140, 119, 12);
    tray(ctx, '#083036', 14, 28, 132, 105, 10);
    tray(ctx, '#265458', 16, 31, 128, 65, 8);
    for (const x of [47, 113]) {
        disc(ctx, '#101623', x, 64, 27);
        disc(ctx, brass, x, 61, 26);
        disc(ctx, '#fce6b6', x, 61, 21);
        for (let i = -4; i <= 4; i++) {
            const a = i * .44;
            disc(ctx, i >= 3 ? '#b24b36' : '#412435', x + Math.sin(a) * 17, 61 - Math.cos(a) * 17, 1.6);
        }
        ctx.fillStyle = '#8d2e34';
        ctx.beginPath();
        ctx.moveTo(x - 3, 63);
        ctx.lineTo(x + (x < 80 ? -11 : 12), 49);
        ctx.lineTo(x + 3, 65);
        ctx.fill();
        disc(ctx, '#2d2334', x, 62, 4);
        tray(ctx, brass, x - 20, 116, 40, 36, 8);
        tray(ctx, '#3c1b26', x - 16, 125, 32, 6, 2);
        tray(ctx, '#ffc96f', x - 5, 146, 10, 14, 3);
    }
    for (let i = 0; i < 15; i++) tray(ctx, '#cf9661', 24 + 8 * i, 96, 3, 10, 1);
    tray(ctx, '#100e1e', 12, 175, 136, 124, 9);
    for (let y = 184; y < 298; y += 9) tray(ctx, '#4f5d56', 19, y, 122, 3, 1);
    for (const x of [47, 113]) {
        disc(ctx, '#160e1fd0', x, 218, 32, 29);
        disc(ctx, '#f2c481', x, 207, 30, 27);
        disc(ctx, '#a46648', x, 207, 26, 24);
        disc(ctx, '#fff1ce', x, 204, 22, 21);
        disc(ctx, '#713525', x, 204, 18, 17);
        for (let j = 0; j < 3; j++) {
            const k = 7 - j * 1.4;
            for (const side of [-1, 1]) disc(ctx, '#ffe6a5', x + side * k * .68, 197 + j * 6, k, 3.8);
        }
        tray(ctx, '#ffeed0', x - 1, 193, 2, 24, 1);
    }
    for (let y = 317; y < 343; y += 9) tray(ctx, brass, 28, y, 104, 3, 1);
}

function bakery(ctx, brass) {
    for (let row = 0; row < 3; row++) {
        const y = 49 + row * 70;
        tray(ctx, '#160e1b', 11, y - 25, 138, 62, 8);
        tray(ctx, '#863e2c', 12, y - 27, 136, 57, 8);
        for (const x of [46, 114]) {
            disc(ctx, '#562621', x, y + 7, 27, 24);
            disc(ctx, '#efb65b', x, y, 26, 23);
            disc(ctx, row === 1 ? '#9f3a34' : '#532032', x, y, 21, 18);
            for (let i = 0; i < 8; i++) {
                const a = i * turn / 8;
                disc(ctx, row === 1 ? '#f8dec4' : '#df894b', x + Math.cos(a) * 13, y + Math.sin(a) * 11, 5);
            }
            disc(ctx, '#fbf3cd', x, y, 10, 9);
            disc(ctx, row === 1 ? '#e59742' : '#ce3538', x, y - 2, 7);
            disc(ctx, '#fff7c4', x - 2, y - 5, 2);
        }
        tray(ctx, brass, 8, y + 26, 144, 6, 3);
    }
    ctx.fillStyle = '#fff5c622';
    ctx.beginPath();
    ctx.moveTo(10, 181);
    ctx.lineTo(115, 16);
    ctx.lineTo(150, 16);
    ctx.lineTo(10, 233);
    ctx.fill();
}

function cabinet(doc, pastry) {
    const canvas = doc.createElement('canvas');
    canvas.width = 160;
    canvas.height = pastry ? 256 : 360;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const brass = ctx.createLinearGradient(0, 0, 160, 0);
    for (const [p, color] of [[0,'#9d5634'],[.12,'#fff4a8'],[.3,'#bf7739'],[.49,'#ffe5a5'],[.78,'#9d532d'],[.94,'#fbda93'],[1,'#aa5028']]) {
        brass.addColorStop(p, color);
    }
    tray(ctx, '#1e1221', 0, 0, 160, canvas.height, 13);
    tray(ctx, brass, 2, 1, 156, canvas.height - 8, 12);
    tray(ctx, '#153538', 7, 6, 146, canvas.height - 18, 8);
    if (pastry) bakery(ctx, brass);
    else brewer(ctx, brass);
    return canvas;
}

export function serviceCounters(ctx, camera, quality, reduced, time) {
    const doc = ctx.canvas?.ownerDocument;
    const p = camera.pixelsPerUnit;
    if (!doc || p < 8 || lightTier(quality) || !rallyOn('grade') || !rallyOn('normals')) return;
    let cache = surfaces.get(doc);
    if (!cache) surfaces.set(doc, cache = []);
    for (let i = 0; i < bars.length; i++) {
        const piece = bars[i];
        const { x, y } = camera.worldToScreen(piece);
        const w = piece.width * p, h = piece.height * p;
        if (x > camera.viewportWidth + p || x + w < -p || y > camera.viewportHeight + p || y + h < -p) continue;
        const image = cache[i] ??= cabinet(doc, i === 1);
        if (!image) continue;
        contactShade(ctx, x + w * .47, y + h * .62, w * .94, h * .72, .85, -.16);
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(image, x + .05 * w, y + .03 * h, w * .9, h * .94);
        ctx.restore();
        if (rallyOn('reflection')) {
            const sweep = reduced || !rallyOn('motion') ? 0 : Math.sin(time * .78 + i);
            glint(ctx, x + w * (.5 + .35 * sweep), y + h * .042, .38 * p, false, .82);
        }
        if (!i && !reduced) steam(ctx, x + .69 * w, y + h * .54, p * 1.4, time);
    }
}
