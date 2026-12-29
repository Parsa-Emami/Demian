import test from 'node:test';
import assert from 'node:assert/strict';
import WorldFocus from '../../../resources/js/game/games/open-world/render/WorldFocus.js';
import { runnerProjection, drawLanding } from '../../../resources/js/game/games/dino-run/RunnerFraming.js';
import { contactFan, frameStation } from '../../../resources/js/game/games/ActionAccent.js';
import { duelCamera } from '../../../resources/js/game/games/boss-arena/BossArenaRenderer.js';
import CoffeeCrashUi, { fallRows } from '../../../resources/js/game/games/coffee-crash/CoffeeCrashUi.js';
import { COLS, ROWS } from '../../../resources/js/game/games/coffee-crash/CoffeeCrashData.js';
import CafeCrittersUi from '../../../resources/js/game/games/cafe-critters/CafeCrittersUi.js';
import RunnerUltimateModel from '../../../resources/js/game/games/dino-run/RunnerUltimateModel.js';
import { runnerView } from '../../../resources/js/game/rendering2d/SubjectLight.js';
import { setRallyEffect } from '../../../resources/js/game/rendering2d/RallySettings.js';

function commands() {
    const calls = [];
    const ctx = new Proxy({ globalAlpha: 1, calls }, {
        get: (target, key) => target[key] ?? ((...args) => calls.push([key, ...args])),
    });
    return ctx;
}

test('the secondary focus eases towards an interactable at the same real time at 30, 60 and 120 Hz', () => {
    const player = Object.freeze({ x: 2, z: -7 });
    const target = { position: { x: 4.4, z: -5.2 } };
    const seen = [];
    for (const hz of [30, 60, 120]) {
        const rig = new WorldFocus();
        let p;
        for (let i = 0; i < hz / 2; i++) p = rig.frame(player, target, 1 / hz, true);
        seen.push(p);
        assert.ok(Math.hypot(p.x - 2, p.z + 7) <= .48 && p.x > 2.36 && p.z > -6.73);
        assert.deepEqual(rig.frame(player, target, 0, true), p);
        for (let i = 0; i < hz; i++) p = rig.frame(player, null, 1 / hz, true);
        assert.deepEqual(p, player);
        rig.frame(player, target, .1, true);
        assert.equal(rig.frame(player, target, .05, false), player);
        rig.frame(player, target, .1, true);
        const travel = { x: -40, z: 24 };
        assert.equal(rig.frame(travel, target, .05, true), travel);
    }
    for (const p of seen) assert.ok(Math.hypot(p.x - seen[0].x, p.z - seen[0].z) < 1e-8);
});

test('world interactions expire, cap overlapping pickups and clear on reduced motion and time jumps', () => {
    const focus = new WorldFocus();
    const camera = { pixelsPerUnit: 30, worldToScreen: p => ({ x: p.x, y: p.z }) };
    const player = { x: 0, z: 0 };
    for (let i = 0; i < 10; i++) focus.notify({ position: { x: i, z: 2 }, kind: 'save-point' }, 1);
    assert.equal(focus.events.length, 4);
    const ctx = commands();
    focus.draw(ctx, camera, null, player, 1.2, true);
    assert.equal(ctx.calls.filter(([name]) => name === 'arc').length, 16);
    focus.draw(ctx, camera, null, player, 1.56, true);
    assert.equal(focus.events.length, 0);
    focus.notify({ position: player }, 2);
    focus.draw(ctx, camera, null, player, 2.1, false);
    assert.equal(focus.events.length, 0);
    focus.notify({ position: player }, 3);
    focus.frame(player, null, .3, true);
    assert.equal(focus.events.length, 0);
});

test('track projection is bounded, continuous, reversible and disabled for low motion', () => {
    function trackGround(game, frame) {
        const view = runnerProjection(game, frame);
        assert.ok(view.height + view.offset >= game.height && view.offset <= 0);
        return view.ground + view.offset;
    }
    for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1366, 768]]) {
        const environment = { cinema: true, reducedMotion: false };
        const game = { ...runnerView(width, height), width, height, environment };
        const frame = Object.freeze({ y: 170 });
        const base = runnerProjection(game, { y: 0 });
        const lift = runnerProjection(game, frame);
        assert.equal(base.ground, lift.ground);
        assert.equal(base.height, lift.height);
        const peak = trackGround(game, frame);
        assert.ok(peak > game.ground && peak < game.ground + height * .045);
        assert.equal(trackGround(game, { y: -70 }), game.ground);
        assert.equal(trackGround(game, { y: 18 }), game.ground);
        assert.ok(trackGround(game, { y: 18.1 }) - game.ground < .001);
        assert.equal(trackGround(game, { y: 700 }), trackGround(game, { y: 222 }));
        assert.equal(trackGround(game, frame), peak);
        environment.reducedMotion = true;
        assert.equal(trackGround(game, frame), game.ground);
        environment.reducedMotion = false;
        environment.cinema = false;
        assert.equal(trackGround(game, frame), game.ground);
    }
});

