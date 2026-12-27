import { turnaroundPose } from '../../resources/js/game/rendering2d/HeliaTurnaround.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { decodeContour, paintContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { projectArenaPose, projectWorldPose } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';

const { createCanvas, loadImage, Path2D } = createRequire(import.meta.url)('@napi-rs/canvas');
globalThis.Path2D = Path2D;
const dir = new URL('../../public/assets/starlight/helia/16.19/world/', import.meta.url);
const read = file => JSON.parse(readFileSync(new URL(file + '.json', dir)));
const variants = ['detail', 'compact', 'mobile', 'runtime', 'lite'];
const profiles = ['entry', ...variants].map(read);
const { anchors, frames } = read('faces');
const data = read('contours');
const fallback = process.argv.includes('--without-turnaround');
const texture = process.argv.includes('--legacy') ? new URL('turnaround.webp', dir)
    : new URL('../../public/assets/classic/helia/17.0/turnaround.webp', import.meta.url);
const art = fallback ? null : await loadImage(readFileSync(texture));
const image = await loadImage(readFileSync(new URL('faces.webp', dir)));
const size = 224;
const ctx = createCanvas(size, size).getContext('2d', { willReadFrequently: true });
const queue = new Uint32Array(size * size);
const neighbours = [-4, 4, -size * 4, size * 4];

function checkLimb(rgba, face, limb, name) {
    for (let bone = 2; bone < 4; bone++) {
        const [x, y] = limb[bone];
        const dx = limb[bone + 1][0] - x, dy = limb[bone + 1][1] - y;
        const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
        for (let i = 0; i <= steps; i++) {
            const col = Math.floor(face.x + face.side * (x + dx * i / steps));
            const row = Math.floor(face.y + y + dy * i / steps);
            const alpha = (row * size + col) * 4 + 3;
            assert.ok(rgba[alpha] >= 110, 'Uncovered limb in ' + name + ' at ' + col + ',' + row);
        }
    }
}

function checkHands(rgba, pose, face, name, hands) {
    for (const [, , , , [x, y]] of pose.arms) {
        const cx = face.x + face.side * x, cy = face.y + y;
        let pixels = 0;
        for (let row = Math.floor(cy) - 4; row <= Math.floor(cy) + 4; row++) {
            for (let col = Math.floor(cx) - 4; col <= Math.floor(cx) + 4; col++) {
                if (Math.hypot(col + .5 - cx, row + .5 - cy) > 4.5) continue;
                const i = (row * size + col) * 4;
                const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
                if (rgba[i + 3] >= 160 && r > 145 && r > 1.3 * g && g > 65 && g > 1.1 * b) pixels++;
            }
        }
        hands.samples++;
        hands.minSkinPixels = Math.min(hands.minSkinPixels, pixels);
        hands.maxSkinPixels = Math.max(hands.maxSkinPixels, pixels);
        assert.ok(pixels >= 16, 'Obscured hand in ' + name + ' at ' + cx + ',' + cy + ' with ' + pixels + ' pixels');
    }
}

function silhouette(pose, face, name, counts) {
    const rgba = ctx.getImageData(0, 0, size, size).data;
    if (/^world_[ns]_(walk|run|sprint)-v/.test(name)) {
        checkHands(rgba, pose, face, name, counts.hands);
    }
    if (!pose.standing || !art) {
        for (const limb of [...pose.arms, ...pose.legs]) {
            checkLimb(rgba, face, limb, name);
            counts.limbs++;
        }
    }
    let left = size, right = 0, top = size, bottom = 0, pieces = 0;
    for (let i = 3; i < rgba.length; i += 4) {
        if (rgba[i] < 110) continue;
        queue[0] = i;
        let length = 1;
        rgba[i] = 0;
        for (let j = 0; j < length; j++) {
            const index = queue[j];
            const x = (index >> 2) % size, y = Math.floor(index / (size * 4));
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
            for (const step of neighbours) {
                if (rgba[index + step] < 110 || index + step < 0 || index + step >= rgba.length) continue;
                rgba[index + step] = 0;
                queue[length++] = index + step;
            }
        }
        if (length > 5) pieces++;
    }
    return { left, right, top, bottom, pieces };
}

