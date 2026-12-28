import { roseWindow } from './CafeRosette.js';
import { rallyOn } from './RallySettings.js';

export function sideWindows(ctx, camera, bounds, night) {
    if (!rallyOn('sky') || !globalThis.Path2D || !ctx.canvas?.ownerDocument) return;
    const { viewportWidth: w, viewportHeight: h, pixelsPerUnit: unit } = camera;
    const end = bounds.x + bounds.width, floor = bounds.y + bounds.height;
    const r = Math.min(unit * 6.7, h * .26, w * .28);
    if (r < 16 || Math.max(bounds.x, bounds.y, w - end, h - floor) < 12) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.rect(bounds.x, bounds.y, bounds.width, bounds.height);
    ctx.clip('evenodd');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    ctx.globalAlpha *= night ? .34 : .44;
    for (const [x, y, angle] of [[bounds.x, h * .52, Math.PI * .5], [end, h * .52, -Math.PI * .5],
        [bounds.x + bounds.width * .5, bounds.y, Math.PI], [bounds.x + bounds.width * .5, floor, 0]]) {
        if (x < -r || x > w + r || y < -r || y > h + r) continue;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        roseWindow(ctx, 0, 0, r, night ? 2 : 0);
        ctx.lineWidth = Math.max(.8, r * .009);
        ctx.strokeStyle = night ? '#81c9e6' : '#f6c484';
        ctx.beginPath();
        for (const factor of [1.01, 1.07]) {
            ctx.moveTo(-2 * r, .051 * r);
            ctx.lineTo(-factor * r, .051 * r);
            ctx.arc(0, .051 * r, factor * r, Math.PI, 0, true);
            ctx.lineTo(2 * r, .051 * r);
        }
        ctx.stroke();
        ctx.restore();
    }
    ctx.restore();
}
