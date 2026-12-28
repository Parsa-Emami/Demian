import test from 'node:test';
import assert from 'node:assert/strict';
import { circuitTrim } from '../../../resources/js/game/games/after-hours/CircuitTrim.js';
import { paintRunway, railLights } from '../../../resources/js/game/games/cafe-drift/TerraceLight.js';
import { serviceCloche } from '../../../resources/js/game/games/cafe-rush/ServiceCloche.js';
import { steam } from '../../../resources/js/game/games/open-world/render/SalonCanvas.js';
import { passingShadows, skylightFacets } from '../../../resources/js/game/games/open-world/render/SalonSun.js';
import { silkMoth } from '../../../resources/js/game/rendering2d/SilkMoth.js';
import { lampReflections } from '../../../resources/js/game/games/dino-run/RallyArcade.js';
import { cinematicLighting } from '../../../resources/js/game/rendering2d/CutGlass.js';
import { drawPainting } from '../../../resources/js/game/rendering2d/BoardPainting.js';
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

test('glass highlights follow the live finish, grade and low-resource settings', t => {
    const dataset = { stageFinish: 'cinema' };
    const surface = { container: { dataset } };
    const enabled = quality => cinematicLighting(surface, quality);
    assert.equal(enabled('high'), true);
    assert.equal(enabled('performance'), false);
    dataset.stageFinish = 'classic';
    assert.equal(enabled('high'), false);
    dataset.stageFinish = 'three';
    assert.equal(enabled('balanced'), true);
    t.after(() => setRallyEffect('grade', true));
    setRallyEffect('grade', false);
    assert.equal(enabled('high'), false);
    setRallyEffect('grade', true);
    const previous = Object.getOwnPropertyDescriptor(navigator, 'connection');
    t.after(() => previous ? Object.defineProperty(navigator, 'connection', previous) : delete navigator.connection);
    Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true } });
    assert.equal(enabled('high'), false);
});

test('salon facets stay registered to the skylight as the camera moves and freeze in reduced motion', t => {
    const render = (x, time, reduced) => record(ctx => skylightFacets(ctx, {
        pixelsPerUnit: 32, viewportWidth: 500, viewportHeight: 420, worldToScreen: () => ({ x, y: 466 }),
    }, time, reduced));
    const a = render(250, 1, false);
    assert.notDeepEqual(a, render(250, 2, false));
    assert.deepEqual(render(250, 1, true), render(250, 2, true));
    assert.deepEqual(render(900, 1, false), []);
    const first = rows => rows.find(([op]) => op === 'moveTo')[1];
    assert.ok(Math.abs(first(render(269, 1, false)) - first(a) - 19) < 1e-6);
    t.after(() => setRallyEffect('sky', true));
    setRallyEffect('sky', false);
    assert.deepEqual(render(250, 1, false), []);
});

test('the six runner lamps match actual window anchors and the promenade studs stay outside play', t => {
    const runner = (offset, reduce) => record(ctx => lampReflections(ctx, offset, 612, 256, 612, .25, reduce));
    const terrace = time => record(ctx => railLights(ctx, {
        height: 800, horizon: 320, playerY: 620, center: 200,
        project: (_, t) => ({ size: 60 + t * 80, y: 320 + t * 300 }),
    }, time));
    const lamps = runner(0, false).filter(([op]) => op === 'translate');
    assert.equal(lamps.length, 6);
    assert.deepEqual(lamps[0].slice(1), [47, 70]);
    assert.deepEqual(runner(-700, false), []);
    const studs = terrace(0).filter(([op]) => op === 'ellipse');
    assert.ok(studs.length >= 2 && studs.length <= 10);
    for (const [, x, y, radius] of studs) {
        const edge = 60 + (y - 320) / 300 * 80;
        assert.ok(Math.abs(x - 200) - radius > edge);
    }
    assert.notDeepEqual(terrace(12), terrace(98));
    t.after(() => {
        setRallyEffect('motion', true);
        setRallyEffect('reflection', true);
    });
    setRallyEffect('motion', false);
    assert.deepEqual(terrace(12), terrace(98));
    assert.deepEqual(runner(0, false), runner(0, true));
    setRallyEffect('reflection', false);
    assert.deepEqual(terrace(0), []);
    assert.deepEqual(runner(0, false), []);
});

test('only powered relays flare and the raised service lid holds steady under reduced motion', t => {
    support(t);
    const relay = dark => record(ctx => circuitTrim(ctx, { x: 0, y: 0, width: 360, height: 500 }, 18, dark, 'high', 0, true));
    assert.equal(relay(false).filter(([op]) => op === 'fillRect').length, 4);
    assert.equal(relay(true).filter(([op]) => op === 'fillRect').length, 0);
    const lid = time => record(ctx => serviceCloche(ctx, 10, 12, 14,
        { recipe: 'tea', state: 'ready', readyAt: 4 }, time, 'high', true, true));
    assert.deepEqual(lid(4), lid(10));
    assert.ok(lid(4).some(([op]) => op === 'quadraticCurveTo'));
});

test('both painted boards keep static glass pendants in their margins only in cinematic mode', t => {
    t.after(() => setRallyEffect('sky', true));
    setRallyEffect('sky', false);
    for (const scene of ['conservatory', 'patisserie']) {
        const render = (cinema, quality) => record(ctx => {
            ctx.createLinearGradient = () => ({ addColorStop() {} });
            drawPainting(ctx, { naturalWidth: 1600, naturalHeight: 900 }, 1280, 720, scene, false, quality, cinema);
        });
        const translations = rows => rows.filter(([op]) => op === 'translate');
        assert.equal(translations(render(true, 'performance')).length, 0);
        assert.equal(translations(render(false, 'high')).length, 0);
        const lights = translations(render(true, 'high'));
        assert.equal(lights.length, 12);
        for (const [, x] of lights) assert.ok(x < 160 || x > 1120);
    }
});
