import { floorRoute, salonRoute } from '../../../rendering2d/FloorRoutes.js';
import { cafeInlay } from './CafeInlay.js';
import { rallySky } from '../../../rendering2d/RallyLight.js';
import { cityFloor } from './CityFloor.js';
import { rainBehind } from '../../../rendering2d/CityLight.js';
import { optionalAssetPolicy } from '../../../characters/runtime/MobileNetworkPolicy.js';
import { CAFE_FBX } from '../../../shared/cafe/CafeWalkthroughScene.js';
import { drawCafeRelief } from '../../../rendering2d/CafeRelief.js';
import { FOYER_ART, GARDEN_ART, SALON_ART } from './GardenArt.js';
import { drawSalonFloor } from './SalonFloor.js';
import { drawSkyline, SkylineCache } from './SalonAtmosphere.js';
import { drawFoyerFloor } from './FoyerPresentation.js';

const tau = 2 * Math.PI;
const petals = ['#f6b1a5', '#c74750', '#ffd598', '#ffddce'];

function floorBands({ bounds, cellSize, floorRows }) {
    const bands = [];
    for (let first = 0; first < floorRows.length;) {
        const row = floorRows[first];
        let end = first + 1;
        while (end < floorRows.length && floorRows[end] === row) end++;
        for (const run of row.matchAll(/1+/g)) {
            bands.push({
                left: bounds.minX + run.index * cellSize,
                right: bounds.minX + (run.index + run[0].length) * cellSize,
                top: bounds.minZ + first * cellSize,
                bottom: bounds.minZ + end * cellSize,
            });
        }
        first = end;
    }
    return bands;
}

export const cafeSilhouette = Object.freeze(floorBands(CAFE_FBX).map(Object.freeze));

export function coveredRows(camera, joined) {
    const { viewportWidth: w, viewportHeight: h, position, pixelsPerUnit: p } = camera;
    if (!(p > 0)) return 0;
    const rx = (w / 2 + 2) / p;
    const left = position.x - rx, right = position.x + rx;
    const top = position.z - h / (2 * p);
    let cursor = top - 2 / p;
    for (const band of cafeSilhouette) {
        if (band.top > cursor) break;
        if (band.bottom <= cursor || left <= band.left || right >= band.right) continue;
        cursor = band.bottom;
        if (!joined) break;
    }
    return Math.max(0, Math.min(h, Math.floor((cursor - top) * p - 2)));
}

export function interiorCoversView(camera, joined) {
    return coveredRows(camera, joined) === camera.viewportHeight;
}

export function clipSkyline(ctx, camera, rows) {
    const { viewportWidth: width, viewportHeight: height } = camera;
    ctx.beginPath();
    ctx.rect(0, rows, width, height - rows);
    for (const band of cafeSilhouette) {
        const start = camera.worldToScreen({ x: band.left, z: band.top });
        const end = camera.worldToScreen({ x: band.right, z: band.bottom });
        const left = Math.max(0, Math.ceil(start.x + 2));
        const top = Math.max(rows, Math.ceil(start.y + 2));
        const right = Math.min(width, Math.floor(end.x - 2));
        const bottom = Math.min(height, Math.floor(end.y - 2));
        if (right > left && bottom > top) ctx.rect(left, top, right - left, bottom - top);
    }
    ctx.clip('evenodd');
}

function clipBuilding(ctx, camera) {
    ctx.beginPath();
    for (const { left, right, top, bottom } of cafeSilhouette) {
        const p = camera.worldToScreen({ x: left, z: top });
        const end = camera.worldToScreen({ x: right, z: bottom });
        ctx.rect(p.x, p.y, end.x - p.x, end.y - p.y);
    }
    ctx.clip();
}

function halo(ctx, x, z, radius, center, edge) {
    const light = ctx.createRadialGradient(x, z, 0, x, z, radius);
    light.addColorStop(0, center);
    light.addColorStop(1, edge);
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, z - radius, radius * 2, radius * 2);
}

function sunbeams(ctx, top, bottom) {
    ctx.save();
    ctx.transform(1, .55, 0, 1, -16, 0);
    const sun = ctx.createLinearGradient(0, 0, 30, 0);
    sun.addColorStop(0, '#ffe2ac42');
    sun.addColorStop(.32, '#ffdd9729');
    sun.addColorStop(1, '#ffc48c00');
    ctx.fillStyle = sun;
    for (let z = Math.floor((top - 18) / 18) * 18; z < bottom; z += 18) {
        for (const offset of [0, 3.55, 7.1]) {
            ctx.fillRect(0, z + offset, 30, 2.85);
            ctx.fillRect(0, z + offset + 3, 30, .14);
        }
    }
    ctx.restore();
}

