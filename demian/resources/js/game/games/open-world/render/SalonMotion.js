import { halo, lightTier } from '../../../rendering2d/CityLight.js';
import { rallyOn } from '../../../rendering2d/RallySettings.js';
import { entranceWater, inside } from '../../../shared/cafe/WetFloor.js';

const speeds = { walk: .42, run: .68, sprint: .91, land: 1 };

export class FootfallSpray {
    constructor() {
        this.steps = [{}, {}, {}];
        this.index = 0;
    }

    spawn(actor, kind) {
        const force = speeds[kind];
        const point = kind === 'land' ? actor?.position : actor?.animator?.worldLocomotion?.contact;
        if (!(force > 0) || !point || !Number.isFinite(actor.presentationTime) || !rallyOn('particles')) return;
        const { x, z } = point;
        const step = this.steps[this.index];
        step.time = actor.presentationTime;
        step.x = x;
        step.z = z;
        step.force = force;
        step.wet = entranceWater.some(mask => inside(mask, x, z));
        const dx = (actor.position?.x ?? x) - (actor.previousRenderPose?.x ?? x);
        const dz = (actor.position?.z ?? z) - (actor.previousRenderPose?.z ?? z);
        const length = Math.max(.02, Math.hypot(dx, dz));
        step.dx = dx / length;
        step.dz = dz / length;
        this.index = (this.index + 1) % this.steps.length;
    }

    clear() {
        for (const step of this.steps) step.time = undefined;
    }

    draw(ctx, camera, time, quality, reduced) {
        const p = camera.pixelsPerUnit;
        if (p < 8 || reduced || lightTier(quality) || !rallyOn('particles')) {
            this.clear();
            return 0;
        }
        let count = 0;
        for (const step of this.steps) {
            const t = (time - step.time) / .45;
            if (!(t >= 0 && t < 1)) continue;
            const at = camera.worldToScreen(step);
            const reach = (1 - Math.exp(-3.2 * t)) * step.force * p;
            const lift = t * (1 - t) * step.force * p;
            const total = Math.round(4 + 8 * step.force);
            const alpha = (1 - t) ** 2;
            ctx.save();
            halo(ctx, at.x, at.y, .76 * reach, .38 * reach, .26 * alpha, step.wet ? 1 : 0);
            for (let i = 0; i < total; i++) {
                const a = i * 2.4 + step.z;
                const radius = p * (.013 + .008 * (i % 3));
                const x = at.x + reach * (.81 * Math.cos(a) - .42 * step.dx);
                const y = at.y + reach * (.3 * Math.sin(a) - .29 * step.dz) - lift * (1.3 + .49 * (i % 4));
                ctx.globalAlpha = alpha;
                ctx.fillStyle = i % 3 === 0 ? '#fff7da' : step.wet ? '#a4e7fc' : '#ffc47a';
                ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
                count++;
            }
            ctx.restore();
        }
        return count;
    }
}

export function blurPassingFloor(ctx, cache, camera, dx, dz, dt, quality, reduced) {
    const { viewportWidth: width, viewportHeight: height, pixelsPerUnit: p, position } = camera;
    if (reduced || lightTier(quality) || !rallyOn('motion') || !cache.pose || p < 8 || !(dt > 0 && dt < .1)) return;
    const distance = Math.hypot(dx, dz);
    if (distance <= dt * 4 || distance > dt * 14) return;
    const ratio = cache.pose.ppu / p;
    const x = (cache.canvas.width - width * ratio) * .5 + (position.x - cache.pose.x) * cache.pose.ppu;
    const y = (cache.canvas.height - height * ratio) * .5 + (position.z - cache.pose.z) * cache.pose.ppu;
    const travel = Math.min(1, 1 / (60 * dt), Math.min(width, height) * .04 / (distance * p));
    const strength = Math.min(1, (distance / dt - 4) * .32);
    ctx.save();
    ctx.imageSmoothingQuality = 'low';
    const dense = width * height > 1000000;
    const samples = !dense && quality === 'high' ? 2 : 1;
    for (let i = 1; i <= samples; i++) {
        const weight = (dense ? .74 : i * .5) * travel;
        const sx = x - dx * weight * cache.pose.ppu;
        const sy = y - dz * weight * cache.pose.ppu;
        const band = dense ? Math.round(height * .048) : height * (i === 1 ? .13 : .07);
        ctx.globalAlpha = strength * (i === 1 ? .22 : .14);
        ctx.drawImage(cache.canvas, sx, sy, width * ratio, band * ratio, 0, 0, width, band);
        ctx.drawImage(cache.canvas, sx, sy + (height - band) * ratio, width * ratio, band * ratio, 0, height - band, width, band);
    }
    ctx.restore();
}
