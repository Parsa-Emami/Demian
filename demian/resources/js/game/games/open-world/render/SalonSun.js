import { dappledShade } from './Marquetry.js';
import { swallows } from '../../../rendering2d/Horizon.js';
import { glint } from '../../../rendering2d/CutGlass.js';
import { roseWindow } from '../../../rendering2d/CafeRosette.js';
import { projectedCanopy } from './GlassCanopy.js';
import { halo, lightTier } from '../../../rendering2d/CityLight.js';
import { contactShade, floorProjection, lightShaft, paintMaterial, rallyOn, sunGlow } from '../../../rendering2d/RallyLight.js';
import { FOYER } from './FoyerLayout.js';
import { SALON_PIECES } from './SalonLayout.js';
import { stamp } from './SalonAtlas.js';

const furniture = [FOYER.counter, FOYER.table, FOYER.cabinet, FOYER.returnCounter, FOYER.railing, ...FOYER.planters, ...SALON_PIECES];
const skylights = [7, -8, -24, -40, -59, -76, -94, -111, -129, -146, -162];

const stainedGlass = new Set([-8, -24, -76, -111, -146]);

function furnitureShade(ctx, x, y, w, h, light) {
    contactShade(ctx, x, y, w * .71, h * .22 + .48, .43);
    if (light) return;
    contactShade(ctx, x - .34 * w, y, w * .24, .45, .6);
    contactShade(ctx, x + .34 * w, y, w * .24, .45, .6);
    contactShade(ctx, x - .78, y + .53, w * .78, Math.min(3.2, .48 + h * .33), .37, -.64);
}

function windowPanes(ctx, z, cold, light) {
    const x = z === -8 ? 0 : Math.sin(z) * 4;
    if (rallyOn('sky')) {
        halo(ctx, x - 6, z + 1, 12, 8, .26, 1);
        halo(ctx, x + 5, z, 13, 9, .23, cold ? 1 : 0);
    }
    if (light) return;
    if (stainedGlass.has(z)) projectedCanopy(ctx, x, z, cold);
    else if (rallyOn('sky')) {
        ctx.save();
        ctx.transform(1, .49, -.21, .58, x, z);
        ctx.imageSmoothingEnabled = true;
        const threshold = z === 7 || z === -162;
        ctx.globalAlpha *= threshold ? .17 : .235;
        roseWindow(ctx, 0, 0, threshold ? 6.4 : 7.8, cold ? 2 : z < -44 ? 1 : 0);
        ctx.restore();
    }
    if (rallyOn('shadows')) {
        ctx.save();
        ctx.transform(1, .3, -.65, 1, x, z);
        for (const x of [-4, 4]) {
            for (const y of [-4.6, -1.3, 3.8]) halo(ctx, x, y, 7.8, .26, .32, 2);
            for (let i = 0; i < 7; i++) {
                const offset = Math.sin(i * 3.9 + z);
                halo(ctx, x * 1.52 + offset, -3.1 + i * .72, .36 + .18 * offset, .61, .32, 2);
            }
        }
        for (let k = -2; k <= 2; k++) halo(ctx, k * 3.5, -.3, .19, 6.5, .31, 2);
        ctx.restore();
    }
    if (rallyOn('volumetric')) {
        lightShaft(ctx, x + 6.1, z - 7, 9, 18, -12, .48, cold);
        lightShaft(ctx, x + 9.4, z - 7, 3.6, 16, -10.66, .32, cold);
        lightShaft(ctx, x + .6, z - 7, 1.8, 15, -10, .23, cold);
    }
    if (rallyOn('scattering')) {
        sunGlow(ctx, x + 1.6, z - 2, 4.8, 1.75, .32, cold);
        sunGlow(ctx, x - 2.8, z + 3.2, 3.3, 1.5, .22, !cold);
    }
}

export function paintSalonLight(ctx, camera, quality) {
    const { pixelsPerUnit: p, viewportWidth: w, viewportHeight: h } = camera;
    if (p < 8) return;
    const origin = camera.worldToScreen({ x: 0, z: 0 });
    const left = -origin.x / p, right = left + w / p;
    const top = -origin.y / p, bottom = top + h / p;
    const light = lightTier(quality);
    ctx.save();
    ctx.imageSmoothingQuality = 'low';
    if (!light) {
        const surface = (kind, a, b) => {
            const start = Math.max(a, top), end = Math.min(b, bottom);
            if (start >= end) return;
            paintMaterial(ctx, 0, origin.y + start * p, w, (end - start) * p, {
                kind, scale: p / 32, offsetX: origin.x, offsetY: origin.y, alpha: kind === 'wood' ? .62 : .78,
            });
        };
        surface('stone', -172, -96.48);
        surface('wood', -96.48, 0);
        surface('stone', 0, 13.32);
    }
    ctx.translate(origin.x, origin.y);
    ctx.scale(p, p);
    for (const z of skylights) {
        if (z + 11 >= top && z - 9 <= bottom) windowPanes(ctx, z, z < -96, light);
    }
    for (const item of furniture) {
        if (item.depth + 4 < top || item.depth - 4 > bottom || item.x + item.width + 3 < left || item.x - 3 > right) continue;
        furnitureShade(ctx, item.x + .5 * item.width, item.depth, item.width, item.height, light);
    }
    ctx.restore();
}