test('camera projection cannot alter a repeated jump, landing, slide or player collision', () => {
    const a = new RunnerUltimateModel(271), b = new RunnerUltimateModel(271);
    const game = { ...runnerView(390, 844), height: 844, environment: { cinema: true } };
    for (let i = 0; i < 240; i++) {
        const input = { jump: i === 0 || i === 13, jumpHeld: i < 30, duck: i >= 65 && i < 82 };
        a.step(1 / 60, input);
        b.step(1 / 60, input);
        for (const alpha of [0, .25, .75, 1]) runnerProjection(game, a.snapshot(alpha));
        assert.deepEqual(a.playerBounds(), b.playerBounds());
        assert.deepEqual(a.body, b.body);
        assert.equal(a.score, b.score);
        assert.equal(a.status, b.status);
    }
});

test('surface sparks are anchored to the landing tick and never cross a missing platform', () => {
    const ctx = commands();
    const frame = { distance: 18, platforms: [{ anchor: 12, y: 40 }] };
    const game = { model: { tick: 23, grounded: true, body: { surface: 12 }, status: 'running' },
        environment: { cinema: true }, scale: 2, landing: { tick: 20, distance: 10, surface: 12 } };
    drawLanding(ctx, game, frame, 480, .5);
    assert.equal(ctx.calls.find(([key]) => key === 'translate')[2], 400);
    assert.equal(ctx.calls.filter(([key]) => key === 'lineTo').length, 6);
    const n = ctx.calls.length;
    drawLanding(ctx, game, { distance: 20, platforms: [] }, 480, .5);
    game.model.tick = 35;
    drawLanding(ctx, game, frame, 480, 1);
    contactFan(ctx, 10, 10, 12, 1, '#fff');
    setRallyEffect('particles', false);
    try { contactFan(ctx, 10, 10, 12, .5, '#fff'); }
    finally { setRallyEffect('particles', true); }
    assert.equal(ctx.calls.length, n);
    const other = commands(), still = commands();
    frameStation(other, 24, 16, 20, '#fff', .5, true);
    frameStation(still, 24, 16, 20, '#fff', 1.5, true);
    assert.deepEqual(other.calls, still.calls);
});

test('duel framing blends the close-up threshold without a derivative jump', () => {
    const span = delta => 390 / duelCamera(390, 844, 200, 200 + delta, false).scale;
    for (const d of [138, 162, 186]) assert.ok(Math.abs((span(d + .01) + span(d - .01)) - 2 * span(d)) < .00001);
    assert.equal(span(112), 318);
    assert.equal(span(260), 416);
});

test('fall rows preserve the actual occupied order and refill above the board in each column', () => {
    const row = i => COLS * i;
    const drops = fallRows([row(1), row(3), row(3) + 1]);
    assert.deepEqual(Array.from({ length: ROWS }, (_, i) => drops[row(i)]).slice(0, 5), [2, 2, 2, 1, 0]);
    assert.deepEqual(Array.from({ length: ROWS }, (_, i) => drops[row(i) + 1]).slice(0, 5), [1, 1, 1, 1, 0]);
    assert.ok(Array.from({ length: ROWS }, (_, i) => drops[row(i) + 2]).every(n => n === 0));
    assert.ok(fallRows(Array.from({ length: ROWS * COLS }, (_, i) => i)).every(n => n === ROWS));
});

test('changing a single setting never replays unrelated table or guest animations', () => {
    const edits = [];
    const names = ['table-food', 'table-decor', 'table-guest'];
    const table = { scene: { dataset: {} }, nodes: Object.fromEntries(names.map(name => [name, {
        set innerHTML(value) { edits.push([name, value]); },
    }])) };
    const update = (food, light) => CafeCrittersUi.prototype.renderTable.call(table, { food, light, decor: 'book' }, null);
    update('seeds', 'sun');
    assert.equal(edits.length, 3);
    update('seeds', 'moon');
    assert.equal(edits.length, 3);
    update('cardamom', 'moon');
    assert.deepEqual(edits.slice(3).map(([name]) => name), ['table-food']);
    assert.match(edits[3][1], /critters-placement/);
});

test('switching to reduced motion cancels pending falls and leaves unrelated HUD animations alone', () => {
    const ui = Object.create(CoffeeCrashUi.prototype);
    ui.drops = fallRows([7, 9]);
    const stopped = [];
    ui.hud = { getAnimations: () => ['coffee-motion', 'portrait'].map(name => ({
        effect: { target: { classList: { contains: cls => name === cls } } },
        cancel: () => stopped.push(name),
    })) };
    ui.motionReduced = true;
    ui.motionReduced = true;
    assert.equal(ui.drops, null);
    assert.deepEqual(stopped, ['coffee-motion']);
});
