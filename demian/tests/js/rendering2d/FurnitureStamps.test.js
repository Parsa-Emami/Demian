import test from 'node:test';
import assert from 'node:assert/strict';
import FurnitureStamps, { stampLayer } from '../../../resources/js/game/games/open-world/render/FurnitureStamps.js';
import { paint } from '../../../resources/js/game/games/open-world/render/SalonCanvas.js';

function fixture() {
    const cache = new FurnitureStamps();
    const camera = { viewportWidth: 780, viewportHeight: 1688, pixelsPerUnit: 32, position: { x: 10, z: 20 } };
    const draws = [], crops = [];
    const ctx = {
        canvas: { width: 780, height: 1688, ownerDocument: {
            createElement() {
                return {
                    getContext: () => ({ setTransform() {}, drawImage(...args) { crops.push(args); } }),
                    addEventListener(name, callback) { this[name] = callback; }
                };
            }
        } },
        getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: .5, f: .5 }),
        globalCompositeOperation: 'source-over', globalAlpha: 1, imageSmoothingEnabled: true,
        drawImage(...args) { draws.push(args); }, setTransform() {}, save() {}, restore() {}
    };
    const facade = { naturalWidth: 2048 };
    const draw = (img = facade) => paint(ctx, img, [1024, 5, 10, 120, 180], -20, 1500, 260, 400);
    const flush = (fn = () => draw()) => cache.flush(ctx, camera, { flush: fn });
    return { cache, camera, ctx, draw, draws, crops, flush, facade };
}

test('stationary furniture reuses only the exact visible crop and invalidates on fractional pans', () => {
    const { cache, camera, ctx, draws, crops, flush, facade } = fixture();
    flush();
    flush();
    flush();
    assert.equal(draws[0][0], facade);
    assert.deepEqual(crops, [[facade, 10, 20, 240, 360, -20, 1500, 260, 400]]);
    const tile = draws[1][0];
    assert.deepEqual(draws[2], [tile, 0, 1500]);
    assert.deepEqual([tile.width, tile.height, cache.pixels], [241, 188, 241 * 188]);
    camera.position.z += .001;
    flush();
    assert.equal(tile.width, 0);
    assert.equal(draws.at(-1)[0], facade);
    assert.equal(stampLayer(ctx), undefined);
    flush();
    const second = draws.at(-1)[0];
    second.contextlost();
    flush();
    assert.equal(draws.at(-1)[0], facade);
    assert.equal(cache.pixels, 0);
    flush();
    assert.notEqual(draws.at(-1)[0], second);
});

test('atlas changes, fades and disabled canvases retain direct drawing and recover scope on failure', () => {
    const { cache, ctx, draws, flush, facade, draw } = fixture();
    flush();
    flush();
    const next = { ...facade };
    flush(() => draw(next));
    assert.equal(draws.at(-1)[0], next);
    ctx.globalAlpha = .9;
    flush();
    assert.equal(draws.at(-1)[0], facade);
    assert.throws(() => flush(() => { assert.equal(stampLayer(ctx), cache); throw Error('paint'); }), /paint/);
    assert.equal(stampLayer(ctx), undefined);
    ctx.globalAlpha = 1;
    ctx.canvas.ownerDocument = null;
    cache.dispose();
    flush();
    flush();
    assert.equal(draws.at(-1)[0], facade);
    assert.equal(cache.pixels, 0);
});

test('native stamps have a strict pixel budget and distinct sampling keys', () => {
    const { cache, ctx, facade } = fixture();
    const draw = (y, w, h) => cache.draw(ctx, facade, 0, 0, 250, 120, 0, y, w, h);
    assert.equal(draw(0, 64, 128), false);
    assert.equal(draw(0, 780, 1688), true);
    assert.equal(draw(5, 780, 800), false);
    assert.equal(draw(0, 200, 200), true);
    ctx.imageSmoothingEnabled = false;
    assert.equal(draw(0, 200, 200), true);
    assert.equal(cache.cells.size, 3);
    assert.ok(cache.pixels <= 1600000);
    cache.dispose();
    assert.equal(cache.cells.size, 0);
});
