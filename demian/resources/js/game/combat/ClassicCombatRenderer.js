import { grip } from '../rendering2d/ClassicDetails.js';
import { projectArenaPose } from '../rendering2d/HeliaWorldPose.js';
import { paintHannanehContour } from '../rendering2d/HannanehClassic.js';
import { decodeContour, paintContour } from '../rendering2d/HeliaContours.js';
import { COMBAT_REFERENCE_DIRECTIONS } from './CombatReferenceAssets.js';

const poses = new WeakMap();
const density = 2;

function bindPose(shared, rect, entry, contours) {
    const { direction, group, key, scale } = entry;
    const { data, turnaround } = contours;
    const anchor = data[group]?.[direction]?.[key];
    if (!Array.isArray(anchor) || anchor.length !== 4 || !anchor.every(Number.isSafeInteger)
        || Math.abs(anchor[2]) > 16000 || Math.abs(anchor[3]) > 16000) throw Error('Invalid classic combat anchor');
    const [index, , dx, dy] = anchor;
    const row = data.joints[index];
    if (!Array.isArray(row) || row.length !== 41 || row[0] !== 'e'
        || !row.slice(1).every(Number.isSafeInteger)) throw Error('Invalid classic combat joints');
    const span = Math.max(rect[2], rect[3]);
    if (span > 256 || scale <= 0 || scale > 1.6) throw Error('Invalid classic combat scale');
    const margin = Math.min(Math.ceil(scale * 15), Math.floor((256 - span) / 2));
    const width = (rect[2] + 2 * margin) * density;
    const height = (rect[3] + 2 * margin) * density;
    shared.width = Math.max(shared.width, width);
    shared.height = Math.max(shared.height, height);
    const face = {
        x: dx * scale / 100, y: rect[3] + dy * scale / 100,
        scale: scale / 2.25, side: direction === 'left' ? -1 : 1,
    };
    const combat = { art: turnaround, expression: key, slug: contours.slug };
    poses.set(rect, { shared, width, height, margin, row, face, combat });
}

export function bindClassicCombatArt(pack, contours, lookup) {
    const { data, turnaround } = contours ?? {};
    if (data?.version !== 1 || !Array.isArray(data.joints) || data.joints.length > 6000
        || turnaround?.naturalWidth !== 1920 || turnaround.naturalHeight !== 800 || turnaround.complete === false) {
        throw Error('Incomplete classic combat artwork');
    }
    const shared = { width: 0, height: 0, context: null, current: null };
    for (const group of [pack, pack.directionalJump]) {
        group.images = {};
        for (const direction of COMBAT_REFERENCE_DIRECTIONS) {
            group.images[direction] = turnaround;
            for (const clip of Object.values(group.clips[direction])) {
                for (const rect of clip.frames) bindPose(shared, rect, lookup(rect), contours);
                for (const rect of clip.midpoints) if (rect) bindPose(shared, rect, lookup(rect), contours);
            }
        }
    }
    const surface = typeof OffscreenCanvas === 'function'
        ? new OffscreenCanvas(shared.width, shared.height)
        : Object.assign(document.createElement('canvas'), { width: shared.width, height: shared.height });
    shared.context = surface.getContext('2d');
    if (!shared.context) throw Error('Classic combat surface unavailable');
    pack.classicContours = contours;
    pack.grip = classicGrip;
    return pack;
}

export function classicGrip(sample, height = 60) {
    const binding = poses.get(sample.rect);
    if (!binding) return null;
    const { face, combat, row } = binding;
    if (!binding.tip) {
        const pose = projectArenaPose(decodeContour(row), combat.expression);
        const hand = pose.arms[0][4][0] > pose.arms[1][4][0] ? pose.arms[0] : pose.arms[1];
        const {x,y} = grip(pose,hand,combat.slug === 'hannaneh');
        const factor = face.scale * 2.25;
        binding.tip = [(sample.rect[4] - sample.pivot[0] + face.x + x * factor * face.side) / sample.bodyHeight,
            (sample.rect[5] - sample.pivot[1] + face.y + y * factor) / sample.bodyHeight];
    }
    return binding.tip.map(v => Math.round(v * height * 16) / 16);
}

export function drawClassicCombatFrame(ctx, sample, bodyHeight, reducedMotion = false, pitch = 0) {
    const pose = poses.get(sample.rect);
    if (!pose) return false;
    const { shared, width, height, margin, face, combat, row } = pose;
    const target = shared.context;
    if (shared.current !== pose || combat.reducedMotion !== reducedMotion || combat.pitch !== pitch) {
        combat.reducedMotion = reducedMotion;
        combat.pitch = pitch;
        target.clearRect(0, 0, width, height);
        target.save();
        target.translate(margin * density, margin * density);
        if (combat.slug === 'hannaneh') paintHannanehContour(target, decodeContour(row), face, density, combat);
        else paintContour(target, row, face, density, combat);
        target.restore();
        shared.current = pose;
    }
    const [, , , , x, y] = sample.rect;
    const scale = bodyHeight / sample.bodyHeight;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(target.canvas, 0, 0, width, height,
        (x - sample.pivot[0] - margin) * scale, (y - sample.pivot[1] - margin) * scale,
        width * scale / density, height * scale / density);
    return true;
}
