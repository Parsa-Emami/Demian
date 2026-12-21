import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { optionalAssetPolicy } from '../../../resources/js/game/characters/runtime/MobileNetworkPolicy.js';
import CafeGarden from '../../../resources/js/game/games/open-world/render/CafeGarden.js';
import { GARDEN_ART, FOYER_ART, SALON_ART } from '../../../resources/js/game/games/open-world/render/GardenArt.js';
import { SALON_ATLAS } from '../../../resources/js/game/games/open-world/render/SalonAtlas.js';
import { drawSkyline, drawSalonAtmosphere } from '../../../resources/js/game/games/open-world/render/SalonAtmosphere.js';
import { queueSalon } from '../../../resources/js/game/games/open-world/render/SalonFurnishings.js';
import PixelCamera2D from '../../../resources/js/game/rendering2d/PixelCamera2D.js';
import PixelRenderQueue from '../../../resources/js/game/rendering2d/PixelRenderQueue.js';

const paths = { ...GARDEN_ART, ...FOYER_ART, ...SALON_ART };
const images = new Map(Object.entries(paths).map(([name, path]) => {
    const data = readFileSync(new URL('../../../public/' + path, import.meta.url));
    const alpha = data.toString('ascii', 12, 16) === 'VP8X' && !!(data[20] & 16);
    assert.equal(data.toString('ascii', 8, 12), 'WEBP');
    assert.equal(data.readUInt32LE(4) + 8, data.length);
    const naturalWidth = alpha ? data.readUIntLE(24, 3) + 1 : data.readUInt16LE(26);
    const naturalHeight = alpha ? data.readUIntLE(27, 3) + 1 : data.readUInt16LE(28);
    return [name, { name, naturalWidth, naturalHeight, alpha, bytes: data.length }];
}));

test('salon transfer, decoded area, atlas bounds and alpha are within the art contract', () => {
    let bytes = 0, rgba = 0;
    for (const name of Object.keys(SALON_ART)) {
        const image = images.get(name);
        assert.equal(image.alpha, !['mosaic', 'skyline'].includes(name));
        bytes += image.bytes;
        rgba += 4 * image.naturalWidth * image.naturalHeight;
    }
    assert.ok(bytes <= 1100 * 1024);
    assert.ok(rgba <= 19 * 1024 * 1024);
    for (const { asset, crop: [size, x, y, w, h] } of Object.values(SALON_ATLAS)) {
        const image = images.get(asset);
        assert.ok(size > 0 && w > 0 && h > 0 && x >= 0 && y >= 0);
        assert.ok(x + w <= size && (y + h) * image.naturalWidth <= size * image.naturalHeight);
    }
});

function load(hints = {}) {
    const requests = new Map();
    const garden = new CafeGarden(class {
        set src(path) { requests.set(path, this); }
        removeAttribute() {}
    }, optionalAssetPolicy(hints));
    const next = () => Object.values(SALON_ART).map(path => requests.get(path));
    for (const path of Object.values(FOYER_ART)) {
        assert.ok(next().every(i => !i));
        requests.get(path)?.onload();
    }
    return { garden, batch: next() };
}

test('partial downloads never leak into the room or invalidate the static cache', () => {
    for (const missing of [-1, 0, 1, 2, 3, 4]) {
        const { garden, batch } = load();
        for (const i of [4, 2, 1, 3, 0]) {
            assert.equal(garden.salonReady, false);
            assert.equal(garden.revision, 3);
            assert.equal(garden.images.size, 3);
            assert.equal(batch[i].fetchPriority, 'low');
            if (missing === i) batch[i].onerror();
            else batch[i].onload();
            assert.equal(batch[i].onload, null);
        }
        assert.equal(garden.salonReady, missing === -1);
        assert.equal(garden.revision, missing === -1 ? 4 : 3);
        assert.equal(garden.images.size, missing === -1 ? 8 : 3);
        garden.dispose();
    }
});

test('cached offline art is eligible, disposal cancels promotion and metered sessions avoid the batch', () => {
    const { garden, batch } = load({ online: false });
    const late = batch[0].onload;
    batch.slice(1).forEach(image => image.onload());
    garden.dispose();
    late();
    assert.equal(garden.salonReady, false);
    assert.equal(garden.images.size, 0);
    assert.equal(garden.pending.size, 0);
    for (const connection of [{ saveData: true }, { effectiveType: '2g' }, { effectiveType: '3g' }]) {
        const session = load({ connection });
        assert.ok(session.batch.every(image => !image));
        session.garden.dispose();
    }
});

