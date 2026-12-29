import test from 'node:test';
import assert from 'node:assert/strict';
import DeviceQaSession from '../../../resources/js/game/performance/DeviceQaSession.js';
import { summarize } from '../../../tools/device-lab/summary.mjs';
import { compareRuns } from '../../../tools/device-lab/compare.mjs';

function recording(ios = false, day = 1) {
    const source = ios ? 'ios-wkwebview' : 'android-adb';
    const startedAt = new Date(Date.UTC(2026, 11, day)).toISOString();
    const native = { source, schema: 1, startedAt,
        samples: Array.from({ length: 63 }, (_, i) => ({
            elapsedMs: 15000 * i, power: 'discharging', batteryPct: 90 - Math.floor(i / 6),
            thermal: ios ? (i === 5 ? 'serious' : 'nominal') : (i === 5 ? 'severe' : 'light'),
            ...ios ? {} : { chargeUAh: 3500000 - i * 1000, batteryC: i === 5 ? 39 : 31 }
        }))
    };
    const windows = Array.from({ length: 15 }, (_, i) => ({
        startOffsetMs: 10000 + 60000 * i, endOffsetMs: 70000 + 60000 * i,
        intervals: 3600, activeMs: 60000, fps: 60, p95Ms: i === 1 ? 24 : 17, p99Ms: 26, maxMs: 28
    }));
    const frameIntervalMs = { count: 54000, p95: 17 };
    const qa = {
        schemaVersion: 1, physicalPhoneVerified: false, evidenceType: 'unverified-browser-session',
        metadata: { startedAt: new Date(Date.parse(startedAt) + 5000).toISOString(), release: 'v3.47.' + day,
            viewport: [390, 844], dpr: 2, settings: { frameRate: '60', quality: 'high' }, userAgent: 'private-UA' },
        elapsedMs: 925000, activeGameplayMs: 900000, frameIntervalMs,
        targetSegments: [{ context: 'open-world:high' }], firstPlayableFrames: [{ gameId: 'open-world' }],
        markers: [], markerOverflow: 0, segmentOverflow: 0, launchOverflow: 0,
        frameRates: [{ targetFps: 60, activeGameplayMs: 900000, frameIntervalMs, pacing: { windows, overflow: 0 } }]
    };
    if (ios) native.qa = qa;
    return { native, qa, conditions: { device: 'private-A', scenario: 'private-route', ambientC: 22 } };
}

test('Android windows align to gameplay after launch, count boundary samples once and exclude menus', () => {
    const { native, qa } = recording();
    native.samples.at(-1).thermal = 'critical';
    const result = summarize(native, qa);
    assert.equal(result.worstThermal, 'critical');
    const { status, windows } = result.windowTimeline;
    assert.equal(status, 'aligned');
    assert.equal(windows.length, 15);
    assert.equal(windows.reduce((n, w) => n + w.sampleCount, 0), 61);
    assert.equal(windows[0].sampleCount, 4);
    assert.equal(windows[0].observedMs, 45000);
    assert.equal(windows[0].worstThermal, 'light');
    assert.equal(windows[0].batteryDropPoints, null);
    assert.equal(windows[0].chargeDropMah, 3);
    assert.equal(windows[0].maxBatteryC, 31);
    assert.equal(windows[1].minute, 2);
    assert.equal(windows[1].startOffsetMs, 70000);
    assert.equal(windows[1].pacingStatus, 'outside-target');
    assert.equal(windows[1].worstThermal, 'severe');
    assert.equal(windows[1].maxBatteryC, 39);
    assert.equal(windows[1].batteryDropPoints, 1);
    assert.equal(windows.at(-1).coverage, 'observed');
    assert.equal(windows.at(-1).sampleCount, 5);
    assert.equal(windows.at(-1).pacingStatus, 'within-target');
    assert.equal(windows.at(-1).worstThermal, 'light');
    assert.equal(result.physicalPhoneVerified, false);
});

test('iPhone paired summaries link OS pressure without claiming battery temperature or exposing identifiers', () => {
    const a = recording(true), b = recording(true, 2);
    const { windows } = summarize(a.native).windowTimeline;
    assert.equal(windows[1].worstThermal, 'serious');
    assert.equal(windows[1].maxBatteryC, null);
    assert.equal(windows[1].chargeDropMah, null);
    assert.equal(windows[1].batteryDropPoints, 1);
    const result = compareRuns(a, b);
    assert.deepEqual(result.baseline.windowTimeline.windows, windows);
    assert.equal(result.candidate.windowTimeline.status, 'aligned');
    assert.equal(result.productionCertified, false);
    assert.doesNotMatch(JSON.stringify(result), /private/);
});

