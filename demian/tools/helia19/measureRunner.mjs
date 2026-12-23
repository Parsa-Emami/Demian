import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerCrown } from '../../resources/js/game/rendering2d/HeliaNocturne.js';

const { createCanvas, loadImage } = createRequire(import.meta.url)('@napi-rs/canvas');
const root = fileURLToPath(new URL('../../', import.meta.url));
const dir = resolve(process.env.DEMIAN_HELIA_1618_PACK ?? resolve(root, '../playable/assets/characters/helia'), 'dino-run-v16');
const pin = JSON.parse(readFileSync(resolve(root, 'docs/character-standards/cqa-01/helia-v1618.json'))).profiles.runner;
const out = resolve(root, 'resources/js/game/characters/motion/HeliaRunnerLandmarks.js');

function pinned(name, sha) {
    const bytes = readFileSync(resolve(dir, name));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha);
    return bytes;
}

const atlas = JSON.parse(pinned('atlas.json', pin.atlasSha256));
const image = await loadImage(pinned('sprites.webp', pin.imageSha256));
const ctx = createCanvas(96, 96).getContext('2d');
const landmarks = new Map();

function wrist(points) {
    if (points.length < 6) return [0, 0];
    return [0, 1].map(axis => Math.round(2 * points.reduce((sum, p) => sum + p[axis], 0) / points.length));
}

function measure({ x, y, w, h, trim }, side) {
    ctx.clearRect(0, 0, 96, 96);
    ctx.drawImage(image, x, y, w, h, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    const crown = runnerCrown(data, w, h);
    const hands = [[], []];
    let left = w, right = -1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const p = (j * w + i) * 4;
        if (data[p + 3] < 128) continue;
        if (j >= 6 && j < 16) {
            left = Math.min(left, i);
            right = Math.max(right, i);
        }
        if (j < 25 || data[p] <= 156 || data[p + 1] <= 87 || data[p] <= 1.4 * data[p + 2]) continue;
        const u = (i + .5 + trim.x - 48) * side;
        hands[Number(u >= -1.5)].push([u, j + .5 + trim.y - 90]);
    }
    assert.ok(left <= right);
    const center = crown ?? (left + right + 1) / 2;
    return [2 * side * (trim.x + center - 48), trim.y - 90, Number(crown === null),
        ...wrist(hands[0]), ...wrist(hands[1])];
}

for (const [name, frame] of Object.entries(atlas.frames)) {
    const [, stem, tick] = /^(.*?)(\d+)$/.exec(name);
    if (!landmarks.has(stem)) landmarks.set(stem, []);
    const rows = landmarks.get(stem);
    assert.ok(!rows[Number(tick)]);
    rows[Number(tick)] = measure(frame, /_w(?:[_0-9-]|$)/.test(name) ? -1 : 1);
}
assert.equal(Object.keys(atlas.frames).length, 708);
const source = ['export const heliaRunnerLandmarks = {'];
for (const [key, frames] of landmarks) {
    assert.equal(frames.filter(Boolean).length, frames.length);
    source.push("    '" + key + "': " + JSON.stringify(frames) + ',');
}
source.push('};', '');
if (process.argv.includes('--check')) assert.equal(readFileSync(out, 'utf8'), source.join('\n'));
else writeFileSync(out, source.join('\n'));
