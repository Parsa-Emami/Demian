export function trackHeliaCrops() {
    const crops = new WeakMap();
    let pending = null;
    window.heliaCrops = crops;
    window.heliaCombatHeads = new WeakMap();
    window.heliaRunnerCells = new WeakMap();
    const createUrl = URL.createObjectURL;
    window.heliaTextures = new Map();
    URL.createObjectURL = function (blob) {
        const url = createUrl.call(this, blob);
        if (blob instanceof Blob && blob.type.includes('webp')) {
            window.heliaTextures.set(url, blob.arrayBuffer().then(buffer => crypto.subtle.digest('SHA-256', buffer))
                .then(digest => Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')));
        }
        return url;
    };
    for (const context of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
        if (!context) continue;
        const { drawImage, getImageData, putImageData } = context.prototype;
        const sampled = new WeakMap();
        context.prototype.drawImage = function (source, ...args) {
            const result = drawImage.call(this, source, ...args);
            if (this.canvas.width === 320 && this.canvas.height === 320 && args.length === 8
                && source instanceof HTMLImageElement && source.naturalWidth === 1920 && source.naturalHeight === 800
                && args[0] % 384 === 0 && args[2] === 384 && args[3] >= 280) {
                window.heliaRunnerCells.set(this.canvas, source);
            }
            if (source instanceof HTMLImageElement && source.naturalWidth === 1920
                && args[0] === 768 && args[1] === 0 && args[2] === 384 && args[3] === 290) {
                window.heliaCombatHeads.set(this.canvas, { source, matrix: this.getTransform() });
            }
            if (this.globalCompositeOperation === 'destination-in' && crops.has(this.canvas)) {
                crops.get(this.canvas).tailored = true;
            }
            if (source instanceof HTMLImageElement && args.length === 8 && args[4] === 0 && args[5] === 0) {
                sampled.set(this, { source, box: args.slice(0, 4) });
            } else {
                sampled.delete(this);
            }
            return result;
        };
        context.prototype.getImageData = function (...args) {
            const result = getImageData.apply(this, args);
            const sample = sampled.get(this);
            pending = sample && args[0] === 0 && args[1] === 0 && sample.box[2] === result.width
                && sample.box[3] === result.height ? { ...sample, result } : null;
            return result;
        };
        context.prototype.putImageData = function (data, ...args) {
            const result = putImageData.call(this, data, ...args);
            const sample = pending;
            pending = null;
            const factor = sample && data.width / sample.result.width;
            if (Number.isInteger(factor) && factor >= 2 && factor <= 8 && data.height === sample.result.height * factor) {
                let changed = 0;
                for (let i = 3; i < data.data.length; i += 4) {
                    const x = (i >> 2) % data.width;
                    const y = Math.floor((i >> 2) / data.width);
                    const offset = (Math.floor(y / factor) * sample.result.width + Math.floor(x / factor)) * 4;
                    if (data.data[i] !== sample.result.data[offset + 3]) throw Error('Helia coverage mismatch');
                    if (data.data[i] && data.data[i - 1] !== sample.result.data[offset + 2]) changed++;
                }
                if (!changed) throw Error('Unlit character crop');
                crops.set(this.canvas, { source: sample.source, box: sample.box, factor });
            }
            return result;
        };
    }
}
