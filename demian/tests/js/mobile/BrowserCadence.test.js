import test from 'node:test';
import assert from 'node:assert/strict';
import { observeBrowserCadence } from '../../../tools/device-lab/browser-cadence.mjs';

function simulation() {
    const rendererService = { presentedFrames: 145 };
    let next, token = 0;
    const probe = observeBrowserCadence({
        demianGameApplication: { rendererService },
        requestAnimationFrame(fn) { next = fn; return ++token; },
        cancelAnimationFrame(id) { assert.equal(id, token); next = null; },
    });
    const step = (time, count) => {
        rendererService.presentedFrames += count;
        next(time);
    };
    return { probe, step, pending: () => next };
}

test('the browser observer counts callback gaps and submissions separately across slow and empty callbacks', () => {
    const { probe, step, pending } = simulation();
    assert.equal(probe.snapshot().callbacksPerSecond, null);
    step(100, 8);
    step(120, 1);
    step(154, 0);
    const mid = probe.snapshot();
    step(200, 1);
    assert.equal(mid.submitted, 1);
    assert.equal(mid.over20, 1);
    assert.equal(mid.over34, 0);
    const result = probe.stop();
    assert.deepEqual(result, { elapsedMs: 100, intervals: 3, submitted: 2, empty: 1,
        over20: 2, over34: 1, longestMs: 46, callbacksPerSecond: 30 });
    assert.equal(pending(), null);
    assert.deepEqual(probe.stop(), result);
});

test('a single callback has no measured interval and consecutive presentations are counted independently', () => {
    const { probe, step } = simulation();
    step(0, 1);
    assert.equal(probe.snapshot().callbacksPerSecond, null);
    step(10, 2);
    const value = probe.stop();
    assert.equal(value.intervals, 1);
    assert.equal(value.submitted, 2);
    assert.equal(value.empty, 0);
});
