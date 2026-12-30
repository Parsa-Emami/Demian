export const eyeCenters = { helia: [161, 184.5], hannaneh: [142, 168] };

export function observeRunnerHeads([eyeX, eyeY, strip=false]) {
    const heads = new WeakMap();
    window.runnerHeads = heads;
    for (const kind of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
        if (!kind) continue;
        const draw = kind.prototype.drawImage;
        kind.prototype.drawImage = function (image, ...args) {
            const stride=strip?168:384;
            if (image?.naturalWidth === (strip?1344:1920) && image.naturalHeight === (strip?208:800) && args.length === 8 && args[0] % stride === 0) {
                const { a, b, c, d, e, f } = this.getTransform();
                const [u, v, w, h, x, y, dw, dh] = args;
                const px = x + dw * eyeX / w, py = y + dh * (eyeY - v) / h;
                heads.set(this.canvas, { view: u / stride, facing: (strip ? -1 : 1) * Math.sign(a), pitch: Math.atan2(b * Math.sign(a), Math.abs(a)),
                    eyeX: a * px + c * py + e, eyeY: b * px + d * py + f });
            }
            return draw.call(this, image, ...args);
        };
    }
}