export function glazedPatch(ctx, images, x, y, rx, ry) {
    if (!rallyOn('reflection')) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const glaze = ctx.createLinearGradient(0, -1, 0, 1);
    glaze.addColorStop(0, '#22304d62');
    glaze.addColorStop(.36, '#21345154');
    glaze.addColorStop(.77, '#71d2db23');
    glaze.addColorStop(.95, '#ffd9a447');
    glaze.addColorStop(1, '#ffe1a07e');
    ctx.fillStyle = glaze;
    ctx.fillRect(-1, -1, 2, 2);
    halo(ctx, .55, .8, .29, .029, .83);
    halo(ctx, -.68, -.66, .22, .026, .62, 1);
    if (images.has('counterwork')) {
        ctx.globalAlpha *= .27;
        ctx.scale(1, -1);
        stamp(ctx, images, 'lamp', .1, -1.22, .76, 2.34);
    }
    ctx.restore();
}

export function skylightFacets(ctx, camera, seconds, reduced) {
    const { pixelsPerUnit: p, viewportWidth: w, viewportHeight: h } = camera;
    if (p < 8 || !rallyOn('sky') || (!rallyOn('reflection') && !rallyOn('shadows'))) return;
    const origin = camera.worldToScreen({ x: 0, z: 0 });
    const time = reduced || !rallyOn('motion') ? 0 : seconds * .87;
    for (const z of skylights) {
        const cy = origin.y + z * p;
        if (cy < -6 * p || cy > h + 6 * p) continue;
        const cx = origin.x + (z === -8 ? 0 : Math.sin(z) * 4) * p;
        if (cx < -8 * p || cx > w + 8 * p) continue;
        dappledShade(ctx, cx, cy, p, z, seconds, reduced);
        if (!rallyOn('reflection')) continue;
        const glass = stainedGlass.has(z);
        if (glass) floorProjection(ctx, 'salon', cx - 1.7 * p, cy + 2.4 * p, 10.1 * p, 4.2 * p, .26, z < -96);
        const count = glass ? 12 : 8;
        for (let i = 0; i < count; i++) {
            const angle = i * Math.PI * 2 / count + (glass ? z * .12 : 0);
            const u = Math.sin(angle), v = -Math.cos(angle);
            const x = cx + p * (glass ? 5.78 * u - 1.87 * v : 5 * u - 1.05 * v);
            const y = cy + p * (glass ? 2.21 * u + 4.165 * v : 2.45 * u + 2.9 * v);
            if (x < -p || x > w + p || y < -p || y > h + p) continue;
            const light = (.5 + .5 * Math.cos(time + angle * 2 + z)) ** 4;
            const cool = z < -96 ? i % 3 !== 2 : i % 3 === 2;
            ctx.save();
            ctx.globalAlpha *= .14 + .26 * light;
            ctx.fillStyle = cool ? '#7cdfea' : '#ffc571';
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + p * .43, y + p * .08);
            ctx.lineTo(x - p * 1.2, y + p * .78);
            ctx.fill();
            ctx.restore();
            glint(ctx, x, y, p * (.17 + .37 * light), cool, .68 * light);
        }
    }
}

export function passingShadows(ctx, camera, seconds, quality, reduced) {
    const { pixelsPerUnit: scale, viewportWidth: width, viewportHeight: height } = camera;
    if (reduced || scale < 8 || lightTier(quality) || !rallyOn('sky') || !rallyOn('shadows') || !rallyOn('motion')) return;
    const origin = camera.worldToScreen({ x: 0, z: 0 });
    for (const z of skylights) {
        const y = origin.y + z * scale;
        if (y < -5 * scale || y > height + 5 * scale) continue;
        const t = (seconds * .22 - z * .49) % 3;
        if (t >= 1) continue;
        const x = origin.x + ((z === -8 ? 0 : Math.sin(z) * 4) + (t - .5) * 15) * scale;
        if (x < -4 * scale || x > width + 4 * scale) continue;
        ctx.save();
        ctx.globalAlpha *= Math.sin(t * Math.PI) * .38;
        ctx.transform(scale, scale * .36, -scale * .26, scale * .81, x, y + (t - .5) * scale * 5);
        swallows(ctx, 0, 0, .108, seconds * 11);
        ctx.restore();
    }
}
