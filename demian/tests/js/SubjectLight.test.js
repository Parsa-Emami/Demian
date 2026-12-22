import test from 'node:test';
import assert from 'node:assert/strict';
import { runnerView, shadeTouchZone } from '../../resources/js/game/rendering2d/SubjectLight.js';

test('portrait framing preserves track coordinates, warning distance and space for the rabbit', () => {
    for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [1440, 900], [844, 390]]) {
        const { shift, scale, trackWidth, ground } = runnerView(w, h);
        assert.equal(trackWidth, w / Math.min(h / 430, w / 420));
        assert.ok(Math.abs(shift + trackWidth * scale - w) < 1e-8);
        assert.ok(shift + (86 - 58 * .64 - 14) * scale > 0);
        assert.ok(ground > 250 * scale);
        if (w >= h) assert.equal(shift, 0);
        else assert.ok(scale > w / 420);
    }
});

test('the portrait shade stays in the lower control strip and skips landscape', () => {
    const rects = [];
    const ctx = { createLinearGradient: () => ({ addColorStop() {} }), fillRect: (...rect) => rects.push(rect) };
    shadeTouchZone(ctx, 400, 800);
    shadeTouchZone(ctx, 800, 400);
    assert.deepEqual(rects, [[0, 592, 400, 208]]);
});
