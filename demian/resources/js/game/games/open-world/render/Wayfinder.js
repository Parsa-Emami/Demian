import { waystoneSetting } from './Marquetry.js';
import { halo, lightTier } from '../../../rendering2d/CityLight.js';
import { rallyOn } from '../../../rendering2d/RallySettings.js';
import { compass } from '../../../rendering2d/CafeCompass.js';

const tau = 2 * Math.PI;
const sealRadius = 2.6;
const size = 320;

function sealSprite(active) {
    const image = globalThis.document?.createElement('canvas');
    if (!image) return null;
    image.width = image.height = size;
    const ink = image.getContext('2d');
    if (!ink) return null;
    ink.translate(size / 2, size / 2);
    compass(ink, size / 2 - 3, active);
    return image;
}

export function drawWaystone(ctx, camera, point, state, cache, time, cinema = false) {
    const radius = sealRadius * camera.pixelsPerUnit;
    const { x, y } = camera.worldToScreen(point);
    const extent = cinema ? radius * 1.25 : radius;
    if (x < -extent || y < -extent || x > camera.viewportWidth + extent || y > camera.viewportHeight + extent) return;
    ctx.save();
    ctx.translate(x, y);
    if (cinema) waystoneSetting(ctx, radius, state, time);
    if (radius > 17 && !cache.has(state)) cache.set(state, sealSprite(state));
    const image = cache.get(state);
    if (image && radius > 17) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'low';
        ctx.globalAlpha = state ? .92 : .72;
        ctx.drawImage(image, -radius, -radius, radius * 2, radius * 2);
        ctx.globalAlpha = 1;
        if (time && rallyOn('scattering')) {
            const t = time * .57;
            halo(ctx, Math.cos(t) * radius * .9, Math.sin(t) * radius * .9, radius * .26, radius * .23, .67);
        }
    }
    const core = Math.max(4, Math.min(radius * .17, 18));
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = state ? '#14554f' : '#2a2230';
    ctx.strokeStyle = state ? '#9bffe1' : '#ffdb8e';
    ctx.lineWidth = Math.max(1.25, core * .14);
    ctx.fillRect(-core, -core, core * 2, core * 2);
    ctx.strokeRect(-core, -core, core * 2, core * 2);
    ctx.fillStyle = ctx.strokeStyle;
    if (state) ctx.fillRect(-core * .45, -core * .45, core * .9, core * .9);
    ctx.restore();
}

export function drawKeepsake(ctx, x, y, radius, kind, phase, silhouette = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(radius, radius);
    if (!silhouette) {
        halo(ctx, 0, .56, 1.1, .38, .65, 2);
        if (rallyOn('scattering')) halo(ctx, 0, -.47, 2.1, 2.1, .62, kind === 'postcard' ? 1 : 0);
    }
    ctx.translate(0, -.5 - Math.sin(phase) * .12);
    ctx.rotate(kind === 'postcard' ? -.18 : .42);
    ctx.lineWidth = .12;
    if (kind === 'postcard') {
        ctx.fillStyle = '#ffe4be';
        ctx.strokeStyle = '#552f29';
        ctx.beginPath();
        ctx.roundRect(-1, -.64, 2, 1.28, .14);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#aa6946';
        ctx.beginPath();
        ctx.moveTo(-.9, -.55);
        ctx.lineTo(0, .13);
        ctx.lineTo(.9, -.55);
        ctx.stroke();
        ctx.fillStyle = '#b53746';
        ctx.beginPath();
        ctx.arc(0, .08, .24, 0, tau);
        ctx.fill();
    } else {
        ctx.fillStyle = '#632f29';
        ctx.strokeStyle = '#ffe7ae';
        ctx.beginPath();
        ctx.ellipse(0, 0, .63, .93, 0, 0, tau);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#ffc77e';
        ctx.beginPath();
        ctx.moveTo(.05, -.82);
        ctx.bezierCurveTo(-.56, -.25, .54, .15, -.12, .87);
        ctx.stroke();
        ctx.fillStyle = '#b96f41';
        ctx.beginPath();
        ctx.ellipse(-.36, -.17, .093, .31, -.16, 0, tau);
        ctx.fill();
    }
    ctx.restore();
}

export function animateWayfinding(quality, reduced) {
    return !reduced && !lightTier(quality) && rallyOn('motion');
}
