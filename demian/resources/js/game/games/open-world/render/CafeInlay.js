import { compass } from '../../../rendering2d/CafeCompass.js';
import { lightTier } from '../../../rendering2d/CityLight.js';

const turn = Math.PI * 2;
const runs = [
    [-49, -26.7, 0, 2.52], [-24.6, -17.4, 0, 2.52],
    [-66.15, -61.3, .36, 2.52], [-86.2, -79.4, 3.06, 1.45],
    [-118.8, -110.3, -2.25, 1.58], [-167, -145, 0, 11.87],
];

function enamel(ctx, start, end, x, half, detail) {
    const length = end - start;
    ctx.save();
    ctx.translate(x, start);
    const tint = ctx.createLinearGradient(-half, 0, half, 0);
    tint.addColorStop(0, '#1a264158');
    tint.addColorStop(.16, '#17415229');
    tint.addColorStop(.5, '#34203714');
    tint.addColorStop(.84, '#17415229');
    tint.addColorStop(1, '#1a264158');
    ctx.fillStyle = tint;
    ctx.fillRect(-half, 0, half * 2, length);
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.translate(half, 0);
        ctx.fillStyle = '#162c36a3';
        ctx.fillRect(-.12, 0, .24, length);
        ctx.fillStyle = '#e6b36cbb';
        for (const dx of [-.16, .095]) ctx.fillRect(dx, 0, .053, length);
        const pieces = Math.max(1, Math.round(length / 3.15));
        const h = length / pieces;
        for (let i = 0; i < pieces; i++) {
            ctx.save();
            ctx.translate(0, h * (i + .5));
            ctx.lineWidth = .035;
            ctx.strokeStyle = '#ffd894ce';
            ctx.fillStyle = '#123941';
            ctx.beginPath();
            ctx.moveTo(0, -.62);
            ctx.quadraticCurveTo(.09, -.18, .39, 0);
            ctx.quadraticCurveTo(.09, .18, 0, .62);
            ctx.quadraticCurveTo(-.09, .18, -.39, 0);
            ctx.quadraticCurveTo(-.09, -.18, 0, -.62);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#f9cf8d';
            ctx.beginPath();
            ctx.ellipse(0, 0, .092, .18, 0, 0, turn);
            ctx.fill();
            if (detail) {
                ctx.strokeStyle = '#ffdfa287';
                ctx.beginPath();
                ctx.moveTo(-.41, -.04);
                ctx.quadraticCurveTo(-.54, -h * .31, -.15, -h * .5);
                ctx.moveTo(-.41, .04);
                ctx.quadraticCurveTo(-.54, h * .31, -.15, h * .5);
                ctx.stroke();
            }
            ctx.restore();
        }
        ctx.restore();
    }
    ctx.restore();
}

export function cafeInlay(ctx, camera, quality, decorated) {
    const unit = camera.pixelsPerUnit;
    if (unit < 8) return;
    const origin = camera.worldToScreen({ x: 0, z: 0 });
    const top = -origin.y / unit, bottom = (camera.viewportHeight - origin.y) / unit;
    const detail = !lightTier(quality) && unit >= 14;
    ctx.save();
    ctx.translate(origin.x, origin.y);
    ctx.scale(unit, unit);
    for (const [start, end, x, half] of runs) {
        if (start < bottom && end > top) enamel(ctx, start, end, x, half, detail);
    }
    if (!decorated && top < -5 && bottom > -18) {
        ctx.save();
        ctx.translate(.36, -11.5);
        ctx.globalAlpha *= .54;
        const wash = ctx.createRadialGradient(0, 0, .4, 0, 0, 6.32);
        wash.addColorStop(0, '#8f6634');
        wash.addColorStop(.74, '#2c4445');
        wash.addColorStop(1, '#39264100');
        ctx.fillStyle = wash;
        ctx.fillRect(-6.32, -6.32, 12.64, 12.64);
        compass(ctx, 5.45, true);
        ctx.restore();
    }
    ctx.restore();
}
