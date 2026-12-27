import { paintRunnerSlide, runnerSlidePose, finishRunner, runnerProfile } from './HeliaRunnerArms.js';
import { drawExpression, reaction } from './HeliaExpression.js';
import { paintContour } from './HeliaContours.js';
import { clearClassicFrames, drawBoundFrame, drawCharacterFrame } from '../characters/CharacterFrame.js';

const MAX_PIXELS = 1024 * 1024;
const MAX_CROPS = 96;
const materials = new Map();
const unavailable = new WeakSet();
let sheets = new WeakMap();
let pixels = 0;
let sampler;
let tailoring;

export function clearHeliaMaterials() {
    clearClassicFrames();
    materials.clear();
    pixels = 0;
    sheets = new WeakMap();
    tailoring = null;
    sampler = null;
}

export function usesHeliaMaterial(entity) {
    const meta = entity?.atlas?.meta;
    return (meta?.slug === 'helia' || (meta?.slug === 'hannaneh' && meta.classicRevision)) && meta.variant !== 'runner';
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

export function lightHeliaCrop(data, width, height, output, factor = 2) {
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
            for (let row = 0; row < factor; row++) {
                let p = (factor * y + row) * stride * factor + x * 4 * factor;
                const vertical = (row * 2 / (factor - 1) - 1) * dy;
                for (let col = 0; col < factor; col++, p += 4) {
                    const shade = vertical + (col * 2 / (factor - 1) - 1) * dx;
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

function contourFor(set, frame) {
    if (!set || typeof Path2D !== 'function') return null;
    const { data, heads, anchors, turnaround } = set;
    if (frame.face) {
        const name = frame.contourName;
        const row = data.joints[data.world[name]];
        const lateral = data.joints[data.world[name.replace(/^world_[a-z]+_/, 'world_e_')]];
        const world = lateral && { name, lateral, art: turnaround };
        return row && { row, face: frame.face, world };
    }
    if (!frame.fighter) return null;
    const { group, direction, key, scale } = frame.fighter;
    const anchor = data[group]?.[direction]?.[key];
    if (!anchor) return null;
    const [index, id, dx, dy] = anchor;
    if (!data.joints[index] || !anchors[id]) return null;
    return { row: data.joints[index], combat: { art: turnaround, expression: key }, face: {
        image: heads, source: anchors[id], scale: scale / 2.25, side: direction === 'left' ? -1 : 1,
        x: dx * scale / 100, y: frame.h + dy * scale / 100,
    } };
}

function tailor(context, contour, width, height, density, padding) {
    tailoring ??= canvas(768, 768).getContext('2d');
    tailoring.clearRect(0, 0, width, height);
    tailoring.save();
    tailoring.translate(padding, padding);
    paintContour(tailoring, contour.row, contour.face, density, contour.combat, contour.world);
    tailoring.restore();
    context.globalCompositeOperation = 'destination-in';
    context.drawImage(tailoring.canvas, 0, 0, width, height, 0, 0, width, height);
    context.globalCompositeOperation = 'source-over';
    context.globalAlpha = contour.world ? .99 : .94;
    context.drawImage(tailoring.canvas, 0, 0, width, height, 0, 0, width, height);
}

export function worldCropDensity(scale, span) {
    const target = Math.round(2.4 / scale);
    return Math.max(3, Math.min(8, target, Math.floor(768 / span)));
}

export function runnerCrown(data, w, h) {
    if (w < 28 || h < 36) return null;
    let left = w, right = -1;
    for (let y = 6; y < 16; y++) {
        for (let x = 0; x < w; x++) {
            if (data[(y * w + x) * 4 + 3] < 128) continue;
            left = Math.min(left, x);
            right = Math.max(right, x);
        }
    }
    const span = right - left + 1;
    return span >= 26 && span <= 39 ? (left + right + 1) / 2 : null;
}

function runnerHead(ctx, center, art, east, factor, state) {
    if (center === null) return;
    ctx.save();
    ctx.scale(factor, factor);
    ctx.translate(center, 0);
    ctx.scale(east ? -1 : 1, 1);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(art, 384, 10, 384, 276, -20.5, 0, 41, 27);
    const mood = reaction(state);
    if (mood) {
        ctx.translate(-20.5, 0);
        ctx.scale(41 / 192, 27 / 138);
        ctx.translate(0, -5);
        drawExpression(ctx, 'e', mood);
    }
    ctx.restore();
}

function prepare(image, frame, set, runner = null, reducedMotion = false) {
    const { x, y, w, h, face } = frame;
    if (!image || unavailable.has(image) || !w || !h || w > 256 || h > 256) return null;
    let crops = sheets.get(image);
    if (!crops) sheets.set(image, crops = new Map());
    const contour = contourFor(set, frame);
    if (contour?.world) contour.world.reducedMotion = reducedMotion;
    if (contour?.combat) contour.combat.reducedMotion = reducedMotion;
    const key = runner ? 'runner-' + runner.name + (runner.art ? ':' : ':sheet:') + (reaction(runner.state) ?? '') : contour?.world ? contour.world.name + (reducedMotion ? ':still' : '') : (((y * 65536 + x) * 512 + w) * 512 + h) * 4 + (contour ? (reducedMotion ? 2 : 1) : 0);
    const hit = crops.get(key);
    if (hit) {
        materials.delete(hit);
        materials.set(hit, crops);
        return hit;
    }
    try {
        sampler ??= canvas(256, 256).getContext('2d', { willReadFrequently: true });
        sampler.clearRect(0, 0, w, h);
        sampler.drawImage(image, x, y, w, h, 0, 0, w, h);
        const source = sampler.getImageData(0, 0, w, h);
        const span = Math.max(w, h);
        const margin = contour ? Math.min(Math.ceil(contour.face.scale * 2.25 * 15), Math.floor((256 - span) / 2)) : 0;
        const factor = contour?.world ? worldCropDensity(face.scale * 2.25, span + 2 * margin)
            : runner ? 3 : 2;
        const padding = margin * factor;
        const overhang = runner?.art ? 5 : 0;
        const profile = runner?.art && !runner.east ? runnerProfile(runner.name,frame) : null;
        const extra = profile?.extra ?? 0;
        const surface = canvas((w + 2 * overhang) * factor + padding * 2, (h + extra) * factor + padding * 2);
        const context = surface.getContext('2d');
        const result = context.createImageData(w * factor, h * factor);
        lightHeliaCrop(source.data, w, h, result.data, factor);
        context.putImageData(result, padding + overhang * factor, padding);
        if (runner) {
            context.translate(overhang * factor, 0);
            const center = profile?.center ?? runnerCrown(source.data, w, h);
            const slide = runnerSlidePose(runner.name, frame, center);
            if (slide) {
                paintRunnerSlide(context, slide, frame, factor);
                if (!runner.art) context.drawImage(image, x, y, w, 25, 0, 0, w * factor, 25 * factor);
            } else if (center !== null && runner.art) finishRunner(context, runner.name, frame, factor);
            if (runner.art) runnerHead(context, center, runner.art, runner.east, factor, runner.state);
        } else if (contour) tailor(context, contour, surface.width, surface.height, factor, padding);
        else if (face) detailHeliaFace(context, face);
        const crop = { key, margin, overhang, extra, canvas: surface, size: surface.width * surface.height };
        while (pixels + crop.size > MAX_PIXELS || materials.size >= MAX_CROPS) {
            const oldest = materials.keys().next().value;
            materials.get(oldest).delete(oldest.key);
            materials.delete(oldest);
            pixels -= oldest.size;
        }
        pixels += crop.size;
        materials.set(crop, crops);
        crops.set(key, crop);
        return crop;
    } catch {
        sampler = null;
        tailoring = null;
        unavailable.add(image);
        return null;
    }
}

export function drawActorShowcase(ctx, entity, image, frame, x, y, size, reducedMotion) {
    const contour = usesHeliaMaterial(entity) && contourFor(entity.atlas.contours, frame);
    if (!contour?.world?.art) return drawActorFrame(ctx, entity, image, frame, x, y, size, size, reducedMotion);
    const trim = frame.trim ?? { x: 0, y: 0, w: frame.w, h: frame.h };
    contour.world.reducedMotion = reducedMotion;
    ctx.save();
    ctx.translate(x + trim.x * size / trim.w, y + trim.y * size / trim.h);
    ctx.scale(size / trim.w, size / trim.h);
    paintContour(ctx, contour.row, contour.face, 1, null, contour.world);
    ctx.restore();
}

export function drawActorFrame(ctx, entity, image, frame, x, y, width, height, reducedMotion = false) {
    if (drawBoundFrame(ctx, image, frame, x, y, width, height, reducedMotion)) return;
    const crop = usesHeliaMaterial(entity) ? prepare(image, frame, entity.atlas.contours, null, reducedMotion) : null;
    if (!crop) return drawCharacterFrame(ctx, image, frame, x, y, width, height);
    const trim = frame.trim;
    const sx = width / (trim?.w ?? frame.w);
    const sy = height / (trim?.h ?? frame.h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const { canvas: surface, margin } = crop;
    ctx.drawImage(surface, x + ((trim?.x ?? 0) - margin) * sx, y + ((trim?.y ?? 0) - margin) * sy,
        (frame.w + 2 * margin) * sx, (frame.h + 2 * margin) * sy);
}


export function drawClassicRunner(ctx, avatar, frame, name, x, y, width, height, state = avatar.state, reducedMotion = false) {
    const image = avatar.texture.image;
    if (drawBoundFrame(ctx, image, frame, x, y, width, height, reducedMotion, state)) return;
    const art = avatar.atlas.classicRunner;
    const crop = avatar.slug === 'helia' && (art || name?.startsWith('side_slide')) && prepare(image, frame, null,
        { name, art, state, east: !/_w(?:[_0-9-]|$)/.test(name) });
    if (!crop) return drawCharacterFrame(ctx, image, frame, x, y, width, height);
    const trim = frame.trim ?? { x: 0, y: 0, w: frame.w, h: frame.h };
    const sx = width / trim.w, sy = height / trim.h;
    ctx.drawImage(crop.canvas, x + (trim.x - crop.overhang) * sx, y + trim.y * sy,
        (frame.w + 2 * crop.overhang) * sx, (frame.h + crop.extra) * sy);
}
