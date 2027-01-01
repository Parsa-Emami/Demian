import { trackSigns } from '../../rendering2d/SurfaceRail.js';
import { drawCanal } from './Canal.js';
import { rallyOn } from '../../rendering2d/RallySettings.js';
import { lightTier } from '../../rendering2d/CityLight.js';

const tiles = new WeakMap();
const PERIOD = 124;

function paintTile(document, resolution, open) {
    const tile = document.createElement('canvas');
    tile.width = PERIOD * resolution;
    tile.height = 148 * resolution;
    const ink = tile.getContext('2d');
    if (!ink) return null;
    ink.scale(resolution, resolution);
    const path = (d, stroke, width, fill) => {
        const p = new Path2D(d);
        if (fill) { ink.fillStyle = fill; ink.fill(p); }
        ink.lineWidth = width;
        ink.strokeStyle = stroke;
        ink.stroke(p);
    };
    const glow = ink.createRadialGradient(62, 42, 1, 62, 48, 77);
    glow.addColorStop(0, '#ce8458');
    glow.addColorStop(.22, '#524044');
    glow.addColorStop(.62, '#123040');
    glow.addColorStop(1, '#0c1224');
    if (!open) {
        ink.fillStyle = '#17172b';
        ink.fillRect(0, 0, PERIOD, 148);
    }
    path('M3 1H121V86C119 49 92 27 62 12C32 27 5 49 3 86Z', '#53362c', 1, '#39252a');
    path('M9 128V86C9 48 28 37 62 16C96 37 115 48 115 86V128', '#bc8252', 1, open ? null : glow);
    path('M13 124V85Q13 48 62 21Q111 48 111 85V124M0 3H124M0 7H124', '#805743', .9);
    path('M62 16V30M57 30H67L70 41L62 49L54 41Z', '#f4c574', .9, '#45242b');
    path('M62 31L67 40L62 46L57 40Z', '#ffdf9f', .75, '#ffc36a');
    ink.fillStyle = '#fff7be';
    ink.fillRect(61, 35, 2, 6);
    for (const side of [1, -1]) {
        ink.save();
        if (side < 0) { ink.translate(PERIOD, 0); ink.scale(-1, 1); }
        path('M1 11V126M4 17V43Q13 21 32 16C29 11 18 12 18 19C11 17 8 14 4 17Z', '#ac7043', .86, '#113338');
        path('M0 53H9L7 60H0M0 65H7V116H0', '#79503b', 1, '#382736');
        path('M9 29Q9 17 20 22L16 26Z', '#c79558', .7, '#518578');
        if (!open) path('M18 96L22 64L29 69L36 62V51L46 44L55 54V82L62 80V129H13Z', '#111b29', 1, '#162032');
        if (open) {
            path('M4 108V76Q8 53 17 46M6 105L9 100L12 105L9 111Z', '#fbc881', .7, '#174347');
            path('M0 111H14V117H0ZM0 118H16V121H0Z', '#d29757', .75, '#271e30');
        }
        for (let i = 0; !open && i < 10; i++) {
            ink.fillStyle = i % 3 ? '#d69154ad' : '#75baad70';
            ink.fillRect(24 + i%5*6, 73 - (i%5)*3 + Math.floor(i/5)*9, 2, 3);
        }
        ink.restore();
    }
    if (open) {
        const lamp = ink.createRadialGradient(62, 41, 1, 62, 41, 39);
        lamp.addColorStop(0, '#ffde7e');
        lamp.addColorStop(1, '#ffa54000');
        ink.fillStyle = lamp;
        ink.globalAlpha = .54;
        ink.beginPath();
        ink.arc(62, 41, 39, 0, Math.PI * 2);
        ink.fill();
        ink.globalAlpha = 1;
    }
    const fade = ink.createLinearGradient(0, 12, 0, 148);
    fade.addColorStop(0, '#100d1b4d');
    fade.addColorStop(.35, '#0b112435');
    fade.addColorStop(.83, open ? '#0b102376' : '#0b1023f0');
    fade.addColorStop(1, '#0b1023');
    ink.fillStyle = fade;
    ink.fillRect(0, 0, PERIOD, 148);
    return tile;
}

export function vaultPanels(frame, scale, shift, width, reduced) {
    const start = shift - (reduced ? 0 : frame.distance * scale % (PERIOD * scale));
    const count = Math.ceil((width - start) / (PERIOD * scale));
    const panels = [];
    let left = Math.max(0, shift);
    for (const gap of frame.gaps ?? []) {
        const near = Math.max(0, shift + (gap.x - 2) * scale);
        if (near >= width) break;
        if (near > left) panels.push([left, near]);
        left = Math.max(left, shift + (gap.x + gap.w + 2) * scale);
    }
    if (width > left) panels.push([left, width]);
    return { start, count, panels };
}

export function drawArcadeVault(ctx, game, frame, ground = game.ground) {
    const { width, height, scale, shift, environment } = game;
    trackSigns(ctx, game, frame, ground);
    const y = Math.ceil(ground + 21 * scale);
    if (!ctx.canvas?.ownerDocument || !(scale > 0) || y >= height || typeof Path2D === 'undefined') return;
    const resolution = scale > 1.25 ? 2 : 1;
    const open = environment.cinema && !lightTier(environment.tier) && rallyOn('sky') && rallyOn('grade');
    let { tile, wasOpen } = tiles.get(ctx) ?? {};
    if (tile?.width !== PERIOD * resolution || open !== wasOpen) {
        tile = paintTile(ctx.canvas.ownerDocument, resolution, open);
        if (!tile) return;
        tiles.set(ctx, { tile, wasOpen: open });
    }
    const { start, count, panels } = vaultPanels(frame, scale, shift, width, environment.reducedMotion);
    ctx.save();
    ctx.beginPath();
    for (const [x, end] of panels) ctx.rect(x, y, end - x, height - y);
    ctx.clip();
    ctx.fillStyle = '#0b1023';
    ctx.fillRect(0, y, width, height - y);
    const depth = Math.min(148 * scale, Math.max(96 * scale, height - y));
    ctx.imageSmoothingQuality = 'low';
    if (open) drawCanal(ctx, width, y, depth, frame, environment);
    for (let i = 0; i < count; i++) {
        const x = Math.round(start + i * PERIOD * scale);
        ctx.drawImage(tile, x, y, Math.round(start + (i + 1) * PERIOD * scale) - x, depth);
    }
    ctx.restore();
}
