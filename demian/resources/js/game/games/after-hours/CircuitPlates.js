const pixelBudget = 3200000;

export default class CircuitPlates {
    constructor() {
        this.plates = new Map();
        this.pixels = 0;
        this.builds = 0;
        this.hits = 0;
    }

    draw(ctx, id, rect, key, paint) {
        const width = Math.ceil(rect.width - 1e-8);
        const height = Math.ceil(rect.height - 1e-8);
        let plate = this.plates.get(id);
        if (plate && (plate.width !== width || plate.height !== height || plate.key !== key || plate.lost)) {
            this.release(id);
            plate = null;
        }
        if (!plate) {
            if (this.pixels + width * height > pixelBudget || !(width > 0 && height > 0)) return paint(ctx, rect);
            const canvas = ctx.canvas?.ownerDocument?.createElement?.('canvas');
            if (!canvas) return paint(ctx, rect);
            canvas.width = width;
            canvas.height = height;
            const ink = canvas.getContext('2d');
            if (!ink || ink.isContextLost?.()) return paint(ctx, rect);
            ink.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
            ink.imageSmoothingQuality = ctx.imageSmoothingQuality;
            paint(ink, { ...rect, x: 0, y: 0 });
            plate = { canvas, key, width, height };
            canvas.addEventListener?.('contextlost', () => { plate.lost = true; }, { once: true });
            this.plates.set(id, plate);
            this.pixels += width * height;
            this.builds++;
        } else this.hits++;
        ctx.drawImage(plate.canvas, rect.x, rect.y);
    }

    stats() { return { builds: this.builds, hits: this.hits, bytes: this.pixels * 4 }; }

    release(id) {
        const plate = this.plates.get(id);
        this.pixels -= plate.width * plate.height;
        plate.canvas.width = 1;
        plate.canvas.height = 1;
        this.plates.delete(id);
    }

    dispose() {
        for (const id of this.plates.keys()) this.release(id);
    }
}
