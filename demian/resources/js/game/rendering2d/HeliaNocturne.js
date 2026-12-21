import { drawCharacterFrame } from '../characters/CharacterFrame.js';

const MAX_PIXELS = 1024 * 1024;
const MAX_CROPS = 96;
const materials = new Map();
const unavailable = new WeakSet();
let sheets = new WeakMap();
let pixels = 0;
let sampler;

export function clearHeliaMaterials() {
    materials.clear();
    pixels = 0;
    sheets = new WeakMap();
    sampler = null;
}

export function usesHeliaMaterial(entity) {
    const meta = entity?.atlas?.meta;
    return meta?.slug === 'helia' && meta.variant !== 'runner';
}

export function nearestHeliaPose(entity, sample) {
    if (!usesHeliaMaterial(entity) || !(sample?.progress >= .25) || !sample.nextFrameName) return sample;
    const gait = entity.animator?.animationName;
    if (gait !== 'walk' && gait !== 'run' && gait !== 'sprint') return sample;
    const { frames } = entity.atlas;
    if (!frames[sample.nextFrameName]) return sample;
    const middle = sample.frameName + '~';
    if (frames[sample.frameName]?.intermediateTo === sample.nextFrameName && frames[middle] && sample.progress < .75) {
        return { ...sample, frameName: middle };
    }
    if (sample.progress < .5) return sample;
    return { ...sample, frameName: sample.nextFrameName };
}

function slope(data, a, i, b) {
    if (!data[a + 3] || !data[b + 3]) return 0;
    const left = data[i + 1] - data[a + 1];
    const right = data[b + 1] - data[i + 1];
    return left * right <= 0 ? 0 : Math.sign(left) * Math.min(20, Math.abs(left), Math.abs(right)) * .24;
}

export function lightHeliaCrop(data, width, height, output) {
    const stride = width * 4;
    for (let y = 0; y < height; y++) {
        const elevation = 1 - y / height;
        for (let x = 0; x < width; x++) {
            const i = y * stride + x * 4;
            const alpha = data[i + 3];
            if (!alpha) continue;
            const l = x ? i - 4 : i;
            const r = x + 1 < width ? i + 4 : i;
            const u = y ? i - stride : i;
            const d = y + 1 < height ? i + stride : i;
            const key = 1 - ((x ? data[l + 3] : 0) * .63 + (y ? data[u + 3] : 0) * .37) / 255;
            const bounce = x + 1 < width ? 1 - data[r + 3] / 255 : 1;
            const red = data[i], green = data[i + 1], blue = data[i + 2];
            const dark = Math.max(0, 1 - green / 108);
            const copper = Math.min(1, Math.max(0, (red - blue - 6) / 28)) * elevation;
            const cool = dark * (1 - copper);
            const metal = Math.max(0, Math.min(1, (green - 92) / 75)) * (1 - Math.min(1, Math.abs(red - blue) / 30));
            const rim = key * (.62 + .38 * elevation) * dark;
            const reflected = bounce * dark;
            const adjacent = ((data[l + 3] ? data[l + 1] : green) + (data[r + 3] ? data[r + 1] : green)
                + (data[u + 3] ? data[u + 1] : green) + (data[d + 3] ? data[d + 1] : green)) / 4;
            const detail = Math.max(-7, Math.min(10, (green - adjacent) * .21)) + metal * 9;
            const cr = red + detail + 12 * copper + 69 * rim + 20 * reflected;
            const cg = green + detail + 3 * cool + 3 * copper + 40 * rim + 26 * reflected;
            const cb = blue + detail + 12 * cool - 4 * copper + 14 * rim + 55 * reflected;
            const dx = slope(data, l, i, r);
            const dy = slope(data, u, i, d);
            for (let row = 0; row < 2; row++) {
                let p = (2 * y + row) * stride * 2 + x * 8;
                const vertical = row ? dy : -dy;
                for (let col = 0; col < 2; col++, p += 4) {
                    const shade = vertical + (col ? dx : -dx);
                    output[p] = cr + shade;
                    output[p + 1] = cg + shade;
                    output[p + 2] = cb + shade;
                    output[p + 3] = alpha;
                }
            }
        }
    }
}

function canvas(width, height) {
    const surface = typeof OffscreenCanvas === 'function'
        ? new OffscreenCanvas(width, height) : document.createElement('canvas');
    surface.width = width;
    surface.height = height;
    return surface;
}

export function detailHeliaFace(ctx, face) {
    const { image, source, x, y, roll, side, scale } = face;
    const [sx, sy, width, height, ax, ay] = source;
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.translate(x * 2, y * 2);
    ctx.scale(side, 1);
    ctx.rotate(roll);
    ctx.scale(scale * 2, scale * 2);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, sx, sy, width, height, -ax, -ay, width, height);
    ctx.restore();
}

function prepare(image, { x, y, w, h, face }) {
    if (!image || unavailable.has(image) || !w || !h || w > 256 || h > 256) return null;
    let crops = sheets.get(image);
    if (!crops) sheets.set(image, crops = new Map());
    const key = ((y * 65536 + x) * 512 + w) * 512 + h;
    const hit = crops.get(key);
    if (hit) {
        materials.delete(hit);
        materials.set(hit, crops);
        return hit.canvas;
    }
    try {
        sampler ??= canvas(256, 256).getContext('2d', { willReadFrequently: true });
        sampler.clearRect(0, 0, w, h);
        sampler.drawImage(image, x, y, w, h, 0, 0, w, h);
        const source = sampler.getImageData(0, 0, w, h);
        const surface = canvas(w * 2, h * 2);
        const context = surface.getContext('2d');
        const result = context.createImageData(w * 2, h * 2);
        lightHeliaCrop(source.data, w, h, result.data);
        context.putImageData(result, 0, 0);
        if (face) detailHeliaFace(context, face);
        const crop = { key, canvas: surface, size: w * h * 4 };
        while (pixels + crop.size > MAX_PIXELS || materials.size >= MAX_CROPS) {
            const oldest = materials.keys().next().value;
            materials.get(oldest).delete(oldest.key);
            materials.delete(oldest);
            pixels -= oldest.size;
        }
        pixels += crop.size;
        materials.set(crop, crops);
        crops.set(key, crop);
        return surface;
    } catch {
        sampler = null;
        unavailable.add(image);
        return null;
    }
}

export function drawActorFrame(ctx, entity, image, frame, x, y, width, height) {
    const surface = usesHeliaMaterial(entity) ? prepare(image, frame) : null;
    if (!surface) return drawCharacterFrame(ctx, image, frame, x, y, width, height);
    const trim = frame.trim;
    const sx = width / (trim?.w ?? frame.w);
    const sy = height / (trim?.h ?? frame.h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(surface, x + (trim?.x ?? 0) * sx, y + (trim?.y ?? 0) * sy, frame.w * sx, frame.h * sy);
}
