import { compass } from '../../../rendering2d/CafeCompass.js';

const turn = Math.PI * 2;
const accent = '#f5ce88';
const numeral = new Intl.NumberFormat('fa-IR');

export function mapPaper(ctx, width, height) {
    const ink = ctx.createLinearGradient(0, 0, width, height);
    ink.addColorStop(0, '#101c2c');
    ink.addColorStop(.38, '#19383d');
    ink.addColorStop(1, '#100e20');
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.strokeStyle = '#eec8885c';
    ctx.lineWidth = 1;
    ctx.strokeRect(6, 6, width - 12, height - 12);
    ctx.translate(width / 2, height / 2);
    const radius = Math.min(width, height);
    ctx.globalAlpha = .1;
    compass(ctx, radius * .64, true);
    ctx.restore();
}

function dot(ctx, x, y, radius, color, trim) {
    ctx.fillStyle = color;
    ctx.strokeStyle = trim;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, turn);
    ctx.fill();
    ctx.stroke();
}

export function chartPlaces(ctx, camera, manifest, discovery, player, selected, density) {
    const d = Math.max(1, density);
    const areas = [];
    const { viewportWidth: w, viewportHeight: h } = camera;
    const at = camera.worldToScreen(player);
    const r = Math.max(5, Math.min(10 * d, camera.pixelsPerUnit * 6));
    ctx.save();
    ctx.lineWidth = 1.35 * d;
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [i, point] of manifest.savePoints.entries()) {
        const { x, y } = camera.worldToScreen(point.position);
        if (x < -r || x > w + r || y < -r || y > h + r) continue;
        const current = point.id === selected;
        const unlocked = discovery.isSavePointUnlocked(point.id);
        const edge = current ? accent : unlocked ? '#82ead2' : '#b6cbd1';
        const ink = current ? '#6b4325' : unlocked ? '#0e4f49' : '#162535';
        const together = Math.hypot(at.x - x, at.y - y) < r * 1.7;
        if (current || together) dot(ctx, x, y, r + 3 * d, '#111f2a9e', edge);
        dot(ctx, x, y, r, ink, edge);
        if (!together && r >= 7 * d) {
            ctx.fillStyle = '#ffefd2';
            ctx.font = '700 ' + Math.round(1.32 * r) + 'px Vazirmatn,sans-serif';
            ctx.fillText(numeral.format(i + 1), x, y);
        }
        ctx.font = '700 ' + Math.round(12 * d) + 'px Vazirmatn,sans-serif';
        const label = (unlocked ? '✓ ' : '') + point.label;
        const width = ctx.measureText(label).width + 17 * d;
        const minimum = r + 8 * d;
        let side = i % 2 || y > h - 70 * d ? 1 : -1;
        if ((side > 0 ? w - x : x) < width + minimum + 9 * d) side = -side;
        const available = (side > 0 ? w - x : x) - 9 * d;
        const gap = Math.min(available - width, Math.max(minimum, Math.min(w * .14, 88 * d)));
        if (gap < minimum) continue;
        const center = x + (gap + width / 2) * side;
        const left = center - width / 2;
        const height = 24 * d;
        const top = y - height / 2;
        if (left < 8 || left + width > w - 8 || top < 8 || top + height > h - 8) continue;
        if (areas.some(a => left < a.left + a.width && left + width > a.left && Math.abs(a.top - top) < height + 3)) continue;
        areas.push({ left, top, width, height, point });
        ctx.strokeStyle = edge;
        ctx.beginPath();
        ctx.moveTo(x + side * (r + 3 * d), y);
        ctx.lineTo(x + side * gap, y);
        ctx.stroke();
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.roundRect(left, top, width, height, [8 * d, 2 * d]);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff2da';
        ctx.fillText(label, center, y);
    }
    dot(ctx, at.x, at.y, Math.min(6 * d, r * .68), '#e04764', '#fff3d0');
    ctx.restore();
    return areas;
}
