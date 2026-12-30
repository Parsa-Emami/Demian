const active = new WeakMap();
const budget = 1600000;

export function stampLayer(ctx) {
    return active.get(ctx);
}

export default class FurnitureStamps {
    constructor() {
        this.cells = new Map();
        this.pixels = 0;
    }

    flush(ctx, camera, queue) {
        const view = [camera.viewportWidth, camera.viewportHeight, camera.pixelsPerUnit,
            camera.position.x, camera.position.z].join('/');
        if (view !== this.view || this.lost) {
            this.dispose();
            this.view = view;
            return queue.flush(ctx);
        }
        active.set(ctx, this);
        try {
            return queue.flush(ctx);
        } finally {
            active.delete(ctx);
        }
    }

    draw(ctx, image, u, v, sw, sh, x, y, width, height) {
        if (width * height < 18000 || ctx.globalAlpha !== 1 || ctx.globalCompositeOperation !== 'source-over'
            || ctx.shadowBlur || ctx.shadowOffsetX || ctx.shadowOffsetY || (ctx.filter && ctx.filter !== 'none')) return false;
        const { a, b, c, d, e, f } = ctx.getTransform();
        if (Math.abs(a) !== 1 || b || c || d !== 1) return false;
        const left = Math.max(0, Math.floor(e + a * (a > 0 ? x : x + width)));
        const top = Math.max(0, Math.floor(f + y));
        const w = Math.min(ctx.canvas.width, Math.ceil(e + a * (a > 0 ? x + width : x))) - left;
        const h = Math.min(ctx.canvas.height, Math.ceil(f + y + height)) - top;
        if (w * h < 18000 || w <= 0 || h <= 0) return false;
        const key = [u, v, sw, sh, x, y, width, height, a, e, f, ctx.imageSmoothingEnabled, ctx.imageSmoothingQuality].join('/');
        let cell = this.cells.get(key);
        if (!cell) {
            if (this.pixels + w * h > budget) return false;
            const canvas = ctx.canvas.ownerDocument?.createElement('canvas');
            if (!canvas) return false;
            canvas.width = w;
            canvas.height = h;
            const ink = canvas.getContext('2d');
            if (!ink || ink.isContextLost?.()) return false;
            ink.setTransform(a, 0, 0, 1, e - left, f - top);
            ink.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
            ink.imageSmoothingQuality = ctx.imageSmoothingQuality;
            ink.drawImage(image, u, v, sw, sh, x, y, width, height);
            canvas.addEventListener('contextlost', () => { this.lost = true; }, { once: true });
            cell = { image, canvas };
            this.cells.set(key, cell);
            this.pixels += w * h;
        }
        if (cell.image !== image || this.lost) return false;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(cell.canvas, left, top);
        ctx.restore();
        return true;
    }

    dispose() {
        for (const { canvas } of this.cells.values()) canvas.width = canvas.height = 0;
        this.cells.clear();
        this.lost = false;
        this.pixels = 0;
        this.view = null;
    }
}
