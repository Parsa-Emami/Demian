import test from 'node:test';
import assert from 'node:assert/strict';
import DeviceQaSession from '../../../resources/js/game/performance/DeviceQaSession.js';
import { deviceMatrix } from '../../../tools/device-lab/matrix.mjs';

const build = { version: '3.48.1', releaseStatus: 'built', sourceCommit: 'a'.repeat(40) };

function sample({ platform, game, character }, index) {
    const ios = platform === 'ios';
    const startedAt = new Date(Date.UTC(2026, 11, 1, index)).toISOString();
    const native = { source: ios ? 'ios-wkwebview' : 'android-adb', schema: 1, startedAt,
        samples: Array.from({ length: 61 }, (_, i) => ({
            elapsedMs: i * 15000, power: 'discharging', batteryPct: 90 - Math.floor(i / 20),
            thermal: ios ? 'nominal' : 'light', ...ios ? {} : { batteryC: 31, chargeUAh: 3200000 - i * 800 }
        })) };
    const windows = Array.from({ length: 15 }, (_, i) => ({
        startOffsetMs: i * 60000, endOffsetMs: (i + 1) * 60000, activeMs: 60000, intervals: 3600,
        fps: 60, p95Ms: 17, p99Ms: 18, maxMs: 20
    }));
    const frameIntervalMs = { count: 54000, p95: 17, p99: 18 };
    const qa = { schemaVersion: 1, evidenceType: 'unverified-browser-session', physicalPhoneVerified: false,
        metadata: { release: 'v' + build.version, sourceCommit: build.sourceCommit, startedAt, userAgent: 'private-agent',
            settings: { quality: 'high', frameRate: '60' }, viewport: [390, 844], dpr: 2 },
        activeGameplayMs: 900000, elapsedMs: 900000, frameIntervalMs,
        targetSegments: [{ targetFps: 60, context: game + ':high', character, activeMs: 900000, intervals: 54000 }],
        firstPlayableFrames: [], markerOverflow: 0, segmentOverflow: 0, launchOverflow: 0, markers: [],
        frameRates: [{ targetFps: 60, frameIntervalMs, activeGameplayMs: 900000, pacing: { windows, overflow: 0 } }],
        eventToRenderSubmissionMs: { count: 50 } };
    if (ios) native.qa = qa;
    return { native, qa, conditions: { device: 'private-phone', scenario: 'private-route', ambientC: 23 } };
}

test('a change of character makes the segment mixed without resetting the gameplay clock', () => {
    const session = new DeviceQaSession({ now: () => 0 });
    session.start();
    session.frame(0, 60, 'open-world:high', 'helia');
    session.frame(16, 60, 'open-world:high', 'helia');
    assert.equal(session.report().targetSegments[0].character, 'helia');
    session.frame(32, 60, 'open-world:high', 'hannaneh');
    session.frame(48, 60, 'open-world:high', 'helia');
    assert.equal(session.report().targetSegments[0].character, 'mixed');
    assert.equal(session.report().activeGameplayMs, 48);
});

test('32 independent measurements cover both phones and both characters without exposing private labels', () => {
    const data = deviceMatrix(build, sample);
    assert.equal(data.readyForReview, true);
    assert.equal(data.measured, 32);
    assert.equal(data.rows[0].worstFps, 60);
    assert.equal(data.rows.at(-1).maxBatteryC, null);
    assert.equal(data.physicalPhoneVerified, false);
    assert.equal(data.productionCertified, false);
    assert.doesNotMatch(JSON.stringify(data), /private-|2026-12/);
});

test('a folder cannot substitute for measurements on the right build, phone, route and actor', () => {
    const data = deviceMatrix(build, (slot, i) => {
        if (i === 0) return null;
        if (i === 1) throw Error('private-error');
        const row = sample(slot, i);
        if (i === 2) row.qa.metadata.sourceCommit = 'b'.repeat(40);
        if (i === 3) row.qa.targetSegments[0].character = 'mixed';
        if (i === 4) row.qa.targetSegments[0].context = 'open-world:high';
        if (i === 5) row.qa.eventToRenderSubmissionMs.count = 0;
        if (i === 6) row.native.samples[10].power = 'external';
        if (i === 7) row.native.samples[10].thermal = 'severe';
        if (i === 8) Object.assign(row.qa.frameRates[0].pacing.windows[1], { p95Ms: 21, p99Ms: 25, maxMs: 26 });
        if (i === 9) row.qa.metadata.release = 'v3.47.1';
        if (i === 10) row.native.samples.forEach(s => { s.batteryPct = 90; delete s.chargeUAh; });
        if (i === 11) return sample({ ...slot, platform: 'ios' }, i);
        return row;
    });
    assert.equal(data.readyForReview, false);
    assert.deepEqual(data.rows.slice(0, 12).map(row => row.status), ['missing', 'invalid', 'wrong-build',
        'wrong-route', 'wrong-route', 'no-input', 'invalid', 'thermal-pressure', 'outside-target',
        'wrong-build', 'energy-unresolved', 'wrong-platform']);
    assert.deepEqual(data.rows[8].failedMinutes, [2]);
    assert.doesNotMatch(JSON.stringify(data), /private-/);
});

test('overlapping captures on one phone are rejected symmetrically and zero data stays pending', () => {
    const data = deviceMatrix(build, (slot, i) => i <= 1 ? sample(slot, 0) : null);
    assert.equal(data.rows[0].status, 'overlap');
    assert.equal(data.rows[1].status, 'overlap');
    assert.equal(data.measured, 0);
    assert.equal(data.readyForReview, false);
    assert.throws(() => deviceMatrix({ ...build, sourceCommit: '' }, sample), /build/);
});
