import test from 'node:test';
import assert from 'node:assert/strict';
import PixelCamera2D from '../../../resources/js/game/rendering2d/PixelCamera2D.js';
import { drawCafeRelief } from '../../../resources/js/game/rendering2d/CafeRelief.js';

function capture(quality, z = -4.68, scale = 24, height = 850) {
    const camera = new PixelCamera2D({ viewportWidth: 1100, viewportHeight: height, pixelsPerUnit: scale, pixelSnap: false });
    camera.position = { x: .36, z };
    const anchors = [];
    let depth = 0, ops = 0;
    const ctx = new Proxy({}, {
        get: (_, key) => (...args) => {
            assert.ok(args.every(Number.isFinite));
            if (key === 'save') depth++;
            if (key === 'restore') assert.ok(--depth >= 0);
            if (key === 'translate' && depth === 1) anchors.push(args);
            ops++;
            return { addColorStop() {} };
        },
    });
    assert.equal(drawCafeRelief(ctx, camera, { quality }), anchors.length);
    assert.equal(depth, 0);
    assert.deepEqual(camera.position, { x: .36, z });
    return { ops, anchors };
}

test('Open World relief shares FBX anchors across quality settings', () => {
    const high = capture('high'), low = capture('performance');
    assert.deepEqual(high.anchors, low.anchors);
    assert.ok(high.anchors.length >= 6 && high.ops > low.ops);
    assert.equal(capture('balanced', -40, 24, 2800).anchors.length, 18);
});

test('Open World relief culls hidden furniture and skips the miniature overview', () => {
    assert.equal(capture('high', -130).ops, 0);
    assert.equal(capture('high', -4, 4).ops, 0);
});
