import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, headRoll, paint } from './paint.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const target = join(root, 'public/assets/starlight/helia/16.19');
const profiles = {
    world: { lite: 50, compact: 56, runtime: 88, mobile: 104, detail: 128 },
    combat: { lite: 80, compact: 112, runtime: 136, mobile: 152, desktop: 176, detail: 208 },
};
const poses = JSON.parse(execFileSync('python3', [join(root, 'tools/helia19/poses.py')], { maxBuffer: 10000000 }));
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const hash = data => createHash('sha256').update(data).digest('hex');
const digest = value => hash(JSON.stringify(value));
const pins = {};
function store(file, data) {
    const bytes = Buffer.isBuffer(data) ? data : Buffer.from(JSON.stringify(data) + '\n');
    pins[file] = 'sha256-' + createHash('sha256').update(bytes).digest('base64');
    writeFileSync(join(target, file), bytes);
    return hash(bytes);
}

const scale = 2.5;
const canvas = createCanvas(400, 440);
const ctx = canvas.getContext('2d', { willReadFrequently: true });
ctx.imageSmoothingQuality = 'high';
ctx.scale(scale, scale);

function render(pose, name) {
    ctx.clearRect(0, 0, canvas.width / scale, canvas.height / scale);
    paint(ctx, pose);
    const { width, height } = canvas;
    const { data } = ctx.getImageData(0, 0, width, height);
    let x0 = width, x1 = 0, y0 = height, y1 = 0;
    for (let y = 0; y < height; y++) {
        const start = y * width;
        let l = 0, r = width - 1;
        while (l < width && data[(start + l) * 4 + 3] < 12) l++;
        if (l === width) continue;
        while (r > l && data[(start + r) * 4 + 3] < 12) r--;
        x0 = Math.min(x0, l);
        x1 = Math.max(x1, r);
        y0 = Math.min(y0, y);
        y1 = y;
    }
    if (x0 < 1 || y0 < 1 || x1 >= width - 1 || y1 >= height - 1 || x1 <= x0) {
        throw new Error('Unbounded pose ' + name + ' ' + [x0, x1, y0, y1]);
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const sprite = createCanvas(w, h);
    const surface = sprite.getContext('2d');
    surface.putImageData(ctx.getImageData(x0, y0, w, h), 0, 0);
    return { sprite, pose, x: x0 / scale, bottom: (y1 + 1) / scale, floor: pose.floor, w: w / scale, h: h / scale };
}

function prepare(library) {
    const cache = new Map(), frames = {};
    for (const [name, pose] of Object.entries(library)) {
        const key = JSON.stringify(pose, (_, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
        if (!cache.has(key)) cache.set(key, render(pose, name));
        frames[name] = cache.get(key);
    }
    return { frames, sprites: [...cache.values()].sort((a, b) => b.h - a.h) };
}

function indexed(sheet, colors) {
    return execFileSync('magick', ['png:-', '-channel', 'A', '-threshold', '50%', '+channel',
        '+dither', '-colors', String(colors), '-define', 'webp:lossless=true', '-define', 'webp:method=4',
        '-quality', '75', 'webp:-'], { input: sheet.toBuffer('image/png'), maxBuffer: 4000000 });
}

function page(library, file, cell, world) {
    const k = cell / 160;
    const area = library.sprites.reduce((sum, p) => sum + (p.w * k + 3) * (p.h * k + 3), 0);
    const limit = Math.min(4096, 32 * Math.ceil(Math.sqrt(area * 1.05) / 32));
    let x = 1, y = 1, row = 0, width = 0;
    const gutter = world ? 1 : 2;
    const boxes = new Map();
    for (const p of library.sprites) {
        const w = Math.ceil(p.w * k), h = Math.ceil(p.h * k);
        if (x + w + 1 > limit) {
            x = 1;
            y += row + gutter;
            row = 0;
        }
        const offsetX = p.x * k;
        const offsetY = .94 * cell - (150 - p.floor) * k - h;
        const trim = v => world ? Math.round(v * 100) / 100 : Math.round(v);
        if (offsetY < 0 || offsetX + w > cell || offsetY + h > cell) throw new Error('Invalid trim ' + file);
        boxes.set(p, [x, y, w, h, trim(offsetX), trim(offsetY)]);
        row = Math.max(row, h);
        width = Math.max(width, x + w + 1);
        x += w + gutter;
    }
    const height = y + row + 1;
    if (height > 4096) throw new Error('Texture too tall ' + file + ': ' + height);
    const sheet = createCanvas(width, height);
    const output = sheet.getContext('2d');
    output.imageSmoothingQuality = 'high';
    for (const [p, [left, top, w, h]] of boxes) {
        output.drawImage(p.sprite, left, top + h - p.h * k, p.w * k, p.h * k);
    }
    const pixels = output.getImageData(0, 0, width, height);
    for (let i = 3; i < pixels.data.length; i += 4) {
        pixels.data[i] = Math.round(pixels.data[i] / 17) * 17;
    }
    output.putImageData(pixels, 0, 0);
    const bytes = !world && cell === profiles.combat.lite
        ? indexed(sheet, 14) : sheet.toBuffer('image/webp', world ? 85 : 88);
    sheet.width = 1;
    console.log(file, width, height, boxes.size, bytes.length);
    return {
        page: { width, height, sha256: store(file, bytes) },
        coords: Object.fromEntries(Object.entries(library.frames).map(([key, p]) => [key, boxes.get(p)])),
    };
}

function bakeFaces(library) {
    const cells = new Map(), anchors = [], frames = {};
    for (const [name, { x, bottom, pose }] of Object.entries(library.frames)) {
        const { face, mirror, neck, view, blink, angle } = pose;
        const key = [face, view === 'e', blink && !view.startsWith('n')].join('/');
        if (!cells.has(key)) cells.set(key, { id: cells.size, pose });
        const dx = (mirror ? 160 - neck[0] : neck[0]) - x;
        const dy = neck[1] - bottom;
        frames[name] = [cells.get(key).id, Math.round(dx * 100), Math.round(dy * 100),
            Math.round(headRoll(angle) * 1000), mirror ? -1 : 1];
    }
    const faces = createCanvas(cells.size * 128, 104);
    const surface = faces.getContext('2d');
    surface.imageSmoothingQuality = 'high';
    for (const { id, pose } of cells.values()) {
        surface.save();
        surface.translate(id * 128 + 64, 84);
        surface.scale(2.25, 2.25);
        paint(surface, { ...pose, neck: [0, 0], angle: 0, mirror: false }, true);
        surface.restore();
        anchors.push([id * 128, 0, 128, 104, 64, 84]);
    }
    const sha256 = store('world/faces.webp', faces.toBuffer('image/webp', 98));
    store('world/faces.json', { revision: '16.19', scale: 2.25, anchors, frames,
        image: { width: faces.width, height: faces.height, sha256 } });
}

function bakeWorld() {
    mkdirSync(join(target, 'world'), { recursive: true });
    const library = prepare(poses.world);
    bakeFaces(library);
    for (const [variant, cell] of Object.entries(profiles.world)) {
        const file = 'world/' + variant;
        const { page: image, coords } = page(library, file + '.webp', cell, true);
        store(file + '.json', { revision: '16.19', rig: '16.18', variant, cell, image,
            physicalFrames: library.sprites.length, frames: coords });
        if (variant === 'lite') {
            const bytes = execFileSync('magick', [join(target, file + '.webp'), '+dither', '-colors', '24',
                '-define', 'webp:lossless=true', '-define', 'webp:method=5', 'webp:-']);
            const sha256 = store('world/entry.webp', bytes);
            store('world/entry.json', { ...json(join(target, file + '.json')), image: { ...image, sha256 } });
        }
    }
}

function bakeCombat(group, source, baseSourceHash) {
    mkdirSync(join(target, group), { recursive: true });
    const original = json(join(root, 'public/assets/combat', source, 'helia/manifest.json'));
    const { assetVersion, standardVersion, characterId, tickRate, rulesVersion, reviewStatus, directionPolicy } = original;
    const sourceHash = digest([pins['world/detail.webp'], poses[group], original.sourceHash]);
    const manifest = { assetVersion, standardVersion, characterId, tickRate, rulesVersion, reviewStatus,
        directionPolicy, revision: '16.19', sourceHash, baseSourceHash, motionSourceHash: original.sourceHash,
        clips: {}, profiles: {} };
    const atlases = Object.fromEntries(Object.entries(profiles.combat).map(([profile, cell]) => [profile, {
        revision: '16.19', assetVersion, characterId, profile, sourceHash, canvas: [cell, cell],
        bodyHeight: Math.round(.7 * cell), pivot: [cell / 2, Math.round(.94 * cell)],
        frames: {}, midpoints: {}, pages: {},
    }]));
    for (const [direction, routes] of Object.entries(poses[group])) {
        const clips = manifest.clips[direction] = {};
        for (const [id, timing] of Object.entries(original.clips[direction])) {
            const { animationId, variant, frameCount, frameDurations, loop, gameplay, phaseTicks } = timing;
            const keys = frameDurations.map((_, i) => routes[id + '_' + i]);
            if (keys.some(key => !key)) throw new Error('Missing pose for ' + id);
            clips[id] = { animationId, variant, characterId, direction, frameCount, frameDurations, loop, gameplay,
                phaseTicks, contentHash: digest(keys) };
        }
        const library = prepare(routes);
        for (const [profile, atlas] of Object.entries(atlases)) {
            const file = [group + '/' + profile, direction].join('-') + '.webp';
            const { page: image, coords } = page(library, file, atlas.canvas[0], false);
            atlas.pages[direction] = image;
            const frames = atlas.frames[direction] = {};
            const midpoints = atlas.midpoints[direction] = {};
            for (const [id, { frameDurations }] of Object.entries(clips)) {
                frames[id] = frameDurations.map((_, i) => coords[id + '_' + i]);
                midpoints[id] = frameDurations.map((_, i) => coords[id + '_' + i + '~'] ?? null);
            }
        }
    }
    for (const [profile, atlas] of Object.entries(atlases)) {
        manifest.profiles[profile] = store(group + '/' + profile + '.json', atlas);
    }
    store(group + '/manifest.json', manifest);
    return sourceHash;
}

bakeWorld();
const base = bakeCombat('combat', 'references/v16c-1');
bakeCombat('jump', 'directional-jump-v1', base);
writeFileSync(join(root, 'resources/js/game/characters/HeliaStarlightHashes.json'), JSON.stringify(pins, null, 2) + '\n');
await import('./compileDetail.mjs');
