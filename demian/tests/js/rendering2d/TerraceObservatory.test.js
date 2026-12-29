import assert from 'node:assert/strict';
import test from 'node:test';
import { dialBounds, movingGleam, paintObservatory } from '../../../resources/js/game/games/boss-arena/ObservatoryFloor.js';
import { courtLighting } from '../../../resources/js/game/games/boss-arena/CourtLighting.js';
import CafeDriftRenderer from '../../../resources/js/game/games/cafe-drift/CafeDriftRenderer.js';
import { glazeRoad, terracePetals } from '../../../resources/js/game/games/cafe-drift/TerraceGlass.js';
import { setRallyEffect } from '../../../resources/js/game/rendering2d/RallySettings.js';

function canvas() {
    const calls = [];
    const gradient = () => ({ addColorStop() {} });
    const ctx = { calls, globalAlpha: 1, createLinearGradient: gradient, createRadialGradient: gradient };
    const stack = [];
    ctx.save = () => stack.push(ctx.globalAlpha);
    ctx.restore = () => {
        assert.ok(stack.length);
        ctx.globalAlpha = stack.pop();
    };
    for (const name of ['beginPath', 'closePath', 'stroke', 'arc', 'rect', 'ellipse', 'moveTo', 'lineTo', 'fillRect',
        'fill', 'clip', 'translate', 'scale', 'rotate', 'quadraticCurveTo', 'drawImage']) {
        ctx[name] = (...args) => {
            if (name !== 'drawImage') assert.ok(args.every(Number.isFinite));
            calls.push([name, ...args]);
        };
    }
    return ctx;
}

function terrace() {
    const view = new CafeDriftRenderer({
        logicalDimensions: () => ({ width: 390, height: 844 }), resizeSmooth() {},
        quality: { quality: 'high' }, container: { dataset: { stageFinish: 'cinema' } },
    });
    view.resize();
    return view;
}

test('brass dial stays beneath the combat plane in every court and aspect ratio', () => {
    const stage = { finish: { mode: 'cinema' }, quality: { quality: 'high' } };
    for (const [width, height] of [[320,568],[390,844],[844,390],[1366,768]]) {
        const floor = height * (width < height ? .65 : .77);
        const bounds = dialBounds(width, height, floor);
        assert.ok(bounds.y - bounds.rise * 1.03 > floor);
        assert.ok(bounds.y + bounds.rise * 1.03 < height);
        assert.ok(bounds.radius * 2.06 < width);
        for (let i = 0; i < 10; i++) {
            const ctx = canvas();
            assert.deepEqual(paintObservatory(ctx, width, height, floor, 70, courtLighting(stage,i), '#ffda96'), bounds);
            assert.ok(ctx.calls.some(([op]) => op === 'arc'));
            assert.equal(ctx.globalAlpha, 1);
        }
    }
    assert.equal(dialBounds(780, 520, 512), null);
    assert.equal(paintObservatory(canvas(), 390, 844, 548, 70, null, '#ffda96'), undefined);
});

test('moving dial highlights and petals are repeatable, bounded and respect motion settings', t => {
    const dial = dialBounds(390, 844, 548);
    const view = terrace();
    const record = (time, reduce) => {
        const ctx = canvas();
        movingGleam(ctx, dial, 195, time, reduce);
        terracePetals(ctx, view, reduce ? 0 : time);
        assert.equal(ctx.globalAlpha, 1);
        return ctx.calls;
    };
    const first = record(40, false);
    assert.equal(first.filter(([op]) => op === 'ellipse').length, 12);
    assert.equal(first.filter(([op]) => op === 'translate').length, 2);
    assert.deepEqual(record(40, false), first);
    assert.notDeepEqual(record(90, false), first);
    assert.deepEqual(record(40, true), []);
    t.after(() => { setRallyEffect('particles', true); setRallyEffect('motion', true); });
    setRallyEffect('particles', false);
    assert.ok(record(40, false).every(([op]) => op !== 'ellipse'));
    setRallyEffect('particles', true);
    setRallyEffect('motion', false);
    assert.deepEqual(record(40, false), []);
});

test('sun reflections are clipped inside the paved road and grade changes invalidate the plate', t => {
    t.after(() => setRallyEffect('reflection', true));
    const view = terrace();
    const first = canvas();
    glazeRoad(first, view);
    const clip = first.calls.findIndex(([op]) => op === 'clip');
    assert.ok(clip > 0);
    assert.ok(first.calls.slice(clip).some(([op]) => op === 'fillRect'));
    setRallyEffect('reflection', false);
    const dry = canvas();
    glazeRoad(dry, view);
    assert.ok(!dry.calls.some(([op]) => op === 'clip'));
    assert.ok(dry.calls.some(([op]) => op === 'stroke'));
    setRallyEffect('reflection', true);
    const ctx = canvas();
    ctx.canvas = { ownerDocument: { createElement: () => ({ getContext: canvas }) } };
    view.paintTerrace = () => {};
    view.terraceLight(ctx, 2);
    const original = view.plate;
    assert.ok(view.plateCinema);
    view.terraceLight(ctx, 20);
    assert.equal(view.plate, original);
    view.surface.container.dataset.stageFinish = 'classic';
    view.terraceLight(ctx, 25);
    assert.equal(view.plateCinema, false);
    assert.equal(original.width, 1);
    assert.notEqual(view.plate, original);
    view.surface.container.dataset.stageFinish = 'cinema';
    view.surface.quality.quality = 'performance';
    view.terraceLight(ctx, 30);
    assert.equal(view.plateCinema, false);
});

test('Save Data opts both scenes out and a warm terrace returns when enabled again', t => {
    const previous = Object.getOwnPropertyDescriptor(navigator, 'connection');
    t.after(() => {
        if (previous) Object.defineProperty(navigator, 'connection', previous);
        else delete navigator.connection;
    });
    const network = { saveData: true };
    Object.defineProperty(navigator, 'connection', { value: network, configurable: true });
    const stage = { finish: { mode: 'cinema' }, quality: { quality: 'high' } };
    const view = terrace();
    const ctx = canvas();
    ctx.canvas = { ownerDocument: { createElement: () => ({ getContext: canvas }) } };
    view.paintTerrace = () => {};
    view.terraceLight(ctx, 2);
    const cold = view.plate;
    assert.equal(view.plateCinema, false);
    assert.equal(courtLighting(stage, 1), null);
    network.saveData = false;
    view.terraceLight(ctx, 3);
    assert.equal(view.plateCinema, true);
    assert.notEqual(cold, view.plate);
    assert.ok(courtLighting(stage, 1));
});