function view(x, z, scale = 24) {
    const camera = new PixelCamera2D({ pixelsPerUnit: scale, viewportWidth: 1024, viewportHeight: 650 });
    camera.position = { x, z };
    const calls = [], stack = [];
    const gradient = () => ({ addColorStop() {} });
    const ctx = {
        globalAlpha: 1,
        save() { stack.push(this.globalAlpha); },
        restore() { this.globalAlpha = stack.pop(); },
        createLinearGradient: gradient, createRadialGradient: gradient,
        translate() {}, rotate() {}, scale() {}, fillRect() {}, beginPath() {}, moveTo() {}, stroke() {},
        arc() {}, fill() {}, clip() {},
        rect(...coords) { calls.push(['clip', ...coords]); },
        bezierCurveTo(...coords) { calls.push(['steam', ...coords]); },
        drawImage(image, ...coords) {
            assert.ok(coords.every(Number.isFinite));
            calls.push([image.name, this.globalAlpha, ...coords]);
        },
    };
    return { ctx, camera, calls, stack };
}

function draw(x, z, options = {}) {
    const { ctx, camera, calls, stack } = view(x, z);
    const queue = new PixelRenderQueue();
    queue.add({ layer: 20, y: z, draw: () => calls.push(['actor', ctx.globalAlpha]) });
    queueSalon(queue, camera, images, { focus: { x, z }, time: 1, quality: 'balanced', ...options });
    queue.flush(ctx);
    assert.equal(stack.length, 0);
    assert.equal(ctx.globalAlpha, 1);
    return calls;
}

test('ordering uses contact depth without dimming entire furnishings, and props outside the view are culled', () => {
    for (const [z, behind] of [[-41.9, true], [-38.1, false]]) {
        const calls = draw(6, z);
        const counter = calls.findIndex(([name, , left]) => name === 'salon' && left > 450);
        assert.ok(counter >= 0);
        assert.equal(counter > calls.findIndex(([name]) => name === 'actor'), behind);
        assert.equal(calls[counter][1], 1);
        assert.ok(!calls.some(([name]) => name === 'banquette'));
    }
    assert.deepEqual(draw(0, 9), [['actor', 1]]);
});

test('reduced motion and performance profiles suppress steam and floating sparks', () => {
    const { ctx, camera } = view(.36, -68.76);
    const normal = draw(.36, -68.76);
    assert.ok(normal.some(([name]) => name === 'steam'));
    assert.notDeepEqual(normal, draw(.36, -68.76, { time: 5 }));
    const count = drawSalonAtmosphere(ctx, camera, 1, 'high', false);
    assert.ok(count > 0 && count <= 18);
    for (const options of [{ reducedMotion: true }, { quality: 'performance' }]) {
        assert.deepEqual(draw(.36, -68.76, options), draw(.36, -68.76, { ...options, time: 9 }));
        assert.equal(drawSalonAtmosphere(ctx, camera, 1, options.quality, options.reducedMotion), 0);
    }
});

test('the terrace switches at the projected threshold with opaque images and no double exposure', () => {
    for (const [z, names] of [[-19, ['canal']], [-56.52, ['canal', 'skyline']], [-80, ['skyline']]]) {
        const { ctx, camera, calls, stack } = view(0, z);
        drawSkyline(ctx, camera, images, false);
        const layers = calls.filter(([name]) => ['canal', 'skyline'].includes(name));
        assert.deepEqual(layers.map(([name]) => name), names);
        assert.ok(layers.every(([, alpha]) => alpha === 1));
        if (names.length === 2) assert.equal(calls.find(([name]) => name === 'clip')[4], 325);
        assert.equal(stack.length, 0);
    }
});

test('paced art waits for a presented player, pauses between requests and drops its queue on disposal', () => {
    const started = [];
    const garden = new CafeGarden(class {
        set src(path) { started.push(this); }
        removeAttribute() {}
    }, optionalAssetPolicy(), { paced: true });
    garden.advanceLoading(false, 0);
    garden.advanceLoading(true, 10);
    garden.advanceLoading(true, 259);
    assert.equal(started.length, 0);
    garden.advanceLoading(true, 260);
    assert.equal(started.length, 2);
    started[0].onload();
    garden.advanceLoading(false, 261);
    garden.advanceLoading(false, 640);
    assert.equal(started.length, 2);
    garden.advanceLoading(true, 800);
    garden.advanceLoading(true, 1100);
    assert.equal(started.length, 3);
    started[1].onload();
    started[2].onload();
    assert.equal(garden.waiting.size, 8);
    garden.advanceLoading(true, 1200);
    assert.equal(started.length, 5);
    const late = started.at(-1).onload;
    garden.dispose();
    late();
    garden.advanceLoading(true);
    assert.equal(garden.waiting.size, 0);
    assert.equal(garden.pending.size, 0);
    assert.equal(started.length, 5);
});
