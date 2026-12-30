import { stampLayer } from './FurnitureStamps.js';
import { lightTier } from '../../../rendering2d/CityLight.js';
import { rallyOn } from '../../../rendering2d/RallySettings.js';
import { projectFoyerPiece } from './FoyerLayout.js';

export function paint(ctx, image, rect, x, y, width, height) {
    const [sourceWidth, left, top, w, h] = rect;
    const ratio = image.naturalWidth / sourceWidth;
    if (stampLayer(ctx)?.draw(ctx, image, left * ratio, top * ratio, w * ratio, h * ratio, x, y, width, height)) return;
    ctx.drawImage(image, left * ratio, top * ratio, w * ratio, h * ratio, x, y, width, height);
}

export function box(ctx, color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
}

export function glow(ctx, x, y, rx, ry, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const ramp = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    ramp.addColorStop(0, color);
    ramp.addColorStop(1, color.slice(0, 7) + '00');
    box(ctx, ramp, -1, -1, 2, 2);
    ctx.restore();
}

export function steam(ctx, x, y, size, time) {
    if (size < 6 || lightTier() || !rallyOn('motion') || !rallyOn('particles')) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    const alpha = ctx.globalAlpha;
    ctx.fillStyle = '#ffefce';
    for (let i = 0; i < 3; i++) {
        const t = (time * .45 + i / 3) % 1;
        const wind = Math.cos(time * 1.7 + i * 3);
        const drift = wind * t * .39;
        const breadth = .065 + .18 * t;
        const rise = .49 + t * .36;
        const curl = .32 * Math.sin(i * 3 + t * 5);
        ctx.globalAlpha = alpha * Math.sin(t * Math.PI) * (.54 - t * .3);
        ctx.beginPath();
        ctx.moveTo(drift * .5, -t);
        ctx.bezierCurveTo(drift - curl, -.23 - t, drift + curl - breadth, -.41 - t, drift, -rise - t);
        ctx.bezierCurveTo(drift + curl + breadth, -.41 - t, drift - curl + breadth, -.23 - t, drift * .5, -t);
        ctx.fill();
    }
    ctx.restore();
}

export function enqueue(queue, camera, piece, elevation, pad, draw) {
    const rect = projectFoyerPiece(camera, piece, elevation, pad);
    if (!rect) return;
    const margin = pad * camera.pixelsPerUnit;
    const bounds = {
        left: rect.x - margin, top: rect.y - margin,
        right: rect.x + rect.width + margin, bottom: rect.y + rect.height + margin,
    };
    const rows = piece.id === 'foyer-table' ? 4 : piece.kind === 'reading' ? 2 : 1;
    const length = piece.height / rows;
    const paintSpan = (ctx, first, bottom) => {
        ctx.save();
        if (first !== bounds.top || bottom !== bounds.bottom) {
            ctx.beginPath();
            ctx.rect(0, first, camera.viewportWidth, bottom - first);
            ctx.clip();
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.translate(rect.x, rect.y);
        draw(ctx, rect.width, rect.height, camera.pixelsPerUnit);
        ctx.restore();
    };
    let top = bounds.top;
    for (let i = 1; i <= rows; i++) {
        const y = i === rows ? piece.depth : piece.z + length * i;
        const first = top;
        const bottom = i === rows ? bounds.bottom : Math.round(rect.y + rect.height - (piece.depth - y) * camera.pixelsPerUnit);
        top = bottom;
        if (bottom <= 0 || first >= camera.viewportHeight) continue;
        const section = { left: bounds.left, right: bounds.right, top: first, bottom };
        const drawSection = ctx => paintSpan(ctx, first, bottom);
        queue.add({ layer: piece.overhead ? 22 : 20, y, kind: 'scenery', id: piece.id, bounds: section,
            artBounds: { left: rect.x, right: rect.x+rect.width, top: Math.max(rect.y,first),
                bottom: Math.min(rect.y+rect.height,bottom) },
            draw: drawSection, drawSection, paintSpan,
        });
    }
}
