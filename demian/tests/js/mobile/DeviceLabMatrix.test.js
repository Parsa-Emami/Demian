import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import DeviceQaController, { fieldRoundActive } from '../../../resources/js/game/performance/DeviceQaController.js';
import DeviceQaSession from '../../../resources/js/game/performance/DeviceQaSession.js';
import { deviceMatrix } from '../../../tools/device-lab/matrix.mjs';
import { summarize } from '../../../tools/device-lab/summary.mjs';
import { inspect } from '../../../tools/device-lab/compare.mjs';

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
        metadata: { activeRounds: true, release: 'v' + build.version, sourceCommit: build.sourceCommit, startedAt, userAgent: 'private-agent',
            settings: { quality: 'high', frameRate: '60' }, viewport: [390, 844], dpr: 2 },
        activeGameplayMs: 900000, elapsedMs: 900000, frameIntervalMs,
        targetSegments: [{ targetFps: 60, context: game + ':high', character, activeMs: 900000, intervals: 54000,
            startOffsetMs: 0, endOffsetMs: 900000, inputSamples: 50 }],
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

test('field gates omit prompts, tutorials and maps and include tile animations during a turn', () => {
    const running = { model: { status: 'running' } };
    for (const id of ['after-hours', 'cafe-rush', 'dino-run']) {
        assert.equal(fieldRoundActive(id, running), true);
        assert.equal(fieldRoundActive(id, { model: { status: 'ready' } }), false);
    }
    assert.equal(fieldRoundActive('dino-run', { ...running, lessonStep: 'jump' }), false);
    const board = { model: { status: 'playing' }, ui: { blocked: true, dialog: { open: false } } };
    for (const id of ['coffee-crash', 'cafe-critters']) {
        assert.equal(fieldRoundActive(id, board), true);
        assert.equal(fieldRoundActive(id, { ...board, ui: { dialog: { open: true } } }), false);
    }
    assert.equal(fieldRoundActive('boss-arena', { ...board, running: true }), true);
    assert.equal(fieldRoundActive('boss-arena', { ...board, running: true, objectives: { mode: 'tutorial' } }), false);
    assert.equal(fieldRoundActive('open-world', { firstFrameRendered: true }), true);
    assert.equal(fieldRoundActive('open-world', { firstFrameRendered: true, mapOpen: true }), false);
    assert.equal(fieldRoundActive('cafe-drift', { model: { tick: 0 } }), false);
    assert.equal(fieldRoundActive('cafe-drift', { model: { tick: 9, done: false } }), true);
});

test('manual field capture only counts in-round submissions and touches and keeps legacy timing intact', () => {
    for (const activeRounds of [true, false]) {
        const game = { model: { status: 'ready' } };
        const controller = new DeviceQaController({ root: { dataset: { renderFps: '60', renderQuality: 'high' } },
            activeGameId: 'cafe-rush', activeGame: game, characterVisuals: { activeSlug: 'helia' } });
        controller.isPlaying = () => true;
        controller.panel = { contains: () => false };
        let elapsed = 0;
        controller.session = new DeviceQaSession({ now: () => elapsed });
        controller.session.start({ activeRounds });
        controller.visits.start('test');
        const touch = () => controller.onInput({ type: 'pointerdown', pointerType: 'touch', isTrusted: true,
            pointerId: 1, timeStamp: 0 });
        const frame = timestamp => controller.rendered(elapsed = timestamp);
        frame(0);
        touch();
        frame(100);
        game.model.status = 'running';
        frame(120);
        touch();
        frame(137);
        assert.equal(controller.session.activeMs, activeRounds ? 17 : 137);
        game.model.status = 'finished';
        frame(154);
        game.model = { status: 'running' };
        frame(1000);
        touch();
        frame(1017);
        const report = controller.session.stop();
        assert.equal(report.activeGameplayMs, activeRounds ? 34 : 1017);
        assert.equal(report.targetSegments.length, activeRounds ? 2 : 1);
        if (activeRounds) assert.deepEqual(report.targetSegments.map(s => [s.startOffsetMs, s.endOffsetMs, s.inputSamples]),
            [[120, 137, 1], [1000, 1017, 1]]);
    }
});

