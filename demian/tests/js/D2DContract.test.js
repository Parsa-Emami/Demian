import assert from 'node:assert/strict';
import test from 'node:test';
import { INPUT_CONTEXTS } from '../../resources/js/game/input/InputContexts.js';
import { GAME_DEFINITIONS } from '../../resources/js/game/registry/GameDefinitions.js';
import GameRegistry from '../../resources/js/game/registry/GameRegistry.js';
import GameRuntime from '../../resources/js/game/runtime/GameRuntime.js';
import { connectRuntime2D } from '../../resources/js/game/runtime/Runtime2DAdapter.js';
import { Runtime2D, SIMULATION_HZ } from '../../resources/js/game/runtime/d2d/Runtime2D.js';
import { groundPose, interpolatePose, project, unproject } from '../../resources/js/game/runtime/d2d/World2D.js';

const registry = new GameRegistry(GAME_DEFINITIONS);
const adapter = 'shared-canvas2d-pixel';
const make = (games = registry.list()) => new Runtime2D(games, INPUT_CONTEXTS, adapter);
const noop = () => {};
const services = () => ({
    registry,
    input: { poll: noop, snapshot: noop, setContext: noop, contextName: 'OPEN_WORLD' },
    rendererService: { isAvailable: noop, logicalDimensions: noop, beginFrame: noop, present: noop },
    collision: { createScope: noop, queryCircle: noop, moveCircle: noop, raycast: noop },
    navigation: { createScope: noop, createGrid: noop },
    characterVisuals: { loadPack: noop, releaseInactivePacks: noop, cancelBackgroundLoads: noop },
});

test('each registered game has an immutable semantic profile without host bindings', () => {
    const runtime = make();
    for (const { id, inputContext } of registry.list()) {
        const profile = runtime.profile(id);
        assert.equal(profile.inputContext, inputContext);
        assert.equal(profile.simulationHz, 60);
        assert(Object.isFrozen(profile) && Object.isFrozen(profile.actions));
        assert(Object.values(profile.actions).every(mode => ['press', 'hold', 'release', 'axis'].includes(mode)));
    }
    assert.throws(() => runtime.profile('tetris'), RangeError);
    const game = registry.list()[0];
    assert.throws(() => make([game, game]), /registration/);
    assert.throws(() => make([{ ...game, id: 'mismatch' }]), /registration/);
    assert.throws(() => make([{ ...game, metadata: {} }]), /registration/);
    for (const name of ['collision', 'navigation', 'characterVisuals', 'rendererService', 'input']) {
        assert.throws(() => connectRuntime2D({ ...services(), [name]: {} }), new RegExp(name));
    }
});

test('overlay input stays scoped, foreign controls go neutral and snapshots do not retain actions', () => {
    const runtime = make();
    assert.equal(runtime.snapshot(), null);
    runtime.begin('open-world', 11);
    const input = runtime.sample('OPEN_WORLD', { x: 8, z: NaN, run: 1, jump: true, score: 9 });
    assert.equal(input.x, 1);
    assert.equal(input.z, 0);
    assert.equal(input.run, false);
    assert.equal(input.jump, true);
    assert(!('score' in input));
    assert.equal(runtime.sample('DINO_RUN', { jump: true }).jump, false);
    const overlay = runtime.sample('MENU', { confirm: true, jump: true });
    assert(overlay.confirm && !('jump' in overlay));
    for (const counter of [11, 12, 12, 10, Infinity]) runtime.presented(counter);
    const snapshot = runtime.snapshot();
    assert.equal(snapshot.frames, 1);
    assert.equal(snapshot.ticks, 3);
    assert(!('actions' in snapshot));
    snapshot.ticks = -1;
    assert.equal(runtime.snapshot().ticks, 3);
    assert.throws(() => runtime.begin('unknown', 0), RangeError);
    assert.equal(runtime.snapshot().sessionId, snapshot.sessionId);
    runtime.begin('open-world', 12);
    assert.equal(runtime.snapshot().sessionId, snapshot.sessionId + 1);
    assert.equal(runtime.snapshot().ticks, 0);
    runtime.end();
    runtime.presented(13);
    assert.deepEqual(runtime.sample('OPEN_WORLD', { run: true }), {});
    assert.equal(runtime.snapshot(), null);
});

function trace(hz, capped = false) {
    const app = services();
    const steps = [];
    let pending = true;
    let frames = 0;
    app.input.snapshot = ({ consumePresses }) => {
        const jump = consumePresses && pending;
        if (jump) pending = false;
        return { x: .6, z: -.8, jump, run: true };
    };
    const { runtime, inputRouter } = connectRuntime2D(app);
    const loop = new GameRuntime({
        fixedStep: 1 / SIMULATION_HZ, inputRouter, visibilityTarget: null,
        observeRender: () => runtime.presented(frames),
    });
    runtime.begin('open-world', 0);
    loop.setGame({
        update: noop, pause: noop,
        fixedUpdate: (dt, { x, z, jump, run }) => steps.push([dt, x, z, jump, run]),
        render: () => { frames++; },
    });
    if (capped) loop.setRenderRate(30);
    for (let frame = 0; frame < hz; frame++) loop.step(1 / hz, frame * 1000 / hz);
    const snapshot = runtime.snapshot();
    loop.pause();
    loop.step(1 / 30);
    assert.deepEqual(runtime.snapshot(), snapshot);
    loop.dispose();
    assert.equal(snapshot.ticks, 60);
    assert.equal(steps.length, 60);
    assert.equal(snapshot.frames, frames);
    assert(frames > 0);
    return { steps, frames };
}

test('one second at 30, 60 and 120 Hz yields the same 60 steps and a single press', () => {
    const baseline = trace(60);
    assert.deepEqual(baseline.steps[0], [1 / 60, .6, -.8, true, true]);
    assert.equal(baseline.steps.filter(step => step[3]).length, 1);
    assert.deepEqual(trace(30).steps, baseline.steps);
    assert.deepEqual(trace(120).steps, baseline.steps);
    const limited = trace(120, true);
    assert.deepEqual(limited.steps, baseline.steps);
    assert(limited.frames < baseline.frames);
});

test('ground contacts, lift and teleports stay independent of screen projection', () => {
    const origin = groundPose(NaN, Infinity, -2);
    assert.deepEqual(origin, { x: 0, z: 0, jumpHeight: 0 });
    const target = groundPose(3, -2, 1);
    assert.deepEqual(interpolatePose(origin, target, .5), groundPose(1.5, -1, .5));
    assert.deepEqual(interpolatePose(origin, target, -1), origin);
    assert.deepEqual(interpolatePose(origin, target, NaN), target);
    const warp = groundPose(4.01, 0, 0);
    assert.equal(interpolatePose(origin, warp, 0), warp);
    const camera = { position: { x: 1, z: -4 }, viewportWidth: 401, playfieldCenterY: 123.25, pixelsPerUnit: 8 };
    assert.deepEqual(project(camera, target), { x: 216.5, y: 139.25 });
    assert.deepEqual(unproject(camera, project(camera, target)), { x: 3, z: -2 });
    assert.deepEqual(project({ ...camera, pixelSnap: true }, target), { x: 217, y: 139 });
});
