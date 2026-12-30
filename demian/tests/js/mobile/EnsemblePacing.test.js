import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import DeviceQaSession from '../../../resources/js/game/performance/DeviceQaSession.js';
import { practiceRoutes } from '../../../tools/device-lab/verify-route.mjs';
import { observeDisplay } from '../../../tools/device-lab/ensemble-display.mjs';
import { roster, scoreLook, summarize } from '../../../tools/device-lab/ensemble-report.mjs';

const build = { sourceCommit: 'a'.repeat(40), version: '1.0.0', releaseId: 'b'.repeat(16) };

function trial(game, look, fps = 60) {
    const session = new DeviceQaSession({ now: () => 0 });
    session.start({ release: 'v' + build.version, sourceCommit: build.sourceCommit, viewport: [390, 844],
        dpr: 2, settings: { quality: 'high', finish: 'cinema', frameRate: '60' }, activeRounds: true });
    const rig = look === 'hannaneh' ? 'hannaneh' : 'helia';
    session.input(0, 0);
    session.launch({ gameId: game, sequence: 1, durationMs: 42 }, rig);
    for (let i = 0; i <= 30 * fps; i++) {
        session.frame(i * 1000 / fps, 60, game + ':high', rig);
        session.sampleFrameWork(3);
    }
    const report = session.stop();
    const count = report.frameIntervalMs.count;
    const samples = [0, 30000].map(activeMs => ({ game, look, rig, character: rig, state: 'playing', activeMs,
        actions: 5, progress: 2, runningSeconds: activeMs / 1000, passed: 1, draws: 12, round: 1, loaded: 4, limit: 8 }));
    const changes = [{ quality: 'high', level: 3, explicit: false, adaptive: true,
        width: 780, height: 1688, pixelRatio: 2, tier: 'high', frame: 1, atMs: 20, look }];
    return { game, look, build, report, samples, errors: [], renderer: 'software', pinHigh: false,
        cadence: { callbacksPerSecond: fps, intervals: count, submitted: count },
        pixels: { width: 780, height: 1688, sampledColors: 1000, contextLost: false },
        display: { changes, count, observed: count } };
}

test('each scheduled game covers the full roster with short and sustained criteria kept separate', () => {
    const workflow = readFileSync(new URL('../../../../.github/workflows/practice-ensemble.yml', import.meta.url), 'utf8');
    assert.deepEqual(workflow.match(/game: \[([^\]]+)\]/)[1].split(', '), practiceRoutes);
    assert.equal(new Set(roster).size, 29);
    const rows = practiceRoutes.flatMap(game => roster.map(look =>
        scoreLook(trial(game, look, look === 'mojtaba' ? 30 : 60), game, look, build)));
    assert.ok(rows.every(r => r.sustained15min === 'insufficient-data'));
    const result = summarize(rows, practiceRoutes, roster, build);
    assert.equal(result.expected, 232);
    assert.equal(result.outside, 8);
    assert.equal(result.passed, 224);
    assert.equal(result.missing, 0);
    assert.throws(() => summarize(rows.slice(1), practiceRoutes, roster, build));
    const partial = summarize([{ game: 'open-world', look: 'helia', status: 'incomplete', error: 'failed' }],
        ['open-world'], ['helia'], build);
    assert.equal(partial.missing, 1);
    assert.equal(partial.mean, null);
});

test('substituted looks, partial timing, a blank screen or reduced settings are invalid evidence', () => {
    const check = r => scoreLook(r, 'boss-arena', 'mojtaba', build);
    const baseline = trial('boss-arena', 'mojtaba');
    for (const change of [
        r => r.samples[0].look = 'helia', r => r.samples[1].draws = 0, r => r.samples[1].activeMs--,
        r => r.report.frameRates[0].pacing.windows.pop(), r => r.report.targetSegments[0].character = 'mixed',
        r => r.report.firstPlayableFrames[0].gameId = 'open-world', r => r.report.metadata.settings.finish = 'classic',
        r => r.report.eventToRenderSubmissionMs.count = 0, r => r.errors.push('page error'),
        r => r.display.count--, r => r.display.changes[0].quality = 'balanced', r => r.pinHigh = true,
        r => r.pixels.sampledColors = 1, r => r.pixels.contextLost = true,
    ]) {
        const candidate = structuredClone(baseline);
        change(candidate);
        assert.throws(() => check(candidate));
    }
});

test('active-frame sampling preserves density transitions independently of the quality name', () => {
    let tick;
    const mock = { requestAnimationFrame(fn) { tick = fn; }, cancelAnimationFrame() {} };
    const session = { frames: { count: 0 }, activeMs: 0 };
    const renderer = { pixelRatio: 2, logicalWidth: 780, logicalHeight: 1688, canvas: { width: 780, height: 1688 } };
    const quality = { adaptiveDensity: true, profile: { quality: 'high', maxPixelRatio: 2 }, level: 3 };
    mock.demianGameApplication = { rendererService: renderer, renderQuality: quality, deviceQa: { session },
        performanceProfile: { tier: 'high' }, settings: { qualityExplicit: false } };
    mock.demianPreview = { look: 'helia' };
    const probe = observeDisplay(mock);
    tick();
    session.frames.count++;
    tick();
    tick();
    quality.level = 1;
    renderer.pixelRatio = quality.profile.maxPixelRatio = 1;
    renderer.logicalWidth = 390;
    renderer.logicalHeight = 844;
    session.frames.count++;
    const captured = probe.stop();
    assert.equal(captured.observed, 2);
    assert.deepEqual(captured.changes.map(c => [c.level, c.width, c.height, c.pixelRatio]), [[3,780,1688,2], [1,390,844,1]]);
});
