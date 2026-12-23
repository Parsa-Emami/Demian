import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { projectWorldPose } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { paintHannaneh, drawHannanehRunner } from '../../resources/js/game/rendering2d/HannanehClassic.js';

const { createCanvas, loadImage, Path2D } = createRequire(import.meta.url)('@napi-rs/canvas');
globalThis.Path2D = Path2D;
const root = fileURLToPath(new URL('../../', import.meta.url));
const base = resolve(process.env.DEMIAN_HELIA_1618_PACK ?? join(root, '../playable/assets/characters/helia'));
const slug = 'hannaneh';
const revision = '16.18';
const output = join(root, 'public/assets/characters', slug);
const source = 'sources/hannaneh-v17/';
const art = join(root, 'public/assets/classic', slug, '17.0');
const reference = join(root, 'public/assets/starlight/helia/16.19/world');
const read = path => JSON.parse(readFileSync(path));
const write = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
const digest = data => createHash('sha256').update(data).digest('hex');
const hash = path => digest(readFileSync(path));
const pin = path => ({ path: source + path, sha256: hash(join(root, source, path)) });
const sheet = pin('hannaneh.webp');
const golden = read(join(root, 'docs/character-standards/cqa-01/helia-v1618.json'));
const contract = read(join(root, 'resources/game/playable-human-animation-v1.json'));
const { frames } = read(join(reference, 'faces.json'));
const layout = read(join(reference, 'detail.json'));
const { joints, world } = read(join(reference, 'contours.json'));
const texture = await loadImage(readFileSync(join(art, 'turnaround.webp')));
assert.deepEqual([texture.width, texture.height], [1920, 800]);

function neck(name) {
    const [, , , h, tx, ty] = layout.frames[name];
    const [, dx, dy, , side] = frames[name];
    return [Math.round(tx * 16000 / layout.cell + dx), Math.round((ty + h) * 16000 / layout.cell + dy), side];
}

function draw(ctx, name, runner) {
    if (runner) {
        const state = name.split('_')[1];
        drawHannanehRunner(ctx, texture, name, 0, 0, 160, 160, { state });
        return;
    }
    const [x, y, side] = neck(name);
    const lateral = joints[world[name.replace(/^world_[a-z]+_/, 'world_e_')]];
    const pose = projectWorldPose(decodeContour(joints[world[name]]), name, lateral);
    ctx.translate(x / 100, y / 100);
    ctx.scale(side, 1);
    paintHannaneh(ctx, pose, texture);
}

function trim(ctx, cell, name, floor) {
    const { data } = ctx.getImageData(0, 0, cell, cell);
    let left = cell, top = cell, right = 0, bottom = 0;
    for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 15) continue;
        const x = (i >> 2) % cell, y = Math.floor((i >> 2) / cell);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
    }
    const w = right - left + 1, h = bottom - top + 1;
    assert.ok(w > 0 && h > 0 && h <= floor && floor <= cell, 'Invalid pose ' + name);
    const image = ctx.getImageData(left, top, w, h);
    for (let i = 3; i < image.data.length; i += 4) {
        image.data[i] = Math.round(image.data[i] / 17) * 17;
    }
    return { image, w, h, trim: { x: left, y: floor - h, w: cell, h: cell } };
}

function pack(profile, cell, atlas) {
    const runner = profile === 'runner';
    const raw = createCanvas(320, 320);
    const brush = raw.getContext('2d');
    const ctx = createCanvas(cell, cell).getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    const regions = new Map(), mapping = {};
    for (const [name, frame] of Object.entries(atlas.frames)) {
        brush.clearRect(0, 0, 320, 320);
        brush.save();
        brush.scale(2, 2);
        draw(brush, name, runner);
        brush.restore();
        ctx.clearRect(0, 0, cell, cell);
        ctx.drawImage(raw, 0, 0, cell, cell);
        const { image, w, h, trim: offset } = trim(ctx, cell, name, frame.trim.y + frame.h);
        const key = w + '/' + h + '/' + digest(image.data);
        if (!regions.has(key)) regions.set(key, { image, w, h });
        mapping[name] = { rect: regions.get(key), trim: offset };
    }
    const limit = cell < 64 ? 2048 : cell < 100 ? 3072 : 4096;
    let x = 1, y = 1, width = 0, row = 0;
    const rects = Array.from(regions.values()).sort((a, b) => b.h - a.h || b.w - a.w);
    for (const rect of rects) {
        if (x + rect.w + 1 > limit) {
            x = 1;
            y += row + 2;
            row = 0;
        }
        rect.x = x;
        rect.y = y;
        row = Math.max(row, rect.h);
        x += rect.w + 2;
        width = Math.max(width, x - 1);
    }
    const height = y + row + 1;
    assert.ok(height <= limit, 'Oversized ' + profile + ' atlas');
    const canvas = createCanvas(width, height), out = canvas.getContext('2d');
    for (const { image, x, y } of rects) out.putImageData(image, x, y);
    for (const [key, { rect: { x, y, w, h }, trim }] of Object.entries(mapping)) {
        atlas.frames[key] = { x, y, w, h, trim, neck: runner ? undefined : neck(key) };
        if (!runner && layout.frames[key + '~']) atlas.frames[key].midNeck = neck(key + '~');
    }
    const bytes = canvas.toBuffer('image/webp', 90);
    canvas.width = 1;
    return { bytes, width, height, count: regions.size };
}

