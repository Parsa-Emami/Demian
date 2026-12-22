import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { paintContour } from '../../resources/js/game/rendering2d/HeliaContours.js';

const { createCanvas, loadImage, Path2D } = createRequire(import.meta.url)('@napi-rs/canvas');
globalThis.Path2D = Path2D;
const dir = new URL('../../public/assets/starlight/helia/16.19/world/', import.meta.url);
const read = file => JSON.parse(readFileSync(new URL(file + '.json', dir)));
const variants = ['detail', 'compact', 'mobile', 'runtime', 'lite'];
const profiles = variants.map(read);
const { anchors, frames } = read('faces');
const data = read('contours');
const fallback = process.argv.includes('--without-turnaround');
const art = fallback ? null : await loadImage(readFileSync(new URL('turnaround.webp', dir)));
const image = await loadImage(readFileSync(new URL('faces.webp', dir)));
const size = 224;
const ctx = createCanvas(size, size).getContext('2d', { willReadFrequently: true });
const queue = new Uint32Array(size * size);
const neighbours = [-4, 4, -size * 4, size * 4];

function silhouette() {
    const rgba = ctx.getImageData(0, 0, size, size).data;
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

const report = { frames: 0, crops: 0, maxOverhang: 0, raster: 'Skia Canvas 2D at 160 logical units' };
for (const [name, id] of Object.entries(data.world)) {
    const [head, dx, dy, roll, side] = frames[name];
    const lateral = data.joints[data.world[name.replace(/^world_[a-z]+_/, 'world_e_')]];
    const face = { x: 112, y: 90, side, roll: roll / 1000, scale: 1 / 2.25, source: anchors[head], image };
    ctx.clearRect(0, 0, size, size);
    paintContour(ctx, data.joints[id], face, 1, false, { name, art, lateral });
    const { left, right, top, bottom, pieces } = silhouette();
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
const arena = { frames: 0, crops: 0, maxOverhang: 0 };
for (const group of ['combat', 'jump']) {
    const sheets = [...variants, 'desktop'].map(profile => read('../' + group + '/' + profile));
    for (const [direction, rows] of Object.entries(data[group])) {
        const side = direction === 'left' ? -1 : 1;
        for (const [key, [id, head, dx, dy]] of Object.entries(rows)) {
            const [, clip, tick, midpoint] = /^(.*)_(\d+)(~?)$/.exec(key);
            const face = { x: 112, y: 90, side, scale: 1 / 2.25, source: anchors[head], image };
            ctx.clearRect(0, 0, size, size);
            paintContour(ctx, data.joints[id], face, 1, { art });
            const { left, right, top, bottom, pieces } = silhouette();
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
