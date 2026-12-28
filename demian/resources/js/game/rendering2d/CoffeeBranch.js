import { lightTier } from './CityLight.js';
import { rallyOn } from './RallySettings.js';

let branch;

function paint(doc) {
    const canvas = doc.createElement('canvas');
    const ink = canvas?.getContext('2d');
    if (!ink) return null;
    canvas.width = 288;
    canvas.height = 192;
    ink.scale(2, 2);
    const leaf = new Path2D('M0 0Q-12 -14 -7 -28Q-4 -40 -1 -48Q11 -34 11 -23Q10 -7 0 0Z');
    const stem = new Path2D('M0 0Q2 -24 -1 -48M1 -10L5 -19M1 -17L-6 -26M1 -24L6 -34M1 -28L-5 -35');
    const color = ink.createLinearGradient(-9, 0, 10, 0);
    color.addColorStop(0, '#0f1f29');
    color.addColorStop(.4, '#144043');
    color.addColorStop(.55, '#43715c');
    color.addColorStop(1, '#a08d4c');
    const wood = new Path2D('M-3 93Q16 49 67 52Q106 54 135 6Q112 56 68 56Q16 58 2 96Z');
    ink.fillStyle = '#724129';
    ink.strokeStyle = '#e0ab59';
    ink.lineWidth = 1;
    ink.fill(wood);
    ink.stroke(wood);
    for (const [x, y, angle, scale] of [
        [16, 68, -.1, 1.24], [17, 71, .58, 1.16], [27, 62, 2.45, .85],
        [54, 55, .28, 1.1], [66, 54, 1.96, 1.18], [95, 47, 2.04, .94],
        [97, 45, -.31, .88], [111, 35, .29, .72], [116, 32, 1.91, .61],
    ]) {
        ink.save();
        ink.translate(x, y);
        ink.rotate(angle);
        ink.scale(scale, scale);
        ink.fillStyle = color;
        ink.strokeStyle = '#d7b26cbf';
        ink.fill(leaf);
        ink.stroke(leaf);
        ink.lineWidth = .73;
        ink.stroke(stem);
        ink.restore();
    }
    for (const [x, y, r] of [[37, 56, 9], [46, 67, 8], [31, 69, 7], [77, 50, 8], [90, 51, 7], [83, 60, 6], [118, 31, 5]]) {
        const fruit = ink.createRadialGradient(x - r * .26, y - r * .35, 0, x, y, r);
        fruit.addColorStop(0, '#fff3ac');
        fruit.addColorStop(.23, '#ef7a40');
        fruit.addColorStop(.52, '#bc313d');
        fruit.addColorStop(1, '#420e2b');
        ink.fillStyle = fruit;
        ink.strokeStyle = '#ea9950';
        ink.beginPath();
        ink.ellipse(x, y, r, r * 1.13, .45, 0, Math.PI * 2);
        ink.fill();
        ink.stroke();
    }
    return canvas;
}

export function coffeeBranches(ctx, rect, size, quality) {
    if (size < 22 || lightTier(quality) || !rallyOn('normals') || !globalThis.Path2D || !ctx.canvas?.ownerDocument) return;
    branch ??= paint(ctx.canvas.ownerDocument);
    if (!branch) return;
    const w = Math.min(size, rect.width * .32, rect.height * .45);
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(rect.x + (side < 0 ? rect.width : 0), rect.y + rect.height);
        ctx.scale(side, 1);
        ctx.imageSmoothingEnabled = true;
        ctx.globalAlpha *= .88;
        ctx.drawImage(branch, 0, -w * 2 / 3, w, w * 2 / 3);
        ctx.restore();
    }
}