function build(profile, cell) {
    const runner = profile === 'runner';
    const path = (pack, id) => join(pack, runner ? 'dino-run-v16/atlas.json' : id + '-atlas-v16-' + profile + '.json');
    const baseline = path(base, 'helia');
    const atlasSha256 = hash(baseline);
    assert.equal(atlasSha256, golden.profiles[profile].atlasSha256);
    const atlas = read(baseline);
    assert.equal(atlas.meta.frameSize.w, cell);
    const { bytes, width: w, height: h, count } = pack(profile, cell, atlas);
    const target = path(output, slug);
    const image = runner ? 'sprites.webp' : slug + '-spritesheet-v16-' + profile + '.webp';
    const motionReference = { artRevision: atlas.meta.artRevision, atlasSha256 };
    if (!runner) {
        assert.ok(atlas.animations.celebrate);
        atlas.abilities = [{ id: 'insight-boost', label: 'تقویت بینش', animation: 'celebrate',
            duration: 1.55, cooldown: 8, effect: 'insight-boost', particleCount: 8 }];
    }
    delete atlas.meta.sourceKeyPoseCount;
    Object.assign(atlas.meta, {
        role: 'Explorer', strengths: ['focus', 'agility', 'creativity'], motionSourceRevision: '16.9',
        slug, name: 'HANNANEH / حنانه', artRevision: revision, motionReference, image, size: { w, h },
        referenceSha256: sheet.sha256, imageRevision: digest(bytes), packedPhysicalFrameCount: count, decodedBytes: w * h * 4,
    });
    writeFileSync(target, JSON.stringify(atlas) + '\n');
    writeFileSync(join(dirname(target), image), bytes);
    console.log(profile, count, w, h, bytes.length);
    return { atlasSha256: hash(target), imageSha256: atlas.meta.imageRevision };
}

const profiles = {};
for (const [profile, cell] of Object.entries(contract.geometry.profileCells)) profiles[profile] = build(profile, cell);
for (const [key, file] of [['preview', 'nocturne'], ['selection', 'portrait']]) {
    const image = await loadImage(readFileSync(join(art, file + '.webp')));
    const ctx = createCanvas(224, 224).getContext('2d');
    const w = 224 * image.width / image.height;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, (224 - w) / 2, 0, w, 224);
    writeFileSync(join(output, slug + '-' + key + '-v16.png'), ctx.canvas.toBuffer('image/png'));
}

write(join(root, source, 'layout.json'), {
    character: slug, sheet, heightCm: 164, role: 'Explorer', strengths: ['focus', 'agility', 'creativity'],
    special: 'Insight Boost', artRevision: revision, presentation: 'classic-17.0',
    motion: 'Helia 3.23.0, world 16.18, runner 16.9',
    runnerMotion: {
        landmarks: 'tools/helia19/measureRunner.mjs', reference: golden.profiles.runner.imageSha256,
        track: 'resources/js/game/characters/motion/ClassicRunnerMotion.js', cell: 96, pivot: [.5, .94],
    },
    sources: [pin('key-art.webp'), pin('views.webp')],
    headings: { s: 'front', sw: 'three-quarter', w: 'side', nw: 'inferred rear quarter', n: 'back',
        ne: 'mirrored rear quarter', e: 'mirrored side', se: 'mirrored three-quarter' },
    compiler: 'tools/helia19/buildHannaneh.mjs',
});
const identity = { masterFace: pin('key-art.webp'), turnaround: pin('views.webp'), poseProvenance: pin('layout.json') };
const folder = join(output, 'manifests');
const manifest = join(folder, 'character_manifest_v4-v16.json');
const record = read(manifest);
write(manifest, { ...record, art_revision: revision });
const contractPath = join(folder, record.identity_contract);
write(contractPath, { ...read(contractPath), art_revision: revision, reference_sha256: sheet.sha256,
    master_face_sha256: identity.masterFace.sha256, turnaround_sha256: identity.turnaround.sha256,
    provenance: identity.poseProvenance.path });
const seal = join(root, 'docs/character-standards/acceptance', slug + '.json');
write(seal, { ...read(seal), artRevision: revision, identity, profiles });
