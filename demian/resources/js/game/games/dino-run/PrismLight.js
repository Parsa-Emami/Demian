import { rallyOn } from '../../rendering2d/RallySettings.js';

const casts = new WeakMap();

function prism(owner, cool) {
    const tile = owner.createElement('canvas');
    tile.width = 256;
    tile.height = 320;
    const ctx = tile.getContext('2d');
    if (!ctx) return null;
    const tint = cool ? ['#88cfff','#d5ecff','#baacff','#68e7ec'] : ['#ffd374','#fff4bf','#ff916b','#90e9e3'];
    ctx.translate(128, 0);
    for (let i = 0; i < 21; i++) {
        const x = (i - 10) * 7.4;
        const radius = i % 5 === 0 ? .85 : 3.2;
        const h = i * 79 % 43;
        const shade = ctx.createLinearGradient(x, h, x, 320);
        const c = tint[i % 7 === 0 ? 3 : i % 3];
        shade.addColorStop(0, c + '00');
        shade.addColorStop(.16, c + (i % 5 === 0 ? 'b0' : '45'));
        shade.addColorStop(.73, c + '18');
        shade.addColorStop(1, c + '00');
        ctx.fillStyle = shade;
        ctx.beginPath();
        ctx.moveTo(x - radius, h);
        ctx.lineTo(x + radius, h);
        ctx.lineTo((x + radius) * 1.65, 320);
        ctx.lineTo((x - radius) * 1.65, 320);
        ctx.fill();
    }
    return tile;
}

export function paneCast(ctx, px, height, viewWidth, night, reduced) {
    if (!ctx.canvas?.ownerDocument || !rallyOn('volumetric') || !rallyOn('sky') || height < 130) return;
    const drift = reduced || !rallyOn('motion') ? 0 : Math.max(-1, Math.min(1, (px - viewWidth * .5) / height));
    let cache = casts.get(ctx);
    if (!cache) casts.set(ctx, cache = []);
    const span = .34 * height;
    const beamHeight = height * .66;
    ctx.save();
    ctx.imageSmoothingQuality = 'low';
    ctx.translate(px, height * .189);
    ctx.transform(1, 0, -.21 + drift * .064, 1, 0, 0);
    const strength = ctx.globalAlpha * (.78 - Math.abs(drift) * .32);
    for (let i = 0; i < 2; i++) {
        const weight = i ? night : 1 - night;
        if (weight <= 0) continue;
        const plate = cache[i] ??= prism(ctx.canvas.ownerDocument, i);
        if (!plate) continue;
        ctx.globalAlpha = strength * weight;
        ctx.drawImage(plate, -span / 2, 0, span, beamHeight);
    }
    ctx.restore();
}
