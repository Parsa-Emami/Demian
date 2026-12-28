import { SkylineCache } from '../../../resources/js/game/games/open-world/render/SalonAtmosphere.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import CafeGarden, { cafeSilhouette, clipSkyline, coveredRows, drawPetals, interiorCoversView } from '../../../resources/js/game/games/open-world/render/CafeGarden.js';
import { FOYER_ART, GARDEN_ART } from '../../../resources/js/game/games/open-world/render/GardenArt.js';
import { CAFE_FBX } from '../../../resources/js/game/shared/cafe/CafeWalkthroughScene.js';
import { drawCafeCast, drawCafeRim } from '../../../resources/js/game/rendering2d/CafeActorLight.js';

test('the exterior cutout exactly follows the FBX floor including the terrace gap', () => {
    const { floorRows, bounds, cellSize } = CAFE_FBX;
    for (const [index, row] of floorRows.entries()) {
        const z = bounds.minZ + (index + .5) * cellSize;
        for (let i = 0; i < row.length; i++) {
            const x = bounds.minX + (i + .5) * cellSize;
            const visible = cafeSilhouette.some(b => x > b.left && x < b.right && z > b.top && z < b.bottom);
            assert.equal(visible, row[i] === '1');
        }
    }
});

test('art stays below 480 KiB and the static scene tolerates missing and late images', () => {
    let bytes = 0;
    for (const path of Object.values(GARDEN_ART)) {
        const image = readFileSync(new URL('../../../public/' + path, import.meta.url));
        assert.equal(image.toString('ascii', 8, 12), 'WEBP');
        bytes += image.length;
    }
    assert.ok(bytes < 480 * 1024);
    const requests = [];
    const garden = new CafeGarden(class {
        constructor() { requests.push(this); }
        removeAttribute(name) { delete this[name]; }
    });
    assert.equal(requests.length, Object.keys(GARDEN_ART).length + Object.keys(FOYER_ART).length);
    requests[0].onload();
    requests[1].onerror();
    assert.equal(garden.revision, 1);
    const late = requests[2].onload;
    garden.dispose();
    late();
    assert.equal(garden.images.size, 0);
    assert.equal(garden.pending.size, 0);
});

test('reduced motion, overview and performance mode have no moving petals', () => {
    const camera = { pixelsPerUnit: 24, position: { x: .36, z: -4.68 }, viewportWidth: 390, viewportHeight: 844 };
    assert.equal(drawPetals(null, camera, 1, 'high', true), 0);
    assert.equal(drawPetals(null, camera, 1, 'performance', false), 0);
    assert.equal(drawPetals(null, { pixelsPerUnit: 5 }, 1, 'high', false), 0);
    const ctx = { save() {}, restore() {}, beginPath() {}, ellipse() {}, fill() {} };
    assert.equal(drawPetals(ctx, camera, 1, 'balanced', false), 9);
    assert.equal(drawPetals(ctx, camera, 1, 'high', false), 16);
});

test('petals fade over the player without shifting their drift across the scene', () => {
    const camera = { pixelsPerUnit: 24, position: { x: .36, z: -4.68 }, viewportWidth: 390, viewportHeight: 844 };
    const render = player => {
        const petals = [];
        const ctx = { save() {}, restore() {}, beginPath() {}, fill() {},
            ellipse(x, y) { petals.push({ x, y, alpha: this.globalAlpha }); } };
        drawPetals(ctx, camera, 1, 'high', false, player);
        return petals;
    };
    const base = render();
    const [first, ...others] = render({ anchorX: base[0].x, anchorY: base[0].y + 50, bodyHeight: 100 });
    assert.ok(base[0].alpha > 0);
    assert.deepEqual(first, { ...base[0], alpha: 0 });
    assert.deepEqual(others[0], base[1]);
});