function woodwork(ctx, x, top, bottom, side) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(side, 1);
    const shade = ctx.createLinearGradient(0, 0, 3.8, 0);
    shade.addColorStop(0, '#16162bc4');
    shade.addColorStop(1, '#16162b00');
    ctx.fillStyle = shade;
    ctx.fillRect(0, top, 3.8, bottom - top);
    ctx.fillStyle = '#22212a';
    ctx.fillRect(0, top, .65, bottom - top);
    ctx.fillStyle = '#a56a41';
    ctx.fillRect(.06, top, .11, bottom - top);
    ctx.fillStyle = '#dfac60';
    ctx.fillRect(.49, top, .055, bottom - top);
    for (let z = Math.ceil((top - 4) / 11) * 11 + 4; z < bottom; z += 11) {
        ctx.fillStyle = '#382430';
        ctx.fillRect(0, z - .79, 1.07, 1.58);
        ctx.fillStyle = '#a05837';
        ctx.fillRect(0, z - .7, .97, 1.3);
        ctx.fillStyle = '#ffcd7c';
        ctx.fillRect(0, z - .46, .99, .11);
        ctx.fillRect(0, z + .29, .99, .07);
        halo(ctx, .68, z, 3.9, '#ffb947aa', '#f8993600');
        ctx.fillStyle = '#fff4bf';
        ctx.beginPath();
        ctx.ellipse(.67, z, .21, .32, 0, 0, tau);
        ctx.fill();
    }
    ctx.restore();
}

function lighting(ctx, camera, quality) {
    const scale = camera.pixelsPerUnit;
    const origin = camera.worldToScreen({ x: 0, z: 0 });
    const top = -origin.y / scale;
    const bottom = (camera.viewportHeight - origin.y) / scale;
    ctx.save();
    ctx.translate(origin.x, origin.y);
    ctx.scale(scale, scale);
    const shadows = ctx.createLinearGradient(-16, 0, 16, 0);
    shadows.addColorStop(0, '#26203c70');
    shadows.addColorStop(.31, '#60284431');
    shadows.addColorStop(.55, '#7d30351f');
    shadows.addColorStop(1, '#111c37a6');
    ctx.fillStyle = shadows;
    ctx.fillRect(-16, top, 32, bottom - top);
    if (scale >= 8) {
        if (quality !== 'performance') sunbeams(ctx, top, bottom);
        for (const [x, z] of [[-.4, -5.6], [6.3, -17], [3, -30.6], [-6.4, -60], [.36, -68.76], [6.8, -104]]) {
            if (z > top - 7 && z < bottom + 7) halo(ctx, x, z, 7, '#ffca7645', '#ffbc6200');
        }
        for (const { left, right, top: start, bottom: end } of cafeSilhouette) {
            if (end < top || start > bottom || end - start < 1) continue;
            const a = Math.max(start, top - 4), b = Math.min(end, bottom + 4);
            woodwork(ctx, left, a, b, 1);
            woodwork(ctx, right, a, b, -1);
        }
    }
    ctx.restore();
}

export function drawPetals(ctx, camera, time, quality, reducedMotion, player) {
    if (reducedMotion || quality === 'performance' || camera.pixelsPerUnit < 9) return 0;
    const count = quality === 'high' ? 16 : 9;
    const { viewportWidth: w, viewportHeight: h, position, pixelsPerUnit: p } = camera;
    const wrap = (x, size) => ((x % size) + size) % size;
    ctx.save();
    for (let i = 0; i < count; i++) {
        const t = time * (.51 + .07 * (i % 4)) + i * 13;
        const x = wrap(w * .618 * i + p * (t * .82 + Math.sin(t) * 1.4 - position.x * .57), w + 32) - 16;
        const y = wrap(h * .381 * i + p * (t * .8 - position.z * .57), h + 32) - 16;
        const length = (.09 + .035 * (i % 4)) * p;
        ctx.fillStyle = petals[i % petals.length];
        ctx.globalAlpha = .58 + .24 * Math.sin(t);
        if (player?.bodyHeight > 0) {
            const dx = (x - player.anchorX) / player.bodyHeight;
            const dy = (y - player.anchorY) / player.bodyHeight + .5;
            const fade = Math.min(1, Math.max(0, (12 * dx * dx + 2.6 * dy * dy - 1) * 1.6));
            ctx.globalAlpha *= fade * fade * (3 - 2 * fade);
        }
        ctx.beginPath();
        ctx.ellipse(x, y, length, length * (.14 + .37 * Math.abs(Math.cos(t * 2))), t * .74, 0, tau);
        ctx.fill();
    }
    ctx.restore();
    return count;
}

