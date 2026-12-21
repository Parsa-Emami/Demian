import { projectFoyerPiece } from './FoyerLayout.js';

export function paint(ctx, image, rect, x, y, width, height) {
    const [sourceWidth, left, top, w, h] = rect;
    const ratio = image.naturalWidth / sourceWidth;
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

export function veil(focus, piece, elevation) {
    const edge = Math.min(focus.x - piece.x, piece.x + piece.width - focus.x);
    const cover = Math.min(edge + 1.5, focus.z - piece.z + elevation);
    const fade = Math.min(1, (cover - .7) / 1.45, (piece.depth - focus.z) / .85);
    return 1 - .63 * Math.max(0, fade);
}

export function steam(ctx, x, y, size, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#fff4da';
    const alpha = ctx.globalAlpha;
    for (let i = 0; i < 3; i++) {
        const t = (time * .43 + i / 3) % 1;
        const drift = Math.cos(time * 1.7 + i * 3) * .17;
        ctx.globalAlpha = alpha * Math.sin(t * Math.PI) * .46;
        ctx.lineWidth = .032 + .04 * t;
        ctx.beginPath();
        ctx.moveTo(drift * .5, -t);
        ctx.bezierCurveTo(-.21 + drift, -.17 - t, .14 + drift, -.3 - t, drift, -.54 - t);
        ctx.stroke();
    }
    ctx.restore();
}

export function enqueue(queue, camera, piece, elevation, pad, draw) {
    const rect = projectFoyerPiece(camera, piece, elevation, pad);
    if (!rect) return;
    queue.add({ layer: 20, y: piece.depth, draw: ctx => {
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.translate(rect.x, rect.y);
        draw(ctx, rect.width, rect.height, camera.pixelsPerUnit);
        ctx.restore();
    } });
}
