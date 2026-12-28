import test from 'node:test';
import assert from 'node:assert/strict';
import DeviceQaSession from '../../../resources/js/game/performance/DeviceQaSession.js';
import { evaluateDeviceQaTargets as assess } from '../../../resources/js/game/performance/DeviceQaTargets.js';

test('adaptive 30 and 60 Hz runs never borrow each other’s samples, even across a pause', () => {
    const qa = new DeviceQaSession();
    qa.start();
    for (let i = 0; i <= 30; i++) qa.frame(i * 16, 60);
    qa.boundary('background');
    for (let i = 0; i <= 90; i++) qa.frame(10000 + i * 34, 30);
    const report = qa.stop();
    const { checks } = assess(report);
    assert.equal(report.frameIntervalMs.p95, 34);
    assert.equal(checks.frameP95.observedMs, 16);
    assert.equal(checks.frameP95At30.observedMs, 34);
    assert.equal(checks.averageFps60.observedFps, 62.5);
    assert.equal(report.activeGameplayMs, 480 + 3060);
    assert.equal(assess({ ...report, frameRates: undefined }).checks.frameP95.status, 'insufficient-data');
    assert.equal(checks.fifteenMinutes.status, 'insufficient-data');
});

test('missing samples, sparse 60 Hz runs and unavailable heap readings cannot pass', () => {
    const qa = new DeviceQaSession();
    qa.start();
    for (let i = 0; i < 80; i++) qa.frame(i * 45, 30);
    for (let i = 0; i < 4; i++) qa.frame(5000 + i * 16, 60);
    qa.sampleMemory(5000);
    const report = qa.stop();
    const { checks } = assess(report);
    assert.equal(checks.frameP95At30.status, 'above-target');
    assert.equal(checks.averageFps60.status, 'insufficient-data');
    assert.equal(checks.heapGrowth.status, 'unsupported');
    report.frameRates[0].frameIntervalMs.p95 = null;
    assert.equal(assess(report).checks.frameP95At30.status, 'insufficient-data');
    assert.equal(assess(null).physicalPhoneVerified, false);
});

test('bounded launch and rate evidence survives marker overflow and resets on a new recording', () => {
    const qa = new DeviceQaSession();
    qa.start();
    for (let i = 0; i < 110; i++) {
        qa.boundary('menu');
        qa.launch({ gameId: 'dino-run', sequence: i, durationMs: 200 + i }, 'hannaneh');
        qa.frame(i * 4000, 60);
        qa.frame(i * 4000 + 25, 60);
    }
    const report = qa.stop();
    assert.equal(report.firstPlayableFrames.length, 64);
    assert.equal(report.launchOverflow, 46);
    assert.equal(report.segmentOverflow, 10);
    assert.equal(report.frameRates[0].frameIntervalMs.count, 110);
    assert.equal(assess(report).checks.frameP95.status, 'above-target');
    qa.start();
    assert.deepEqual(qa.report().frameRates, []);
    assert.deepEqual(qa.stop().firstPlayableFrames, []);
});
