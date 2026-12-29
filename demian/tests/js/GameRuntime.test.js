import test from 'node:test';
import assert from 'node:assert/strict';
import GameRuntime from '../../resources/js/game/runtime/GameRuntime.js';

test('render diagnostics observe successful submissions rather than skipped or failed renders', () => {
    const rendered = [];
    const { runtime } = createRuntime({ observeRender: timestamp => rendered.push(timestamp) });
    const game = createGame();
    runtime.setGame(game);
    runtime.setRenderRate(30);
    runtime.step(1 / 60);
    runtime.step(1 / 60);
    assert.equal(rendered.length, 1);
    runtime.step(1 / 60);
    assert.equal(rendered.length, 2);
    game.render = () => { throw Error('intentional renderer failure'); };
    const original = console.error;
    console.error = () => {};
    try {
        runtime.step(1 / 30);
        assert.equal(rendered.length, 2);
    } finally {
        console.error = original;
    }
});

function createRuntime(overrides = {}) {
    const inputCalls = [];
    const inputRouter = {
        snapshot(options) {
            inputCalls.push(options);
            return { sequence: inputCalls.length };
        },
    };
    const events = [];
    const eventBus = {
        emit(name, payload) {
            events.push({ name, payload });
        },
    };
    const runtime = new GameRuntime({
        inputRouter,
        eventBus,
        requestFrame: () => 1,
        cancelFrame: () => undefined,
        visibilityTarget: null,
        ...overrides,
    });

    return { runtime, inputCalls, events };
}

function createGame() {
    return {
        fixed: [],
        updates: [],
        renders: [],
        pauseCount: 0,
        resumeCount: 0,
        fixedUpdate(delta, input) {
            this.fixed.push({ delta, input });
        },
        update(delta) {
            this.updates.push(delta);
        },
        render(alpha, delta) {
            this.renders.push({ alpha, delta });
        },
        pause() {
            this.pauseCount += 1;
        },
        resume() {
            this.resumeCount += 1;
        },
    };
}

test('GameRuntime advances game logic with a deterministic fixed step', () => {
    const { runtime, inputCalls } = createRuntime();
    const game = createGame();
    runtime.setGame(game);

    runtime.step(1 / 30);

    assert.equal(game.fixed.length, 2);
    assert.equal(game.fixed[0].delta, 1 / 60);
    assert.deepEqual(inputCalls, [
        { consumePresses: true },
        { consumePresses: false },
    ]);
    assert.equal(game.updates.length, 1);
    assert.equal(game.renders.length, 1);
    assert.ok(Math.abs(game.renders[0].alpha) < 1e-9);
});

test('GameRuntime keeps transient input queued until a fixed step occurs', () => {
    const { runtime, inputCalls } = createRuntime();
    const game = createGame();
    runtime.setGame(game);

    runtime.step(1 / 120);
    assert.equal(game.fixed.length, 0);
    assert.equal(inputCalls.length, 0);

    runtime.step(1 / 120);
    assert.equal(game.fixed.length, 1);
    assert.deepEqual(inputCalls, [{ consumePresses: true }]);
});

test('GameRuntime caps catch-up work and reports dropped simulation time', () => {
    const { runtime, events } = createRuntime({
        maxFrameDelta: 1,
        maxSubSteps: 3,
    });
    const game = createGame();
    runtime.setGame(game);

    runtime.step(0.2);

    assert.equal(game.fixed.length, 3);
    assert.equal(events.at(-1).name, 'runtime:frame-drop');
    assert.ok(game.renders[0].alpha >= 0 && game.renders[0].alpha < 1);
});

test('default RAF budget preserves ten seconds of simulation at 12 to 120 Hz', () => {
    for (const hz of [12, 15, 20, 24, 30, 60, 120]) {
        const { runtime, inputCalls, events } = createRuntime();
        const game = createGame();
        runtime.setGame(game);
        runtime.start();
        for (let frame = 0; frame <= hz * 10; frame++) runtime.tick(1000 * frame / hz);
        assert.equal(game.fixed.length, 600, hz + ' Hz');
        assert.equal(inputCalls.filter(input => input.consumePresses).length, Math.min(60, hz) * 10);
        assert.equal(events.length, 0);
        assert.ok(Math.abs(game.renders.reduce((sum, frame) => sum + frame.delta, 0) - 10) < 1e-8);
        runtime.dispose();
    }
});