test('the projected shadow follows foot contact, reuses one small mask and skips low quality', () => {
    const transforms = [], samples = [];
    let paints = 0, allocations = 0;
    const ink = { createLinearGradient: () => ({ addColorStop() {} }), clearRect() {}, drawImage() { paints++; }, fillRect() {} };
    const ctx = {
        globalAlpha: 1, canvas: { ownerDocument: { createElement() { allocations++; return { getContext: () => ink }; } } },
        imageSmoothingQuality:'high',
        save() { this.saved = this.imageSmoothingQuality; },
        restore() { this.imageSmoothingQuality = this.saved; },
        transform(...matrix) { transforms.push(matrix); }, rotate() {},
        drawImage() { samples.push(this.imageSmoothingQuality); },
    };
    const pose = { anchorX: 120, anchorY: 175, screen: { y: 175 }, frameWidth: 95, frameHeight: 95,
        bodyHeight: 90, pivotX: .5, pivotY: .94, rotation: 0, jumpHeight: 0 };
    const image = {}, frame = { x: 0, y: 0, w: 72, h: 72 };
    assert.equal(drawCafeCast(ctx, image, frame, pose, 'performance'), null);
    assert.equal(allocations, 0);
    const mask = drawCafeCast(ctx, image, frame, pose, 'high');
    drawCafeRim(ctx,mask,70,80,95,95);
    assert.deepEqual(samples,['low','low','low','low']);
    assert.equal(ctx.imageSmoothingQuality,'high');
    assert.equal(mask.width * mask.height * 4, 128 * 1024);
    assert.deepEqual(transforms[0].slice(4), [120, 175]);
    drawCafeCast(ctx, image, frame, { ...pose, anchorY: 145, jumpHeight: 1 }, 'balanced');
    assert.ok(transforms[1][4] > 120 && transforms[1][5] > 175);
    assert.equal(allocations, 1);
    assert.equal(paints, 2);
});

test('joined floors cull the hidden skyline while preserving uncovered wings, pixels and doorways', () => {
    const camera = (x, z, w = 780, h = 1688, p = 112) =>
        ({ viewportWidth:w, viewportHeight:h, pixelsPerUnit:p, position:{ x, z } });
    const partial = coveredRows(camera(0, 4), true);
    assert.ok(partial >= 1602 && partial <= 1604);
    assert.equal(coveredRows(camera(9.9, 0),true),882);
    assert.equal(coveredRows(camera(18, -22),true),0);
    assert.equal(interiorCoversView(camera(0, 0), true), true);
    assert.equal(interiorCoversView(camera(0, 0), false), false);
    assert.equal(interiorCoversView(camera(0, -22), false), true);
    assert.equal(interiorCoversView(camera(0, 4), true), false);
    assert.equal(interiorCoversView(camera(9.9, 0), true), false);
    assert.equal(interiorCoversView(camera(-9.9, 0), true), false);
    assert.equal(interiorCoversView(camera(0, -12, 1440, 900, 8), true), false);
    assert.equal(interiorCoversView(camera(0, 10.29, 100, 100, 100), true), false);
    assert.equal(interiorCoversView(camera(8, 11, 100, 100, 100), true), true);
    assert.equal(interiorCoversView(camera(-8, 11, 100, 100, 100), true), true);
    assert.equal(interiorCoversView(camera(0, -171.5, 96, 96, 100), true), false);
});

test('partial skyline clips leave the doorway and outer pixels visible on both sides', () => {
    for (const x of [-14, 0, 14]) {
        const camera = { viewportWidth: 400, viewportHeight: 800, pixelsPerUnit: 30, position: { x, z: 3 },
            worldToScreen: p => ({ x: 200 + (p.x - x) * 30, y: 400 + (p.z - 3) * 30 }) };
        const rectangles = [];
        clipSkyline({ beginPath() {}, rect(...args) { rectangles.push(args); },
            clip(mode) { assert.equal(mode, 'evenodd'); } }, camera, coveredRows(camera, true));
        const visible = (u, v) => rectangles.filter(([l, t, w, h]) => u >= l && u < l+w && v >= t && v < t+h).length % 2;
        assert.equal(visible(200, 200), 0);
        assert.equal(visible(200, 670), 1);
        assert.equal(visible(200, 770), 1);
        if (x !== 0) {
            assert.equal(visible(200 + Math.sign(x) * 54, 200), 1);
            assert.equal(visible(200 + Math.sign(x) * 110, 200), 1);
        }
    }
});

test('sky cache skips moving views, invalidates a changed grade and releases oversized buffers', () => {
    const cache = new SkylineCache(), canvas = {};
    let paints = 0, hits = 0;
    const ink = { canvas, clearRect() {} };
    const ctx = { canvas: { ownerDocument: { createElement: () => ({ getContext: () => ink }) } },
        drawImage(source) { assert.equal(source, canvas); hits++; } };
    const frame = (key, width = 390) => cache.draw(ctx, width, 844, key, () => { paints++; });
    frame('first');
    frame('moving');
    assert.equal(cache.ink, undefined);
    frame('moving');
    frame('moving');
    assert.deepEqual([paints, hits, canvas.width, canvas.height], [3, 2, 390, 844]);
    frame('new-grade');
    frame('new-grade');
    assert.equal(paints, 5);
    frame('tablet', 1024);
    assert.deepEqual([paints, hits, canvas.width, canvas.height], [6, 3, 1, 1]);
    assert.equal(cache.ink, null);
});
