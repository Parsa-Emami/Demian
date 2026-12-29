import test from 'node:test';
import assert from 'node:assert/strict';
import DeviceQaSession from '../../../resources/js/game/performance/DeviceQaSession.js';
import { evaluateDeviceQaTargets } from '../../../resources/js/game/performance/DeviceQaTargets.js';

function session() {
    const qa = new DeviceQaSession({ now: () => 5000 });
    qa.start();
    return qa;
}

test('minute boundaries retain real offsets, including startup and a long final submission', () => {
    const qa = session();
    for (let n = 0; n <= 2999; n++) qa.frame(7000 + n * 20);
    qa.frame(67004);
    qa.frame(67021);
    const [full, tail] = qa.report().frameRates[0].pacing.windows;
    assert.deepEqual([full.startOffsetMs, full.endOffsetMs, full.activeMs], [2000, 62004, 60004]);
    assert.deepEqual([tail.startOffsetMs, tail.endOffsetMs, tail.activeMs], [62004, 62021, 17]);
    assert.equal(full.precedingWorkP95Ms, null);
    assert.equal(full.workIntervals, 0);
    assert.equal(tail.slowestOffsetMs, 62021);
    assert.equal(full.slowestOffsetMs, 62004);
});

test('a stalled frame can be examined next to measured work without assigning the stall to CPU', () => {
    const qa = session();
    qa.sampleFrameWork(300);
    qa.frame(5010);
    qa.sampleFrameWork(2);
    qa.sampleFrameWork(4);
    qa.frame(5027);
    qa.sampleFrameWork(NaN);
    qa.sampleFrameWork(-1);
    qa.sampleFrameWork(3);
    qa.frame(5126);
    qa.sampleFrameWork(99);
    const report = qa.stop();
    const row = report.frameRates[0].pacing.windows[0];
    assert.equal(row.workIntervals, 2);
    assert.equal(row.precedingWorkP95Ms, 6);
    assert.equal(row.slowestPrecedingWorkMs, 3);
    assert.equal(row.slowestOffsetMs, 126);
    assert.equal(row.maxMs, 99);
    assert.equal(report.frameCpuWorkMs.count, 5);
    assert.equal(report.frameCpuWorkMs.max, 300);
});

test('session, lifecycle, quality and rate boundaries never transfer work to another interval', () => {
    const qa = session();
    qa.frame(5000, 60, 'open-world:high');
    qa.frame(5020, 60, 'open-world:high');
    qa.sampleFrameWork(65);
    qa.boundary('background');
    qa.sampleFrameWork(130);
    qa.frame(6000, 60, 'open-world:high');
    qa.sampleFrameWork(2);
    qa.frame(6020, 60, 'open-world:high');
    qa.sampleFrameWork(400);
    qa.frame(6100, 60, 'open-world:low');
    qa.sampleFrameWork(4);
    qa.frame(6117, 60, 'open-world:low');
    qa.sampleFrameWork(600);
    qa.frame(6200, 30, 'open-world:low');
    qa.frame(6234, 30, 'open-world:low');
    const [high, low] = qa.stop().frameRates.map(rate => rate.pacing.windows[0]);
    assert.deepEqual([high.activeMs, high.startOffsetMs, high.endOffsetMs, high.precedingWorkP95Ms], [57, 0, 1117, 4]);
    assert.deepEqual([low.activeMs, low.startOffsetMs, low.endOffsetMs, low.workIntervals], [34, 1200, 1234, 0]);
    assert.equal(low.slowestPrecedingWorkMs, null);
    qa.start();
    qa.frame(5000);
    qa.frame(5017);
    assert.equal(qa.report().frameRates[0].pacing.windows[0].workIntervals, 0);
});

test('per-minute diagnostics neither borrow across minutes nor change an otherwise passing run', () => {
    const qa = session();
    for (let n = 0; n <= 15 * 3750; n++) {
        qa.frame(5072 + n * 16);
        qa.sampleFrameWork(n < 3750 ? 10 : 3);
    }
    const report = qa.stop();
    assert.equal(evaluateDeviceQaTargets(report).checks.sustained60.status, 'within-target');
    const { windows } = report.frameRates[0].pacing;
    assert.equal(windows[0].precedingWorkP95Ms, 10);
    assert.equal(windows[1].precedingWorkP95Ms, 3);
    assert.equal(windows[14].endOffsetMs, 900072);
    assert.ok(windows.every(w => w.intervals === w.workIntervals && w.intervals === 3750));
    windows[0].slowestOffsetMs = -1;
    assert.equal(qa.report().frameRates[0].pacing.windows[0].slowestOffsetMs, 88);
});
