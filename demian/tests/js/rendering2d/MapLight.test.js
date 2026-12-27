import test from 'node:test';
import assert from 'node:assert/strict';
import { drawPainting } from '../../../resources/js/game/rendering2d/BoardPainting.js';
import { stationLight } from '../../../resources/js/game/rendering2d/CafeBeacon.js';
import { setRallyEffect } from '../../../resources/js/game/rendering2d/RallySettings.js';
import { harborWindow } from '../../../resources/js/game/games/dino-run/Harbor.js';
import { projectedCanopy } from '../../../resources/js/game/games/open-world/render/GlassCanopy.js';
import { celestialFloor, hangingLamp } from '../../../resources/js/game/games/boss-arena/FoundryTrim.js';

function paths(t) {
    t.after(() => {
        delete globalThis.Path2D;
        delete globalThis.DOMMatrix;
    });
    globalThis.Path2D = class { addPath() {} };
    globalThis.DOMMatrix = class {
        rotate() { return this; }
        scale() { return this; }
    };
}

function recorder() {
    const trace = [];
    const gradient = () => ({ addColorStop() {} });
    const ctx = { trace, globalAlpha: 1, createLinearGradient: gradient, createRadialGradient: gradient,
        canvas: { ownerDocument: { createElement: () => ({ getContext: recorder }) } },
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    };
    for (const method of ['save', 'restore', 'transform', 'translate', 'rotate', 'scale', 'stroke',
        'beginPath', 'fill', 'fillRect', 'rect', 'clip', 'drawImage', 'putImageData', 'arc', 'ellipse',
        'moveTo', 'lineTo', 'quadraticCurveTo']) {
        ctx[method] = (...args) => trace.push([method, ...args]);
    }
    return ctx;
}

test('the harbor caches one small sailboat and its reflections stay behind the panes above the runner', t => {
    paths(t);
    const render = (offset, reduce) => {
        const ctx = recorder();
        harborWindow(ctx, offset, 790, 330, 790, reduce);
        return ctx.trace;
    };
    assert.deepEqual(render(-1600, false), []);
    const trace = render(0, false);
    assert.ok(trace.findIndex(([op]) => op === 'clip') < trace.findIndex(([op]) => op === 'drawImage'));
    const clips = trace.filter(([op]) => op === 'rect');
    assert.ok(clips.length >= 3);
    for (const [, , y, w, h] of clips) assert.ok(w > 0 && y + h < 330 * .54);
    const boats = trace.filter(([op]) => op === 'drawImage');
    assert.equal(boats.length, 2);
    assert.ok(boats[0][1].width * boats[0][1].height <= 43008);
    assert.equal(boats[0][1], boats[1][1]);
    const positions = (x, reduced) => render(x, reduced).filter(([op]) => op === 'drawImage');
    assert.deepEqual(positions(-50, true), positions(100, true));
    assert.notDeepEqual(positions(-50, false), positions(100, false));
    t.after(() => {
        setRallyEffect('motion', true);
        setRallyEffect('reflection', true);
    });
    setRallyEffect('motion', false);
    assert.deepEqual(positions(-50, false), positions(100, false));
    setRallyEffect('reflection', false);
    assert.ok(positions(0, false).every(row => row[5] < row[1].height));
});

test('world canopy uses a fixed floor transform, follows the sky setting and skips unsupported paths', t => {
    const ctx = recorder();
    projectedCanopy(ctx, .5, -24, false);
    assert.deepEqual(ctx.trace, []);
    paths(t);
    t.after(() => setRallyEffect('sky', true));
    setRallyEffect('sky', false);
    projectedCanopy(ctx, .5, -24, false);
    assert.deepEqual(ctx.trace, []);
    setRallyEffect('sky', true);
    for (const z of [-8, -24, -76, -111, -146]) {
        const ink = recorder();
        projectedCanopy(ink, .5, z, z < -96);
        assert.deepEqual(ink.trace.find(([op]) => op === 'transform').slice(-2), [.5, z]);
        assert.equal(ink.trace.filter(([op]) => op === 'fill').length, 5);
        assert.equal(ink.trace.at(-1)[0], 'restore');
    }
});

test('the lantern court projects the floor seal below the fight and adds a tassel pair per phase', t => {
    paths(t);
    const ctx = recorder();
    celestialFloor(ctx, 420, '#ffd751', '#a8ffe1');
    const [, , floor] = ctx.trace.find(([op]) => op === 'translate');
    const [, , ratio] = ctx.trace.find(([op]) => op === 'scale');
    const radius = Math.max(...ctx.trace.filter(([op]) => op === 'arc').map(row => row[3]));
    assert.ok(floor - radius * ratio > 1.4 && floor + radius * ratio < 96);
    for (const phase of [0, 1, 2]) {
        const lamp = recorder();
        hangingLamp(lamp, '#ffd751', '#a8ffe1', phase);
        assert.equal(lamp.trace.filter(([op]) => op === 'arc').length, phase * 2);
        assert.equal(lamp.trace.filter(([op]) => op === 'save').length, lamp.trace.filter(([op]) => op === 'restore').length);
    }
});

test('both painted boards register light in image space, cull it in performance mode and tolerate missing art', () => {
    const image = { naturalWidth: 1672, naturalHeight: 941 };
    for (const [scene, u, v] of [['patisserie', .792, .064], ['conservatory', .235, .153]]) {
        const render = (w, h, quality, art = image) => {
            const ctx = recorder();
            drawPainting(ctx, art, w, h, scene, false, quality);
            return ctx.trace.filter(([op]) => op === 'drawImage');
        };
        assert.deepEqual(render(300, 600, 'high', null), []);
        assert.equal(render(300, 600, 'performance').length, 1);
        const [plate, bulb] = render(720, 440, 'high');
        assert.ok(Math.abs((bulb.at(-4) + bulb.at(-2) / 2 - plate[2]) / plate[4] - u) < 1e-6);
        assert.ok(Math.abs((bulb.at(-3) + bulb.at(-1) / 2 - plate[3]) / plate[5] - v) < 1e-6);
    }
});

test('Rush and After Hours show a static floral inlay only on the current objective at full detail', () => {
    const petals = (active, quality) => {
        const ctx = recorder();
        stationLight(ctx, 50, 90, 16, '#fed890', active, 7, quality, true);
        return ctx.trace.filter(([op]) => op === 'quadraticCurveTo').length;
    };
    assert.equal(petals(false, 'high'), 0);
    assert.equal(petals(true, 'performance'), 0);
    assert.equal(petals(true, 'high'), 16);
});