test('default catch-up bounds work and reports exactly the missing wall time at 10 Hz', () => {
    const { runtime, events } = createRuntime();
    const game = createGame();
    runtime.setGame(game);
    runtime.start();
    for (let frame = 0; frame <= 100; frame++) runtime.tick(100 * frame);
    assert.equal(game.fixed.length, 500);
    assert.equal(events.length, 100);
    for (const { name, payload } of events) {
        assert.equal(name, 'runtime:frame-drop');
        assert.equal(payload.steps, 5);
        assert.equal(payload.frameDelta, .1);
        assert.ok(Math.abs(payload.droppedSeconds - 1 / 60) < 1e-10);
    }
    runtime.dispose();
});

test('explicit time and substep limits emit one combined loss and preserve fractional ticks', () => {
    const { runtime, events } = createRuntime({ maxFrameDelta: .105, maxSubSteps: 3 });
    const game = createGame();
    runtime.setGame(game);
    runtime.step(.25);
    assert.equal(game.fixed.length, 3);
    assert.equal(events.length, 1);
    assert.equal(events[0].name, 'runtime:frame-drop');
    assert.equal(events[0].payload.frameDelta, .25);
    assert.ok(Math.abs(events[0].payload.droppedSeconds - .195) < 1e-10);
    assert.ok(Math.abs(runtime.accumulator - .005) < 1e-10);
    assert.ok(Math.abs(game.updates[0] - .055) < 1e-10);
    assert.ok(Math.abs(game.renders[0].delta - .055) < 1e-10);
    runtime.step(1 / 60 - .005);
    assert.equal(game.fixed.length, 4);
    assert.equal(events.length, 1);
});

test('an explicit 45 ms cap still limits RAF and its fractional loss is observable', () => {
    const { runtime, events } = createRuntime({ maxFrameDelta: .045 });
    const game = createGame();
    runtime.setGame(game);
    runtime.start();
    for (let frame = 0; frame <= 20; frame++) runtime.tick(frame * 50);
    assert.equal(game.fixed.length, 54);
    assert.equal(events.length, 20);
    assert.ok(events.every(({ payload }) => Math.abs(payload.droppedSeconds - .005) < 1e-10));
    runtime.dispose();
});

test('a pause from the drop listener invalidates the frame and resume starts with a clean clock', () => {
    const { runtime } = createRuntime({
        eventBus: { emit(name) { if (name === 'runtime:frame-drop') runtime.pause(); } },
        scheduleIdlePoll: () => 1,
        cancelIdlePoll: () => {},
    });
    const game = createGame();
    runtime.setGame(game);
    runtime.start();
    runtime.tick(0);
    runtime.tick(500);
    assert.equal(game.fixed.length, 5);
    assert.equal(runtime.paused, true);
    assert.deepEqual(game.updates, [0]);
    assert.equal(game.renders.length, 1);
    runtime.resume();
    runtime.tick(10000);
    assert.equal(game.fixed.length, 5);
    assert.equal(game.renders.at(-1).delta, 0);
    runtime.dispose();
});

test('changing games during input polling never applies elapsed time to the next game', () => {
    const { runtime, events } = createRuntime();
    const game = createGame(), next = createGame();
    runtime.setGame(game);
    runtime.start();
    runtime.tick(0);
    runtime.inputRouter.poll = () => runtime.setGame(next);
    runtime.tick(140);
    assert.equal(next.fixed.length, 0);
    assert.equal(next.renders.length, 0);
    assert.equal(events.length, 0);
    runtime.dispose();
});

test('GameRuntime pause and resume notify the active game once', () => {
    const { runtime } = createRuntime();
    const game = createGame();
    runtime.setGame(game);

    runtime.pause();
    runtime.pause();
    runtime.resume();
    runtime.resume();

    assert.equal(game.pauseCount, 1);
    assert.equal(game.resumeCount, 1);
});

test('GameRuntime keeps requesting frames after a recoverable render error', () => {
    const callbacks = [];
    const originalConsoleError = console.error;
    console.error = () => undefined;

    try {
        const { runtime, events } = createRuntime({
            requestFrame(callback) {
                callbacks.push(callback);
                return callbacks.length;
            },
        });
        const game = createGame();
        game.render = () => {
            throw new Error('temporary WebGL state error');
        };
        runtime.setGame(game);
        runtime.start();

        assert.equal(callbacks.length, 1);
        callbacks[0](1000);

        assert.equal(runtime.running, true);
        assert.equal(callbacks.length, 2);
        assert.equal(events.at(-1).name, 'runtime:error');
        assert.equal(events.at(-1).payload.phase, 'render');
        assert.equal(events.at(-1).payload.recoverable, true);
    } finally {
        console.error = originalConsoleError;
    }
});

