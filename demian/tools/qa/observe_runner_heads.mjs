export const eyeCenters = { helia: [161, 184.5], hannaneh: [142, 168] };

export function observeRunnerHeads([eyeX, eyeY]) {
    const heads = new WeakMap();
    window.runnerHeads = heads;
    for (const kind of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
        if (!kind) continue;
        const draw = kind.prototype.drawImage;
        kind.prototype.drawImage = function (image, ...args) {
            if (image?.naturalWidth === 1920 && image.naturalHeight === 800 && args.length === 8 && args[0] % 384 === 0) {
                const { a, b, c, d, e, f } = this.getTransform();
                const [u, v, w, h, x, y, dw, dh] = args;
                const px = x + dw * eyeX / w, py = y + dh * (eyeY - v) / h;
                heads.set(this.canvas, { view: u / 384, facing: Math.sign(a), pitch: Math.atan2(b * Math.sign(a), Math.abs(a)),
                    eyeX: a * px + c * py + e, eyeY: b * px + d * py + f });
            }
            return draw.call(this, image, ...args);
        };
    }
}