const hands = { samples: 0, minSkinPixels: Infinity, maxSkinPixels: 0 };
const report = { hands, frames: 0, limbs: 0, crops: 0, maxOverhang: 0, raster: 'Skia Canvas 2D at 160 logical units' };
for (const [name, id] of Object.entries(data.world)) {
    const [head, dx, dy, roll, side] = frames[name];
    const lateral = data.joints[data.world[name.replace(/^world_[a-z]+_/, 'world_e_')]];
    const face = { x: 112, y: 90, side, roll: roll / 1000, scale: 1 / 2.25, source: anchors[head], image };
    ctx.clearRect(0, 0, size, size);
    paintContour(ctx, data.joints[id], face, 1, false, { name, art, lateral });
    const pose = turnaroundPose(projectWorldPose(decodeContour(data.joints[id]), name, lateral), art);
    const { left, right, top, bottom, pieces } = silhouette(pose, face, name, report);
    assert.equal(pieces, 1, 'Disconnected or empty silhouette in ' + name);
    report.frames++;
    for (const { cell, frames: crops } of profiles) {
        const [, , w, h] = crops[name];
        const unit = cell / 160;
        const overflow = Math.max(face.x - left - dx / 100, right - face.x + dx / 100 - w / unit,
            face.y - top - dy / 100 - h / unit, bottom - face.y + dy / 100);
        assert.ok(overflow <= 15, 'Clipped ' + name + ' at ' + cell);
        report.maxOverhang = Math.max(report.maxOverhang, overflow);
        report.crops++;
    }
}
assert.equal(report.frames, 4226);
assert.equal(hands.samples, 2 * 3 * 64 * 2);
const arena = { frames: 0, limbs: 0, crops: 0, maxOverhang: 0 };
for (const group of ['combat', 'jump']) {
    const sheets = [...variants, 'desktop'].map(profile => read('../' + group + '/' + profile));
    for (const [direction, rows] of Object.entries(data[group])) {
        const side = direction === 'left' ? -1 : 1;
        for (const [key, [id, head, dx, dy]] of Object.entries(rows)) {
            const [, clip, tick, midpoint] = /^(.*)_(\d+)(~?)$/.exec(key);
            const face = { x: 112, y: 90, side, scale: 1 / 2.25, source: anchors[head], image };
            ctx.clearRect(0, 0, size, size);
            paintContour(ctx, data.joints[id], face, 1, { art, expression: key });
            const base = projectArenaPose(decodeContour(data.joints[id]), key);
            const pose = turnaroundPose({ ...base, expression: key }, art);
            const { left, right, top, bottom, pieces } = silhouette(pose, face, direction + '/' + key, arena);
            assert.equal(pieces, 1, 'Disconnected or empty silhouette in ' + direction + '/' + key);
            arena.frames++;
            for (const sheet of sheets) {
                const unit = sheet.canvas[0] / 160;
                const [, , w, h] = (midpoint ? sheet.midpoints : sheet.frames)[direction][clip][tick];
                const overflow = Math.max(face.x - left - dx / 100, right - face.x + dx / 100 - w / unit,
                    face.y - top - dy / 100 - h / unit, bottom - face.y + dy / 100);
                const margin = Math.min(Math.ceil(unit * 15), Math.floor((256 - Math.max(w, h)) / 2));
                assert.ok(overflow * unit <= margin, 'Clipped ' + direction + '/' + key + ' at ' + sheet.profile);
                arena.maxOverhang = Math.max(arena.maxOverhang, overflow);
                arena.crops++;
            }
        }
    }
}
assert.equal(arena.frames, 1574);
console.log(JSON.stringify({ ...report, arena }, null, 2));