test('30 Hz presentation keeps the original 60 Hz simulation and accumulates render delta', () => {
    const { runtime } = createRuntime();
    const game = createGame();
    runtime.setGame(game);
    runtime.setRenderRate(30);
    runtime.step(0);
    for (let frame = 0; frame < 60; frame++) runtime.step(1 / 60);
    assert.equal(game.fixed.length, 60);
    assert.equal(game.renders.length, 31);
    assert.ok(Math.abs(game.renders.slice(1).reduce((sum, render) => sum + render.delta, 0) - 1) < 1e-9);
});

test('bounded early RAF jitter preserves the display cadence without changing simulation or input', () => {
    for (const [hz, cap] of [[60, 60], [120, 60], [60, 30], [90, 30]]) {
        const { runtime, inputCalls, events } = createRuntime();
        const game = createGame();
        runtime.setGame(game);
        runtime.setRenderRate(cap);
        runtime.start();
        for (let i = 0; i <= 10 * hz; i++) {
            const early = i % (2 * hz / cap) === hz / cap;
            runtime.tick(i * 1000 / hz - (early ? 1.5 : 0));
        }
        assert.equal(game.renders.length, 1 + cap * 10, `${hz} Hz at ${cap} FPS`);
        assert.ok(game.renders.slice(1).every(frame => Math.abs(frame.delta - 1 / cap) < .00151));
        assert.equal(game.fixed.length, 600);
        assert.equal(inputCalls.length, 600);
        assert.deepEqual(events, []);
        runtime.dispose();
    }
});

test('early render credit is repaid on faster displays and never lifts the selected cap', () => {
    for (const [hz, cap] of [[61, 60], [120, 60], [144, 60], [121, 30]]) {
        const { runtime } = createRuntime();
        const game = createGame();
        runtime.setGame(game);
        runtime.setRenderRate(cap);
        runtime.start();
        for (let i = 0; i <= hz * 10; i++) runtime.tick(i * 1000 / hz);
        assert.equal(game.renders.length, 1 + cap * 10, `${hz} Hz at ${cap} FPS`);
        assert.equal(game.fixed.length, 600);
        runtime.dispose();
    }
});

test('repaying a simulation stall cannot spend a second presentation slot at 120 Hz', () => {
    const { runtime } = createRuntime({ recoverTransientTime: true });
    const game = createGame();
    runtime.setGame(game);
    runtime.setRenderRate(60);
    runtime.start();
    runtime.tick(0);
    runtime.tick(150);
    runtime.tick(150 + 1000 / 120);
    assert.equal(game.renders.length, 2);
    runtime.tick(150 + 1000 / 60);
    assert.equal(game.renders.length, 3);
    assert.equal(game.fixed.length, 10);
    assert.ok(Math.abs(game.renders.reduce((sum, frame) => sum + frame.delta, 0) - 10 / 60) < 1e-9);
    runtime.dispose();
});

test('a 59.94 Hz clock retains its fractional phase without duplicating repeated callbacks', () => {
    const { runtime } = createRuntime();
    const game = createGame();
    runtime.setGame(game);
    runtime.setRenderRate(60);
    runtime.start();
    for (let i = 0; i <= 3600; i++) {
        const at = i * 1001 / 60 - (i % 2 ? 1.5 : 0);
        runtime.tick(at);
        if (i % 5 === 0) runtime.tick(at);
    }
    assert.equal(game.renders.length, 3601);
    assert.equal(game.fixed.length, 3603);
    runtime.dispose();
});

test('a hidden page cancels the pending frame and starts with zero elapsed time on return', () => {
    const target = Object.assign(new EventTarget(), { hidden: false });
    const callbacks = new Map();
    let frame = 0;
    const { runtime } = createRuntime({
        visibilityTarget: target,
        requestFrame(callback) { callbacks.set(++frame, callback); return frame; },
        cancelFrame(id) { callbacks.delete(id); },
    });
    const runFrame = (timestamp) => {
        const [id, callback] = callbacks.entries().next().value;
        callbacks.delete(id);
        callback(timestamp);
    };
    const game = createGame();
    runtime.setGame(game);
    runtime.start();
    runFrame(0);
    runFrame(1000 / 60);
    assert.equal(game.fixed.length, 1);
    target.hidden = true;
    target.dispatchEvent(new Event('visibilitychange'));
    assert.equal(callbacks.size, 0);
    target.hidden = false;
    target.dispatchEvent(new Event('visibilitychange'));
    target.dispatchEvent(new Event('visibilitychange'));
    assert.equal(callbacks.size, 1);
    runFrame(10000);
    assert.equal(game.fixed.length, 1);
    assert.equal(game.renders.at(-1).delta, 0);
    runtime.dispose();
    assert.equal(callbacks.size, 0);
});

