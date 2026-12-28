import test from 'node:test';
import assert from 'node:assert/strict';
import { circuitTrim } from '../../../resources/js/game/games/after-hours/CircuitTrim.js';
import { paintRunway } from '../../../resources/js/game/games/cafe-drift/TerraceLight.js';
import { serviceCloche } from '../../../resources/js/game/games/cafe-rush/ServiceCloche.js';
import { steam } from '../../../resources/js/game/games/open-world/render/SalonCanvas.js';
import { passingShadows } from '../../../resources/js/game/games/open-world/render/SalonSun.js';
import { silkMoth } from '../../../resources/js/game/rendering2d/SilkMoth.js';
import { setRallyEffect } from '../../../resources/js/game/rendering2d/RallySettings.js';

function record(run) {
    const rows = [], state = [];
    const ctx = { globalAlpha: 1,
        save() { state.push(this.globalAlpha); },
        restore() { this.globalAlpha = state.pop(); },
        set lineDashOffset(value) { rows.push(['dash', value]); },
    };
    for (const op of ['translate', 'rotate', 'scale', 'transform', 'ellipse', 'fill', 'stroke', 'beginPath',
        'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'setLineDash', 'fillRect', 'drawImage', 'clip']) {
        ctx[op] = (...args) => rows.push([op, ...args]);
    }
    run(ctx);
    assert.equal(state.length, 0);
    assert.equal(ctx.globalAlpha, 1);
    assert.ok(rows.flat().every(value => typeof value !== 'number' || Number.isFinite(value)));
    return rows;
}

function support(t) {
    globalThis.Path2D = class { constructor(path) { this.path = path; } };
    t.after(() => { delete globalThis.Path2D; });
}

test('the terrace balloon stays above play and only reflects inside the moving pool', t => {
    support(t);
    const render = (time, quality, pool) => record(ctx => paintRunway(ctx, {
        playerY: 620, horizon: 320, center: 195, width: 390, height: 844, portrait: true, plateWidth: 390,
        terrace: { naturalWidth: 720 }, surface: { quality: { quality } }, reflection: { width: 390, height: 524 },
        project: (x, p) => ({ x: 150 + x * p, y: 320 + p * 300, size: 60 + p * 80 }),
    }, time, pool));
    const poses = rows => rows.filter(([op]) => op === 'rotate' || op === 'translate');
    const still = poses(render(0, 'high'));
    assert.equal(still.length, 4);
    assert.ok(still[0][2] < 320 - 42);
    assert.notDeepEqual(poses(render(55, 'high')), still);
    assert.deepEqual(poses(render(18, 'performance')), []);
    const pool = render(11, 'high', { start: .36, end: .83 });
    assert.ok(pool.findIndex(([op]) => op === 'clip') < pool.findIndex(([op, x, y]) => op === 'scale' && y < 0));
    assert.deepEqual(poses(pool).slice(-4), poses(pool).slice(0, 4));
    t.after(() => setRallyEffect('motion', true));
    setRallyEffect('motion', false);
    assert.deepEqual(poses(render(55, 'high')), still);
});

test('powered copper traces carry opposing currents only when the circuit is closed and moving', t => {
    const pulses = (dark, seconds) => record(ctx => circuitTrim(ctx,
        { x: 0, y: 16, width: 785, height: 620 }, 34, dark, 'high', seconds)).filter(([op]) => op === 'dash');
    assert.deepEqual(pulses(true, 1), []);
    assert.deepEqual(pulses(false, 0), []);
    assert.deepEqual(pulses(false, 1), [['dash', -3], ['dash', 3]]);
    t.after(() => setRallyEffect('motion', true));
    setRallyEffect('motion', false);
    assert.deepEqual(pulses(false, 1), []);
});

test('the cloche opens only for ready orders, including paired drinks, with instant reduced motion', t => {
    support(t);
    const draw = (state, time, reduced, recipe = 'tea', quality = 'high') => record(ctx =>
        serviceCloche(ctx, 10, 20, 16, Object.freeze({ state, recipe, readyAt: 4 }), time, quality, reduced));
    const angle = rows => rows.find(([op]) => op === 'rotate')[1];
    const open = draw('ready', 5, false);
    assert.equal(angle(draw('preparing', 3, true)), 0);
    assert.ok(angle(draw('ready', 4.1, false)) > 0 && angle(draw('ready', 4.1, false)) < angle(open));
    assert.deepEqual(draw('ready', 4, true), open);
    assert.equal(draw('ready', 5, false, 'vip').filter(([op]) => op === 'fillRect').length, 2);
    assert.equal(draw('ready', 5, false, 'cake').filter(([op]) => op === 'fillRect').length, 0);
    assert.deepEqual(draw('ready', 5, false, 'cake', 'performance'), []);
    t.after(() => setRallyEffect('motion', true));
    setRallyEffect('motion', false);
    assert.deepEqual(draw('ready', 4, false), open);
});

test('skylight shadows move with the salon, cull offscreen and obey motion, sky and shadow settings', t => {
    const draw = (x, reduced, quality = 'balanced') => record(ctx => passingShadows(ctx, {
        pixelsPerUnit: 32, viewportWidth: 390, viewportHeight: 360, worldToScreen: () => ({ x, y: 436 }),
    }, 11.6, quality, reduced));
    const a = draw(195, false), b = draw(200, false);
    assert.equal(a[0][0], 'transform');
    assert.ok(Math.abs(b[0][5] - a[0][5] - 5) < 1e-6);
    assert.deepEqual(draw(880, false), []);
    assert.deepEqual(draw(195, true), []);
    assert.deepEqual(draw(195, false, 'performance'), []);
    for (const key of ['motion', 'shadows', 'sky']) {
        t.after(() => setRallyEffect(key, true));
        setRallyEffect(key, false);
        assert.deepEqual(draw(195, false), []);
        setRallyEffect(key, true);
    }
});

test('wing geometry is shared across poses and steam is deterministic at a fixed clock', t => {
    const moth = spread => record(ctx => silkMoth(ctx, 32, 54, 18, .4, spread, '#fad'));
    assert.deepEqual(moth(.7), []);
    support(t);
    const folded = moth(.38), open = moth(.9);
    assert.notDeepEqual(folded, open);
    assert.equal(folded.find(([op]) => op === 'fill')[1], open.find(([op]) => op === 'fill')[1]);
    const vapor = time => record(ctx => steam(ctx, 3, 5, 14, time));
    assert.deepEqual(vapor(1), vapor(1));
    assert.notDeepEqual(vapor(1), vapor(2));
    t.after(() => setRallyEffect('particles', true));
    setRallyEffect('particles', false);
    assert.deepEqual(vapor(1), []);
});