export default class CafeGarden {
    constructor(ImageClass = globalThis.Image, network = optionalAssetPolicy(), { paced = false } = {}) {
        this.revision = 0;
        this.sky = new SkylineCache();
        this.salonReady = false;
        this.images = new Map();
        this.pending = new Set();
        this.waiting = new Map();
        this.readySince = null;
        if (typeof ImageClass !== 'function' || (network.deferBackground && network.reason !== 'offline')) return;
        const art = network.reason === 'limited-3g' ? GARDEN_ART : { ...FOYER_ART, ...GARDEN_ART };
        const load = (name, path, complete) => {
            const image = new ImageClass();
            this.pending.add(image);
            image.decoding = 'async';
            image.fetchPriority = 'low';
            const finish = ok => {
                if (!this.pending.delete(image)) return;
                image.onload = image.onerror = null;
                if (ok) complete(name, image);
            };
            image.onload = () => finish(true);
            image.onerror = () => finish(false);
            if (paced) this.waiting.set(image, path);
            else image.src = path;
        };
        const next = new Map();
        const promote = (name, image) => {
            next.set(name, image);
            if (next.size !== Object.keys(SALON_ART).length) return;
            for (const [key, value] of next) this.images.set(key, value);
            this.salonReady = true;
            this.revision++;
        };
        let missing = Object.keys(FOYER_ART).length;
        for (const [name, path] of Object.entries(art)) {
            if (name === 'canal' && network.reason === 'limited-3g') continue;
            load(name, path, (key, image) => {
                this.sky.dispose();
                this.images.set(key, image);
                this.revision++;
                if (Object.hasOwn(FOYER_ART, key) && --missing === 0) {
                    for (const [id, url] of Object.entries(SALON_ART)) load(id, url, promote);
                }
            });
        }
    }

    advanceLoading(playerReady, now = performance.now()) {
        if (!this.waiting.size) return;
        if (!playerReady) {
            this.readySince = null;
            return;
        }
        this.readySince ??= now;
        if (now - this.readySince < 250) return;
        for (const [image, path] of this.waiting) {
            if (this.pending.size - this.waiting.size >= 2) break;
            this.waiting.delete(image);
            image.src = path;
        }
    }

    drawExterior(ctx, camera, reducedMotion, time, quality) {
        const { viewportWidth: w, viewportHeight: h, position, pixelsPerUnit: p } = camera;
        const rows = coveredRows(camera, this.salonReady);
        if (rows === h) return;
        if (this.salonReady) {
            ctx.save();
            clipSkyline(ctx, camera, rows);
            drawSkyline(ctx, camera, this.images, reducedMotion, time, quality, this.sky);
            ctx.restore();
            return;
        }
        const image = this.images.get('canal');
        if (!image) return;
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.globalAlpha = p < 8 ? .32 : .71;
        const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight) * 1.035;
        const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
        const dx = reducedMotion ? 0 : -w * .014 * Math.tanh(position.x / 8);
        const dy = reducedMotion ? 0 : -h * .015 * Math.tanh((position.z + 35) / 60);
        ctx.drawImage(image, (w - width) * .5 + dx, (h - height) * .5 + dy, width, height);
        rallySky(ctx, 0, 0, w, h, .34);
        ctx.restore();
        rainBehind(ctx,0,0,w,h,time,reducedMotion,quality,dx/w);
    }

    foyerReady(camera) {
        return camera.pixelsPerUnit >= 8 && this.images.has('parquet') && this.images.has('salon') && this.images.has('loggia');
    }

    roomKey(camera, cafe) {
        const accents = Number(this.images.has('runner')) + 2 * Number(this.images.has('planter'));
        if (this.salonReady) return `salon:${accents}`;
        return `${cafe.revision}:${this.foyerReady(camera)}:${accents}`;
    }

    drawRoom(ctx, camera, cafe, environmentPalette, showRoute = true) {
        const { quality } = cafe.stream.profile;
        ctx.save();
        clipBuilding(ctx, camera);
        if (this.salonReady) {
            drawSalonFloor(ctx, camera, this.images, quality);
            drawFoyerFloor(ctx, camera, this.images);
            cafeInlay(ctx, camera, quality, true);
            cityFloor(ctx,camera,quality,this.images);
            if (showRoute) floorRoute(ctx, camera, salonRoute, 'salon', quality);
            ctx.restore();
            return;
        }
        cafe.draw(ctx, camera, { prepared: true, environmentPalette });
        const foyer = this.foyerReady(camera);
        const rug = !foyer && this.images.get('runner');
        if (rug && camera.pixelsPerUnit >= 8) {
            const rect = camera.worldRect({ x: .25, z: -10.2 }, { x: 3.82, z: 7.64 });
            if (rect.y < camera.viewportHeight && rect.y + rect.height > 0) {
                ctx.imageSmoothingEnabled = true;
                ctx.fillStyle = '#27183099';
                ctx.fillRect(rect.x + 2, rect.y + 4, rect.width, rect.height);
                ctx.drawImage(rug, rect.x, rect.y, rect.width, rect.height);
            }
        }
        drawCafeRelief(ctx, camera, { quality, planterImage: this.images.get('planter'), foyer });
        lighting(ctx, camera, quality);
        if (foyer) drawFoyerFloor(ctx, camera, this.images);
        cafeInlay(ctx, camera, quality, foyer || Boolean(rug));
        cityFloor(ctx,camera,quality,this.images);
        if (showRoute) floorRoute(ctx, camera, salonRoute, 'salon', quality);
        ctx.restore();
    }

    dispose() {
        this.sky.dispose();
        for (const image of this.pending) {
            image.onload = image.onerror = null;
            image.removeAttribute('src');
        }
        this.salonReady = false;
        this.waiting.clear();
        this.pending.clear();
        this.images.clear();
    }
}
