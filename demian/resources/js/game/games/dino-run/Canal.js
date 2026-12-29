import { rallyOn } from '../../rendering2d/RallySettings.js';

const span = 372;
const sheets = new WeakMap();

function paintWaterfront(owner, reflections, lit) {
    const canvas = owner.createElement('canvas');
    canvas.width = span * 2;
    canvas.height = 268;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.scale(2, 2);
    const sky = ctx.createLinearGradient(0, 0, 0, 134);
    for (const [t, color] of [[0,'#101a33'], [.33,'#30556c'], [.54,'#b37776'], [.63,'#ffbc75'],
        [.64,'#25556c'], [.82,'#172c47'], [1,'#0b1023']]) sky.addColorStop(t, color);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, span, 134);
    for (let i = 1; i <= 70; i++) {
        ctx.fillStyle = i % 3 ? '#c6edff8a' : '#ffde8ccb';
        ctx.fillRect(i * 79 % span, 4 + i * 37 % 36, i % 7 ? .5 : 1, .65);
    }
    const windowLight = (x, y, w, h, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
        if (!reflections) return;
        for (let i = 0; i < 6; i++) {
            const dx = .7 * Math.cos(3 * x + i * 21);
            ctx.globalAlpha = .59 - .08 * i;
            ctx.fillRect(x + dx - .5, 86 + (84 - y) * .21 + i * (1.2 + h * .18), w + .9, .8);
        }
        ctx.globalAlpha = 1;
    };
    for (let layer = 0; layer < 2; layer++) {
        for (let i = 0; i < 31; i++) {
            const x = i * 12;
            const y = 49 + layer * 13 + Math.round(8 * Math.sin(i * 1.7 + layer) + 5 * Math.sin(i * 3.51));
            ctx.fillStyle = layer ? '#15263e' : '#45324c';
            ctx.fillRect(x, y, 12, 85 - y);
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + 6, y - (i % 11 === 0 ? 14 : 5));
            ctx.lineTo(x + 12, y);
            ctx.fill();
            if (i % 5 === 1) {
                ctx.fillRect(x + 2, y - 10, 2.8, 10);
                ctx.fillStyle = '#ffbf76';
                ctx.fillRect(x + 2, y - 11, 2.8, 1);
            }
            ctx.fillStyle = '#e7a25797';
            ctx.fillRect(x, y, 12, .65);
            for (let j = 0; j < 3; j++) {
                if ((i + j + layer) % 4 === 0) continue;
                windowLight(x + 2 + j * 3.3, y + 2, 1.5, 2.8, i % 3 ? '#ffc275' : '#80deed');
            }
        }
    }
    for (let i = 0; i < 6; i++) {
        const x = i * 62;
        ctx.fillStyle = '#101728';
        ctx.beginPath();
        ctx.moveTo(x, 89);
        ctx.lineTo(x, 69);
        ctx.lineTo(x + 62, 69);
        ctx.lineTo(x + 62, 89);
        ctx.lineTo(x + 59, 89);
        ctx.bezierCurveTo(x + 54, 68, x + 8, 68, x + 3, 89);
        ctx.fill();
        ctx.fillStyle = '#bd805a';
        ctx.fillRect(x, 69, 62, .85);
        for (const lamp of [x + 4, x + 58]) {
            ctx.fillStyle = '#101728';
            ctx.fillRect(lamp, 59, 1.1, 10);
            if (lit) {
                const glow = ctx.createRadialGradient(lamp, 60, 0, lamp, 60, 9);
                glow.addColorStop(0, '#ffd083cf');
                glow.addColorStop(1, '#ff924000');
                ctx.fillStyle = glow;
                ctx.fillRect(lamp - 9, 51, 18, 18);
            }
            windowLight(lamp - .75, 58.5, 2.4, 3.4, '#fff5bf');
        }
    }
    if (reflections) {
        for (let i = 0; i < 340; i++) {
            ctx.fillStyle = i % 5 ? '#90e8eb31' : '#ffcc8452';
            ctx.fillRect((i * 137) % (span - 8), 86 + (i * 71) % 35, 1 + (i % 13) * .5, .55);
        }
    }
    return canvas;
}

export function canalOffset(distance, scale, stationary) {
    if (!Number.isFinite(distance) || !(scale > 0)) return 0;
    return stationary ? 0 : -((distance * .18 % span + span) % span) * scale;
}

export function drawCanal(ctx, width, top, depth, frame, environment) {
    if (!(depth > 0 && width > 0) || !Number.isFinite(depth + width)) return;
    const reflections = rallyOn('reflection'), lit = rallyOn('scattering');
    let sheet = sheets.get(ctx);
    if (!sheet || sheet.reflections !== reflections || sheet.lit !== lit) {
        const canvas = paintWaterfront(ctx.canvas.ownerDocument, reflections, lit);
        if (!canvas) return;
        sheets.set(ctx, sheet = { canvas, reflections, lit });
    }
    const scale = depth / 148;
    const start = canalOffset(frame.distance, scale, environment.reducedMotion || !rallyOn('motion'));
    const bottom = top + depth;
    const y = bottom - 134 * scale;
    for (let x = start; x < width; x += span * scale) {
        const left = Math.round(x);
        ctx.drawImage(sheet.canvas, left, y, Math.round(x + span * scale) - left, bottom - y);
    }
}
