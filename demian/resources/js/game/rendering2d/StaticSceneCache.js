import PixelCamera2D from './PixelCamera2D.js';

const MAX_PIXELS = 2200000;

/** One bounded, scrollable scene raster. Moving actors never enter this cache. */
export default class StaticSceneCache {
    constructor(draw, { canvasFactory = () => globalThis.document?.createElement('canvas'), maxPixels = MAX_PIXELS, maxPad = 96 } = {}) {
        this.drawScene = draw;
        this.canvasFactory = canvasFactory;
        this.maxPixels = Math.min(3200000, Math.max(480000, Number(maxPixels) || MAX_PIXELS));
        this.maxPad = Math.min(96, Math.max(48, Number(maxPad) || 96));
        this.canvas = null;
        this.pose = null;
        this.key = null;
        this.builds = 0;
        this.hits = 0;
    }

    draw(ctx, camera, key = 'day', scroll = false) {
        const ppu = camera.pixelsPerUnit;
        const widthBudget = camera.viewportWidth + 96;
        const heightBudget = camera.viewportHeight + 96;
        const density = Math.min(1,Math.sqrt(this.maxPixels / (widthBudget*heightBudget)));
        const scale = this.pose ? ppu / this.pose.ppu : 1;
        const dx = this.pose ? (this.pose.x - camera.position.x) * ppu : 0;
        const dy = this.pose ? (this.pose.z - camera.position.z) * ppu : 0;
        const covered = this.pose && Math.abs(dx) + camera.viewportWidth / 2 <= this.canvas.width * scale / 2
            && Math.abs(dy) + camera.viewportHeight / 2 <= this.canvas.height * scale / 2;
        if (!covered || this.key !== key || scale*density < .88 || scale*density > 1.12) {
            this.canvas ??= this.canvasFactory();
            const cacheContext = this.canvas?.getContext('2d', { alpha: true });
            if (!cacheContext) { this.drawScene(ctx, camera, key); return; }
            const pad = density < 1 ? 48 : Math.max(0, Math.min(this.maxPad,
                (Math.sqrt((camera.viewportWidth - camera.viewportHeight) ** 2 + 4 * this.maxPixels)
                    - camera.viewportWidth - camera.viewportHeight) / 4));
            const w = Math.floor((camera.viewportWidth + pad * 2) * density);
            const h = Math.floor((camera.viewportHeight + pad * 2) * density);
            const cachedCamera = new PixelCamera2D({ bounds: camera.bounds,
                viewportWidth: w, viewportHeight: h, pixelsPerUnit: ppu*density,
                pixelSnap: camera.pixelSnap });
            // Camera clamping must not change the cached world origin at edges.
            const ahead = (offset, slack) => camera.pixelSnap || !this.pose || this.key !== key ? 0
                : Math.max(-slack, Math.min(slack,-offset*.62))/ppu;
            const margin = (pad-2)*.62;
            cachedCamera.position = { x: camera.position.x+ahead(dx,margin), z: camera.position.z+ahead(dy,margin) };
            const unit = cachedCamera.pixelsPerUnit;
            const sameSize = this.canvas.width === w && this.canvas.height === h;
            const move = scroll && sameSize && this.pose?.ppu === unit && key === this.key
                && !camera.pixelSnap && typeof cacheContext.drawImage === 'function';
            const sx = move ? Math.round((this.pose.x - cachedCamera.position.x) * unit) : 0;
            const sy = move ? Math.round((this.pose.z - cachedCamera.position.z) * unit) : 0;
            const reuse = (sx || sy) && Math.abs(sx) < w / 2 && Math.abs(sy) < h / 2;
            if (reuse) {
                cachedCamera.position.x = this.pose.x - sx / unit;
                cachedCamera.position.z = this.pose.z - sy / unit;
                cacheContext.save();
                cacheContext.globalCompositeOperation = 'copy';
                cacheContext.imageSmoothingEnabled = false;
                cacheContext.drawImage(this.canvas, sx, sy);
                cacheContext.restore();
                cacheContext.save();
                cacheContext.beginPath();
                if (sx) cacheContext.rect(sx > 0 ? 0 : w + sx, 0, Math.abs(sx), h);
                if (sy) cacheContext.rect(0, sy > 0 ? 0 : h + sy, w, Math.abs(sy));
                cacheContext.clip();
                cacheContext.beginPath();
                cacheContext.clearRect(0, 0, w, h);
            } else if (sameSize) {
                if (typeof cacheContext.reset === 'function') cacheContext.reset();
                else this.canvas.width = w;
            } else {
                if (this.canvas.width !== w) this.canvas.width = w;
                if (this.canvas.height !== h) this.canvas.height = h;
            }
            try {
                cacheContext.imageSmoothingEnabled = camera.pixelSnap === false;
                cacheContext.imageSmoothingQuality = 'high';
                this.drawScene(cacheContext, cachedCamera, key);
            } finally {
                if (reuse) cacheContext.restore();
            }
            this.pose = { ...cachedCamera.position, ppu: ppu*density };
            this.key = key;
            this.builds += 1;
        } else this.hits += 1;
        const ratio = ppu / this.pose.ppu;
        const width = this.canvas.width * ratio, height = this.canvas.height * ratio;
        const x = camera.viewportWidth / 2 - width / 2 + (this.pose.x - camera.position.x) * ppu;
        const y = camera.viewportHeight / 2 - height / 2 + (this.pose.z - camera.position.z) * ppu;
        const snap = camera.pixelSnap === false ? (value) => value : Math.round;
        const quality = ctx.imageSmoothingQuality;
        if (quality && ratio >= .98) ctx.imageSmoothingQuality = 'low';
        ctx.drawImage(this.canvas, snap(x), snap(y), snap(width), snap(height));
        if (quality) ctx.imageSmoothingQuality = quality;
    }

    stats() { return { builds: this.builds, hits: this.hits, bytes: (this.canvas?.width ?? 0) * (this.canvas?.height ?? 0) * 4 }; }
    dispose() {
        if (this.canvas) { this.canvas.width = 1; this.canvas.height = 1; }
        this.canvas = null; this.pose = null;
    }
}
