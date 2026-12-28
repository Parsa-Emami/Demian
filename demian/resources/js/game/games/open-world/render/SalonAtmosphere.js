import { rallyRevision } from '../../../rendering2d/RallySettings.js';
import { rallySky } from '../../../rendering2d/RallyLight.js';
import { halo, lightTier, rainBehind } from '../../../rendering2d/CityLight.js';
import { box } from './SalonCanvas.js';
import { stamp } from './SalonAtlas.js';
import { SALON_THRESHOLD } from './SalonLayout.js';

const tau = Math.PI * 2;

function panorama(ctx, image, width, height, dx, dy) {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight) * 1.067;
    const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
    ctx.drawImage(image, (width - w) / 2 + dx * width, (height - h) / 2 + dy * height, w, h);
}

function lintel(ctx, images, y, width, scale, left, right) {
    const shadow = ctx.createLinearGradient(0, y - scale * 2, 0, y + scale * 3);
    shadow.addColorStop(0, '#07092300');
    shadow.addColorStop(.4, '#070923e6');
    shadow.addColorStop(1, '#07092300');
    box(ctx, shadow, 0, y - 2 * scale, width, 5 * scale);
    box(ctx, '#221523', 0, y - scale * .46, width, scale * .92);
    for (const d of [-.39, -.2, .29]) box(ctx, '#d79542', 0, y + scale * d, width, scale * .07);
    for (const [edge, direction] of [[left, -1], [right, 1]]) {
        ctx.save();
        ctx.translate(edge, y);
        ctx.scale(direction * scale, scale);
        stamp(ctx, images, 'garland', -.1, -1, 13.5, 4.5);
        ctx.restore();
    }
}

export class SkylineCache {
    draw(ctx, width, height, key, paint) {
        if (width * height > 400000 || !ctx.canvas?.ownerDocument) {
            this.dispose();
            return paint(ctx);
        }
        if (this.last !== key) {
            this.last = key;
            return paint(ctx);
        }
        this.ink ??= ctx.canvas.ownerDocument.createElement('canvas').getContext('2d');
        if (!this.ink || this.ink.isContextLost?.()) {
            this.dispose();
            return paint(ctx);
        }
        const { canvas } = this.ink;
        if (this.baked !== key) {
            if (canvas.width !== width) canvas.width = width;
            if (canvas.height !== height) canvas.height = height;
            this.ink.clearRect(0, 0, width, height);
            paint(this.ink);
            this.baked = key;
        }
        ctx.drawImage(canvas, 0, 0);
    }

    dispose() {
        if (this.ink) this.ink.canvas.width = this.ink.canvas.height = 1;
        this.ink = this.last = this.baked = null;
    }
}

function paintSky(ctx, images, w, h, dx, dy, y, overview, night) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    if (y < h) panorama(ctx, images.get('canal'), w, h, dx, dy);
    if (y > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, Math.min(h, y));
        ctx.clip();
        panorama(ctx, images.get('skyline'), w, h, dx * .72, dy * .72);
        ctx.restore();
    }
    box(ctx, overview ? '#0b1028ae' : '#090c233e', 0, 0, w, h);
    rallySky(ctx, 0, 0, w, h, overview ? .17 : .46, night);
    halo(ctx,w*.54,h*.43,w*.74,h*.57,.13,1);
    ctx.restore();
}

export function drawSkyline(ctx, camera, images, reducedMotion, time, quality, cache) {
    const { viewportWidth: w, viewportHeight: h, position, pixelsPerUnit } = camera;
    const overview = pixelsPerUnit < 8;
    const y = overview || !images.has('canal') ? Infinity : camera.worldToScreen({ x: 0, z: SALON_THRESHOLD }).y;
    const dx = reducedMotion ? 0 : -.025 * Math.tanh(position.x / 9);
    const dy = reducedMotion ? 0 : -.024 * Math.tanh((position.z + 62) / 51);
    const night = position.z < -96;
    const paint = target => paintSky(target, images, w, h, dx, dy, y, overview, night);
    if (cache) {
        const key = [w, h, Math.round(dx * w * 8), Math.round(dy * h * 8), Math.max(0, Math.min(h, y)),
            overview, night, rallyRevision()].join('/');
        cache.draw(ctx, w, h, key, paint);
    } else paint(ctx);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    rainBehind(ctx,0,0,w,h,time,reducedMotion,quality,dx);
    const left = camera.worldToScreen({ x: -15.84, z: 0 }).x;
    const right = camera.worldToScreen({ x: 15.84, z: 0 }).x;
    if (y > -4 * pixelsPerUnit && y < h + 2 * pixelsPerUnit) lintel(ctx, images, y, w, pixelsPerUnit, left, right);
    for (const [edge, direction] of [[left, -1], [right, 1]]) {
        const length = direction * pixelsPerUnit * 4.5;
        const shade = ctx.createLinearGradient(edge, 0, edge + length, 0);
        shade.addColorStop(0, '#09071c9e');
        shade.addColorStop(1, '#09071c00');
        box(ctx, shade, edge, 0, length, h);
    }
    ctx.restore();
}

export function drawSalonAtmosphere(ctx, camera, time, quality, reducedMotion) {
    const { pixelsPerUnit: scale, viewportWidth: width, viewportHeight: height, position } = camera;
    if (reducedMotion || lightTier(quality) || scale < 8) return 0;
    const count = quality === 'high' ? 18 : 10;
    const radius = height / scale / 2;
    const wrap = 2 * radius + 6;
    ctx.save();
    let visible = 0;
    for (let i = 0; i < count; i++) {
        const phase = i * 2.4 + time * .62;
        const x = (i % 2 ? 1 : -1) * (9 + 5 * Math.cos(i * 2.7) + Math.sin(phase));
        const z = ((i * 11.24 - time * .46 - position.z) % wrap + wrap) % wrap + position.z - radius - 3;
        const p = camera.worldToScreen({ x, z });
        if (p.x < 0 || p.x > width || p.y < 0 || p.y > height || z > 10 || z < -171) continue;
        const size = scale * (.052 + .032 * Math.sin(phase * 2));
        ctx.globalAlpha = .27 + .22 * Math.sin(phase * 1.7);
        ctx.fillStyle = z < -93 ? '#68ecff' : '#ffba47';
        ctx.beginPath();
        ctx.arc(p.x, p.y, size * 2.55, 0, tau);
        ctx.fill();
        ctx.globalAlpha = .74;
        ctx.fillStyle = '#fff4c2';
        ctx.beginPath();
        ctx.arc(p.x, p.y, size, 0, tau);
        ctx.fill();
        visible++;
    }
    ctx.restore();
    return visible;
}
