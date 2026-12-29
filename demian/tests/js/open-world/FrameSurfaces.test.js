import test from 'node:test';
import assert from 'node:assert/strict';
import { SpriteSurface } from '../../../resources/js/game/games/open-world/render/WorldDepth.js';
import StaticSceneCache from '../../../resources/js/game/rendering2d/StaticSceneCache.js';
import PixelCamera2D from '../../../resources/js/game/rendering2d/PixelCamera2D.js';

function tracked() {
    const writes = [];
    let width = 300, height = 150;
    const ink = { reset() { writes.push('reset'); } };
    const canvas = {
        get width() { return width; }, set width(n) { width = n; writes.push(['width', n]); },
        get height() { return height; }, set height(n) { height = n; writes.push(['height', n]); },
        getContext() { return ink; },
    };
    ink.canvas = canvas;
    const target = { canvas: { ownerDocument: { createElement: () => canvas } }, drawImage() {} };
    return { target, canvas, writes, ink };
}

test('sustained density drops reclaim oversized player and reveal buffers without reallocating on a transient zoom', () => {
    const { target, canvas, writes, ink } = tracked();
    const surface = new SpriteSurface();
    assert.equal(surface.acquire(target, 370, 370), ink);
    assert.deepEqual([canvas.width, canvas.height], [384, 384]);
    for (let i = 0; i < 20; i++) surface.acquire(target, 186, 186);
    surface.acquire(target, 370, 370);
    for (let i = 0; i < 20; i++) surface.acquire(target, 186, 186);
    assert.equal(writes.length, 2);
    for (let i = 0; i < 60; i++) {
        assert.equal(surface.acquire(target, 186 + i % 2, 186), ink);
        assert.ok(canvas.width >= 186 + i % 2 && canvas.height >= 186);
    }
    assert.deepEqual([canvas.width, canvas.height], [192, 192]);
    assert.equal(writes.length, 4);
    assert.equal(surface.acquire(target, 512, 400), ink);
    assert.deepEqual([canvas.width, canvas.height], [512, 448]);
    assert.equal(surface.acquire(target, 513, 1), null);
    surface.dispose();
    assert.deepEqual([canvas.width, canvas.height], [1, 1]);
});

test('varying scratch patches retain their maximum required extent and do not thrash', () => {
    const { target, canvas, writes } = tracked();
    const surface = new SpriteSurface();
    surface.acquire(target, 512, 512);
    for (let i = 0; i < 120; i++) surface.acquire(target, i%2 ? 192 : 86, i%2 ? 64 : 234);
    assert.deepEqual([canvas.width, canvas.height], [192, 256]);
    assert.equal(writes.length, 4);
});

test('repainting a static scene resets state and pixels once without a size write on same-sized rebuilds', () => {
    const { target, canvas, writes, ink } = tracked();
    const frames = [];
    const cache = new StaticSceneCache((ctx, camera, key) => frames.push([key, ctx.imageSmoothingQuality]),
        { canvasFactory: () => canvas });
    const camera = new PixelCamera2D({ viewportWidth: 400, viewportHeight: 800, pixelsPerUnit: 24 });
    cache.draw(target, camera, 'day');
    writes.length = 0;
    cache.draw(target, camera, 'day');
    assert.deepEqual(writes, []);
    cache.draw(target, camera, 'night');
    assert.deepEqual(writes, ['reset']);
    delete ink.reset;
    cache.draw(target, camera, 'rain');
    assert.deepEqual(writes.slice(1), [['width', canvas.width]]);
    assert.deepEqual(frames, [['day','high'], ['night','high'], ['rain','high']]);
    cache.dispose();
});
