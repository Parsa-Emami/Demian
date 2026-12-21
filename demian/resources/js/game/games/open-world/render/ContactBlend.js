import { compareBodyRank, CROSSING_SPAN, frontWeight, intersects, SpriteSurface } from './WorldDepth.js';

function blend(ctx, surface, cover, layers, draw) {
    if (!ctx.canvas) return draw(ctx);
    const clip = cover.bounds;
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const { body } of layers) {
        const b = body.bounds;
        left = Math.min(left, b.left);
        top = Math.min(top, b.top);
        right = Math.max(right, b.right);
        bottom = Math.max(bottom, b.bottom);
    }
    left = Math.max(0, Math.floor(Math.max(clip.left, left)));
    top = Math.max(0, Math.floor(Math.max(clip.top, top)));
    const width = Math.min(ctx.canvas.width, Math.ceil(Math.min(clip.right, right))) - left;
    const height = Math.min(ctx.canvas.height, Math.ceil(Math.min(clip.bottom, bottom))) - top;
    const ink = surface.acquire(ctx, width, height);
    if (!ink) return draw(ctx);
    ink.clearRect(0, 0, width, height);
    for (const { body, weight } of layers) {
        ink.save();
        ink.translate(-left, -top);
        ink.globalAlpha = weight;
        body.silhouette(ink);
        ink.restore();
    }
    ink.save();
    ink.globalCompositeOperation = 'source-in';
    ink.drawImage(ctx.canvas, left, top, width, height, 0, 0, width, height);
    ink.restore();
    draw(ctx);
    ctx.drawImage(ink.canvas, 0, 0, width, height, left, top, width, height);
}

export default class ContactBlend {
    constructor() {
        this.nested = new SpriteSurface();
    }

    prepare(queue, shared) {
        const bodies = queue.items.filter(item => item.silhouette);
        if (!bodies.length) return;
        for (const cover of queue.items) {
            if (cover.layer !== 20 || !cover.bounds || cover.behind) continue;
            let layers;
            for (const body of bodies) {
                if (body === cover || body.y >= cover.y || cover.y - body.y > CROSSING_SPAN
                    || !intersects(body.bounds, cover.bounds) || compareBodyRank(body, cover) <= 0) continue;
                const weight = frontWeight(body.y, cover.y);
                if (weight > 0) (layers ??= []).push({ body, weight });
            }
            if (!layers) continue;
            const draw = cover.draw;
            const surface = cover.restore ? this.nested : shared;
            cover.draw = ctx => blend(ctx, surface, cover, layers, draw);
        }
    }

    dispose() {
        this.nested.dispose();
    }
}