test('lost render surfaces freeze game time until the next clean frame', () => {
    const callbacks = [];
    let available = false;
    const { runtime } = createRuntime({ canRender: () => available, requestFrame(callback) { callbacks.push(callback); return callbacks.length; } });
    const game = createGame();
    runtime.setGame(game);
    runtime.start();
    callbacks[0](100);
    assert.equal(game.renders.length, 0);
    available = true;
    callbacks[1](2100);
    assert.equal(game.fixed.length, 0);
    assert.equal(game.renders.at(-1).delta, 0);
});

test('active game clock pays back 100–166 ms stalls without exceeding five steps or replaying a press', () => {
    const { runtime, inputCalls, events } = createRuntime({ recoverTransientTime: true });
    const game = createGame();
    runtime.setGame(game);
    runtime.start();
    runtime.tick(0);
    let elapsed = 0;
    for (let cycle = 0; cycle < 30; cycle++) {
        for (const ticks of [6, 1, 7, 2, 10, 1, 1, 2]) {
            const previous = game.fixed.length;
            elapsed += ticks;
            runtime.tick(elapsed * 1000 / 60);
            assert.ok(game.fixed.length - previous <= 5);
            assert.equal(inputCalls.slice(previous).filter(call => call.consumePresses).length, 1);
            assert.ok(runtime.deferredSeconds <= 5 / 60);
        }
        assert.equal(game.fixed.length, elapsed);
        assert.ok(runtime.deferredSeconds < 1e-8);
    }
    assert.equal(events.length, 0);
    assert.ok(Math.abs(game.renders.reduce((sum, frame) => sum + frame.delta, 0) - elapsed / 60) < 1e-8);
});

test('sustained overload has bounded debt and accounts for all discarded time once', () => {
    const { runtime, events } = createRuntime({ recoverTransientTime: true });
    const game = createGame();
    runtime.setGame(game);
    for (let i = 0; i < 100; i++) runtime.step(.1);
    assert.equal(game.fixed.length, 500);
    assert.ok(Math.abs(runtime.deferredSeconds - 5 / 60) < 1e-9);
    const dropped = events.reduce((n, event) => n + event.payload.droppedSeconds, 0);
    assert.ok(Math.abs(dropped + runtime.deferredSeconds + game.fixed.length / 60 - 10) < 1e-9);
    runtime.step(0);
    assert.equal(game.fixed.length, 500);
    runtime.step(1 / 60);
    runtime.step(1 / 60);
    assert.equal(game.fixed.length, 507);
    assert.ok(runtime.deferredSeconds < 1e-9);
    runtime.step(.5);
    assert.equal(runtime.deferredSeconds, 0);
    assert.ok(Math.abs(events.at(-1).payload.droppedSeconds - 25 / 60) < 1e-9);
});

test('recovery cannot carry time through pause, game switches, hidden or unavailable surfaces', () => {
    const visibilityTarget = Object.assign(new EventTarget(), { hidden: false });
    let available = true;
    const { runtime } = createRuntime({ recoverTransientTime: true, visibilityTarget,
        canRender: () => available, scheduleIdlePoll: () => 1, cancelIdlePoll: () => {} });
    runtime.setGame(createGame());
    runtime.start();
    for (const reset of [
        () => { runtime.pause(); runtime.resume(); },
        () => runtime.setGame(createGame()),
        () => { visibilityTarget.hidden = true; visibilityTarget.dispatchEvent(new Event('visibilitychange'));
            visibilityTarget.hidden = false; visibilityTarget.dispatchEvent(new Event('visibilitychange')); },
        () => { available = false; runtime.tick(200); available = true; },
        () => { runtime.stop(); runtime.start(); },
    ]) {
        runtime.tick(0);
        runtime.tick(150);
        assert.ok(runtime.deferredSeconds > 0);
        reset();
        assert.equal(runtime.deferredSeconds, 0);
        const before = runtime.currentGame.fixed.length;
        runtime.tick(800);
        runtime.tick(817);
        assert.equal(runtime.currentGame.fixed.length - before, 1);
        runtime.setGame(createGame());
    }
    runtime.dispose();
});
