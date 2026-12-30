import test from 'node:test';
import assert from 'node:assert/strict';
import { floorProjection, lightShaft } from '../../../resources/js/game/rendering2d/RallyLight.js';
import { setRallyEffect } from '../../../resources/js/game/rendering2d/RallySettings.js';

const motifs = ['lantern', 'salon', 'harbor', 'terrace', 'circuit', 'awning', 'patisserie', 'conservatory'];

function recorder() {
    const stack = [], draws = [], transforms = [];
    const ownerDocument = { createElement() {
        const image = { getContext: () => ({
            createImageData: (w,h) => ({ data: new Uint8ClampedArray(w*h*4) }),
            putImageData: frame => { image.data = frame.data; },
        }) };
        return image;
    } };
    return {
        canvas: { ownerDocument }, globalAlpha: .7, stack, draws, transforms,
        save() { stack.push(this.globalAlpha); },
        restore() { this.globalAlpha = stack.pop(); },
        transform(...args) { transforms.push(args); },
        drawImage(...args) { draws.push(args); },
    };
}

test('eight locations have distinct warm and cool projections with transparent borders and a fixed cache budget', () => {
    const ctx = recorder();
    const images = new Set();
    for (const motif of motifs) {
        for (const night of [true, false]) {
            for (const offset of [-50, 20]) {
                floorProjection(ctx, motif, offset, 90, 144, 48, .43, night);
                const [tile, ...bounds] = ctx.draws.at(-1);
                images.add(tile);
                assert.deepEqual(bounds, [0, 0, 96, 48, offset - 72, 66, 144, 48]);
                assert.equal(tile.data.length, 96 * 48 * 4);
                assert.equal(ctx.stack.length, 0);
                assert.equal(ctx.globalAlpha, .7);
            }
        }
    }
    assert.equal(images.size, 16);
    const variants = new Set();
    for (const tile of images) {
        variants.add(Buffer.from(tile.data).toString('base64'));
        let lit = 0;
        for (let i = 3; i < tile.data.length; i += 4) {
            if (!tile.data[i]) continue;
            const x = (i >> 2) % 96, y = Math.floor(i / 384);
            assert.ok(x > 0 && x < 95 && y > 0 && y < 47);
            lit++;
        }
        assert.ok(lit > 256 && lit < 3072);
    }
    assert.equal(variants.size, 16);
});

test('reflected light stays aligned to its shaft and respects independent quality switches', t => {
    const ctx = recorder();
    const draw = () => lightShaft(ctx, 210, 30, 60, 100, -24, .45, true, 'circuit');
    t.after(() => {
        for (const key of ['volumetric', 'reflection', 'grade']) setRallyEffect(key, true);
    });
    draw();
    assert.deepEqual(ctx.transforms, [[1, 0, -.24, 1, 210, 30]]);
    assert.equal(ctx.draws.length, 2);
    assert.deepEqual(ctx.draws.at(-1).slice(-4), [-30, 76, 60, 24]);
    for (const key of ['reflection', 'grade', 'volumetric']) {
        ctx.draws.length = 0;
        setRallyEffect(key, false);
        draw();
        assert.equal(ctx.draws.length, key === 'volumetric' ? 0 : 1);
        setRallyEffect(key, true);
    }
    assert.equal(ctx.stack.length, 0);
    assert.equal(ctx.globalAlpha, .7);
});

test('unrecognized motifs, invalid geometry and Save Data do no work', t => {
    const ctx = recorder();
    floorProjection(ctx, '__proto__', 2, 4, 66, 77, 1);
    floorProjection(ctx, 'salon', NaN, 4, 66, 77, 1);
    floorProjection(ctx, 'salon', 2, 4, 0, 77, 1);
    Object.defineProperty(globalThis.navigator, 'connection', { configurable: true, value: { saveData: true } });
    t.after(() => { delete globalThis.navigator.connection; });
    floorProjection(ctx, 'salon', 2, 4, 66, 77, 1);
    assert.deepEqual(ctx.draws, []);
});