function twoRounds(slot, index) {
    const row = sample(slot, index);
    let elapsed = 0;
    const session = new DeviceQaSession({ now: () => elapsed });
    session.start(row.qa.metadata);
    for (const start of [0, 465000]) {
        elapsed = start;
        session.boundary('session:playing:' + slot.game);
        session.launch({ gameId: slot.game, durationMs: 20, sequence: start }, slot.character);
        session.input(start);
        for (let i = 0; i <= 27000; i++) {
            elapsed = start + Math.round(i * 1000 / 60);
            session.frame(elapsed, 60, slot.game + ':high', slot.character);
        }
    }
    const rows = row.native.samples;
    rows.push({ ...rows.at(-1), elapsedMs: elapsed });
    rows.splice(31, 0, { ...rows[30], elapsedMs: 457500, thermal: slot.platform === 'ios' ? 'fair' : 'moderate' });
    if (slot.platform === 'ios') {
        const source = readFileSync(new URL('../../../tools/device-lab/ios/DemianLab.swift', import.meta.url), 'utf8');
        const script = [...source.matchAll(/web\.evaluateJavaScript\("""([\s\S]*?)"""/g)][1][1];
        const panel = { querySelector: () => ({ click: () => session.stop() }) };
        const window = { demianGameApplication: { deviceQa: { session, panel } } };
        row.native.qa = row.qa = JSON.parse(JSON.stringify(runInNewContext(script, { window })));
    } else row.qa = session.stop();
    return row;
}

test('split active minutes retain real clocks on Android and the iOS bridge and omit idle samples', () => {
    const data = deviceMatrix(build, (slot, i) => {
        if (i !== 0 && i !== 16) return null;
        const row = twoRounds(slot, i);
        const report = summarize(row.native, row.qa);
        assert.equal(report.windowTimeline.status, 'segmented');
        assert.equal(report.activeMs, 900000);
        assert.equal(report.observedMs, 915000);
        const minute = report.windowTimeline.windows[7];
        assert.deepEqual(minute.activeSpans, [{ startOffsetMs: 420000, endOffsetMs: 450000 },
            { startOffsetMs: 465000, endOffsetMs: 495000 }]);
        assert.equal(minute.sampleCount, 5);
        assert.equal(minute.observedMs, null);
        assert.equal(minute.batteryDropPoints, null);
        assert.equal(minute.chargeDropMah, null);
        assert.equal(minute.worstThermal, slot.platform === 'ios' ? 'nominal' : 'light');
        assert.throws(() => inspect(row), /interrupted/);
        return row;
    });
    assert.equal(data.passed, 2);
    assert.equal(data.rows[16].segments, 2);
    assert.equal(data.rows[0].outsideGameplayMs, 15000);
});

test('a later round cannot hide an actor switch, missing input, overlapping offsets or compressed wall time', () => {
    const data = deviceMatrix(build, (slot, i) => {
        if (i > 6) return null;
        const row = twoRounds(slot, i);
        const second = row.qa.targetSegments[1];
        if (i === 0) second.character = 'mixed';
        if (i === 1) second.inputSamples = 0;
        if (i === 2) second.startOffsetMs = 449000;
        if (i === 3) row.qa.frameRates[0].pacing.windows[7].endOffsetMs -= 15000;
        if (i === 4) delete row.qa.metadata.activeRounds;
        if (i === 5) second.intervals -= 1;
        if (i === 6) second.endOffsetMs = 900000;
        return row;
    });
    assert.deepEqual(data.rows.slice(0, 7).map(row => row.status),
        ['wrong-route', 'no-input', 'invalid', 'invalid', 'wrong-route', 'invalid', 'invalid']);
});
