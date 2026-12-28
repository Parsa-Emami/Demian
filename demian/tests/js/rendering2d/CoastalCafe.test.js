import test from 'node:test';
import assert from 'node:assert/strict';
import { chartBearing } from '../../../resources/js/game/games/open-world/ui/CafeChart.js';
import { circuitTrim } from '../../../resources/js/game/games/after-hours/CircuitTrim.js';
import { drawPainting } from '../../../resources/js/game/rendering2d/BoardPainting.js';
import { coastline } from '../../../resources/js/game/rendering2d/CaspianBeacon.js';
import { roseWindow } from '../../../resources/js/game/rendering2d/CafeRosette.js';
import { coffeeBranches } from '../../../resources/js/game/rendering2d/CoffeeBranch.js';
import { setRallyEffect } from '../../../resources/js/game/rendering2d/RallySettings.js';

const gradient = () => ({ addColorStop() {} });

function canvas() {
    const trace = [];
    return new Proxy({ trace, globalAlpha: 1, createRadialGradient: gradient, createLinearGradient: gradient,
        canvas: { ownerDocument: { createElement: () => ({ getContext: canvas }) } },
    }, {
        get: (obj, key) => obj[key] ?? ((...args) => trace.push([key, ...args])),
    });
}

const calls = (ctx, op) => ctx.trace.filter(row => row[0] === op);

test('the bearing arrow follows all eight world headings with +Z down and falls back to a dot at rest', () => {
    for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
        const ctx = canvas();
        chartBearing(ctx, 22, 38, 6, { x, z });
        assert.deepEqual(calls(ctx, 'translate'), [['translate', 22, 38]]);
        if (x || z) {
            const angle = calls(ctx, 'rotate')[0][1];
            assert.ok(Math.abs(Math.sin(angle) - x / Math.hypot(x, z)) < 1e-6);
            assert.ok(Math.abs(-Math.cos(angle) - z / Math.hypot(x, z)) < 1e-6);
        } else assert.equal(calls(ctx, 'arc').length, 1);
        assert.equal(ctx.trace.at(-1)[0], 'restore');
    }
});

test('framing retains each painting’s focal point in portrait, square and landscape without a blank edge', () => {
    for (const [w, h] of [[320, 740], [450, 450], [1280, 800], [936, 390]]) {
        for (const [scene, focal] of [['conservatory', .332], ['patisserie', .792]]) {
            const ctx = canvas();
            drawPainting(ctx, { naturalWidth: 1672, naturalHeight: 941 }, w, h, scene, false, 'performance');
            const [, , x, y, width, height] = calls(ctx, 'drawImage')[0];
            assert.ok(x <= 1e-6 && y <= 1e-6 && x + width >= w - 1e-6 && y + height >= h - 1e-6);
            assert.ok(x + focal * width > 0 && x + focal * width < w);
            if (w < h) assert.ok(Math.abs(x + width * focal - w * .5) < 1e-6);
        }
    }
});

test('open switches have a mechanical gap, powered switches close and performance mode drops the trim', t => {
    const traces = (dark, quality) => {
        const ctx = canvas();
        circuitTrim(ctx, { x: 14, y: 29, width: 440, height: 282 }, 20, dark, quality);
        return ctx;
    };
    assert.deepEqual(traces(true, 'performance').trace, []);
    const off = traces(true, 'high'), on = traces(false, 'high');
    assert.equal(calls(off, 'lineTo').filter(row => row[1] === .35).length, 4);
    assert.equal(calls(on, 'lineTo').filter(row => row[1] === .35).length, 0);
    assert.equal(calls(off, 'save').length, calls(off, 'restore').length);
    t.after(() => setRallyEffect('normals', true));
    setRallyEffect('normals', false);
    assert.deepEqual(traces(false, 'high').trace, []);
});

test('procedural details use five reusable plates below 1.5 MiB combined and never request an external image', t => {
    const ctx = canvas();
    const board = { x: 0, y: 0, width: 384, height: 720 };
    function paint() {
        coastline(ctx, 3, 5, 58, true);
        coastline(ctx, 11, 60, 42, false);
        for (let i = 0; i < 3; i++) roseWindow(ctx, 189, 91, 56, i);
        coffeeBranches(ctx, board, 80, 'high');
    }
    paint();
    assert.deepEqual(ctx.trace, []);
    globalThis.Path2D = class {};
    t.after(() => { delete globalThis.Path2D; });
    coffeeBranches(ctx, board, 80, 'performance');
    assert.deepEqual(ctx.trace, []);
    paint();
    paint();
    const images = calls(ctx, 'drawImage');
    const plates = new Set(images.map(row => row[1]));
    assert.equal(plates.size, 5);
    assert.ok([...plates].reduce((n, p) => n + p.width * p.height * 4, 0) <= 1.5 * 1024 ** 2);
    assert.ok(images[0][5] > images[1][5]);
    assert.equal(calls(ctx, 'save').length, calls(ctx, 'restore').length);
});
