import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createCanvas, paint } from './paint.mjs';

const root = new URL('../../', import.meta.url);
const assets = new URL('public/assets/starlight/helia/16.19/world/', root);
const poses = JSON.parse(execFileSync('python3', ['-B', fileURLToPath(new URL('poses.py', import.meta.url))],
    { maxBuffer: 8 * 1024 * 1024 }));
const faces = JSON.parse(readFileSync(new URL('faces.json', assets)));
const headIds = new Map();
const unique = new Map();
const data = { version: 1, joints: [], world: {}, combat: {}, jump: {} };
const scale = 2.5;
const surface = createCanvas(400, 440);
const ctx = surface.getContext('2d', { willReadFrequently: true });
ctx.imageSmoothingQuality = 'high';
ctx.scale(scale, scale);

function pack(pose) {
    const { angle, hip, neck, arms, legs, view, mirror } = pose;
    const point = p => p.map((v, i) => Math.round((v - neck[i]) * 32));
    const key = [view, Number(mirror), Math.round(angle * 1000), ...point(hip)];
    for (const [z, sign, root, elbow, hand, watch] of arms) {
        key.push(Math.sign(z), sign, ...point(root), ...point(elbow), ...point(hand), Number(watch));
    }
    for (const [z, sign, root, knee, foot, roll] of legs) {
        key.push(Math.round(z * 100), sign, ...point(root), ...point(knee), ...point(foot), Math.round(roll * 1000));
    }
    const token = key.join(',');
    if (!unique.has(token)) {
        unique.set(token, data.joints.length);
        data.joints.push(key);
    }
    return unique.get(token);
}

for (const [key, pose] of Object.entries(poses.world)) {
    data.world[key] = pack(pose);
    if (pose.view === 'e' && !pose.blink) headIds.set(pose.face, faces.frames[key][0]);
}

function fighterAnchor(pose) {
    ctx.clearRect(0, 0, 160, 176);
    paint(ctx, pose);
    const { width, height } = surface;
    const pixels = ctx.getImageData(0, 0, width, height).data;
    let left = width, bottom = 0;
    for (let y = height - 1; y >= 0; y--) {
        for (let x = 0; x < (bottom ? left : width); x++) {
            if (pixels[(y * width + x) * 4 + 3] < 12) continue;
            bottom ||= y + 1;
            left = x;
            break;
        }
    }
    const id = headIds.get(pose.face);
    if (!bottom || id === undefined) throw Error('Missing combat art');
    return [pack(pose), id, Math.round(((pose.mirror ? 160 - pose.neck[0] : pose.neck[0]) - left / scale) * 100),
        Math.round((pose.neck[1] - bottom / scale) * 100)];
}

for (const group of ['combat', 'jump']) {
    for (const [side, clips] of Object.entries(poses[group])) {
        data[group][side] = Object.fromEntries(Object.entries(clips).map(([id, pose]) => [id, fighterAnchor(pose)]));
    }
}
const bytes = JSON.stringify(data) + '\n';
const pins = new URL('resources/js/game/characters/HeliaStarlightHashes.json', root);
const hashes = JSON.parse(readFileSync(pins));
hashes['world/contours.json'] = 'sha256-' + createHash('sha256').update(bytes).digest('base64');
writeFileSync(new URL('contours.json', assets), bytes);
writeFileSync(pins, JSON.stringify(hashes, null, 2) + '\n');
console.log(data.joints.length, 'distinct joint sets in', bytes.length, 'bytes');