test('a sparse final tail never borrows OS readings or a passing result from another window', () => {
    const { native, qa } = recording();
    const rate = qa.frameRates[0];
    qa.activeGameplayMs += 2000;
    rate.activeGameplayMs += 2000;
    qa.frameIntervalMs.count += 120;
    rate.pacing.windows.push({ intervals: 120, fps: 60, p95Ms: 17, p99Ms: 19, maxMs: 25,
        activeMs: 2000, startOffsetMs: 910000, endOffsetMs: 912000 });
    const tail = summarize(native, qa).windowTimeline.windows.at(-1);
    assert.equal(tail.sampleCount, 1);
    assert.equal(tail.coverage, 'insufficient-data');
    assert.equal(tail.pacingStatus, 'insufficient-data');
    for (const key of ['chargeDropMah', 'batteryDropPoints', 'worstThermal', 'maxBatteryC']) assert.equal(tail[key], null);
});

test('legacy records remain comparable without invented offsets, corrupt timing cannot be paired', () => {
    const a = recording(), b = recording(false, 2);
    for (const row of a.qa.frameRates[0].pacing.windows) {
        delete row.startOffsetMs;
        delete row.endOffsetMs;
    }
    assert.deepEqual(compareRuns(a, b).baseline.windowTimeline,
        { status: 'unavailable', reason: 'missing-offsets', windows: [] });
    for (const change of [
        rows => { delete rows[3].startOffsetMs; },
        rows => { rows[2].endOffsetMs = 'invalid'; },
        rows => { rows[1].startOffsetMs++; rows[1].endOffsetMs++; },
        rows => { rows[1].startOffsetMs--; },
        rows => { rows.forEach(row => { row.startOffsetMs -= 10001; row.endOffsetMs -= 10001; }); },
        rows => { rows.forEach(row => { row.startOffsetMs += 15001; row.endOffsetMs += 15001; }); }
    ]) {
        const run = structuredClone(b);
        change(run.qa.frameRates[0].pacing.windows);
        assert.equal(summarize(run.native, run.qa).windowTimeline.reason, 'invalid-offsets');
        assert.throws(() => compareRuns(a, run), undefined, change.toString());
    }
});

test('interruptions, sparse coverage, quality changes and ambiguous session histories suppress alignment', () => {
    for (const change of [
        ({ qa }) => qa.markers.push({ label: 'background' }),
        ({ qa }) => qa.markers.push({ label: 'viewport' }),
        ({ qa }) => qa.markers.push({ label: 'settings' }),
        ({ qa }) => { qa.launchOverflow++; },
        ({ qa }) => { qa.frameRates[0].targetFps = 30; },
        ({ qa }) => qa.targetSegments.push({ context: 'open-world:high' }),
        ({ qa }) => qa.firstPlayableFrames.push({ gameId: 'open-world' }),
        ({ native }) => native.samples.splice(6, 2),
        ({ native }) => { native.samples[2].power = 'external'; },
        ({ native }) => { native.samples[2].interrupted = true; }
    ]) {
        const run = recording();
        change(run);
        const result = summarize(run.native, run.qa);
        assert.equal(result.windowTimeline.status, 'unavailable', change.toString());
        assert.deepEqual(result.windowTimeline.windows, []);
    }
});

test('partial or inconsistent sensor series never become per-minute measurements', () => {
    const { native, qa } = recording();
    native.samples[3].thermal = null;
    native.samples[3].batteryC = null;
    native.samples[3].chargeUAh = null;
    native.samples[6].batteryPct = 99;
    const { windows } = summarize(native, qa).windowTimeline;
    assert.equal(windows[0].worstThermal, null);
    assert.equal(windows[0].maxBatteryC, null);
    assert.equal(windows[1].maxBatteryC, 39);
    assert.ok(windows.every(w => w.chargeDropMah === null && w.batteryDropPoints === null));
    native.startedAt = qa.metadata.startedAt = '2026-02-31T00:00:00Z';
    assert.throws(() => summarize(native, qa), /UTC/);
});

test('measured frame offsets survive export and align with a separate OS clock', () => {
    const { native, qa } = recording();
    const origin = 3221.25;
    let now = origin;
    const session = new DeviceQaSession({ now: () => now });
    session.start(qa.metadata);
    for (let n = 0; n <= 54000; n++) {
        now = origin + 10000 + n * 1000 / 60;
        session.frame(now, 60, 'open-world:high');
        session.sampleFrameWork(n < 3600 ? 3 : 4);
    }
    const report = summarize(native, JSON.parse(JSON.stringify(session.stop())));
    assert.equal(report.windowTimeline.status, 'aligned');
    assert.equal(report.windowTimeline.windows[0].startOffsetMs, 10000);
    assert.equal(report.windowTimeline.windows[1].worstThermal, 'severe');
    assert.equal(report.frameRates[0].pacing.windows[1].precedingWorkP95Ms, 4);
    assert.equal(report.windowTimeline.windows.at(-1).endOffsetMs, 910000);
    assert.equal(report.sustained60.status, 'within-target');
});
