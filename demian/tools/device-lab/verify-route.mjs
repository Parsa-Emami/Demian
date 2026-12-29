import assert from 'node:assert/strict';
import { evaluateDeviceQaTargets } from '../../resources/js/game/performance/DeviceQaTargets.js';
import { arcadeGames } from './arcade-benchmark.mjs';

export const practiceRoutes = ['open-world', 'dino-run', ...arcadeGames];

export function verifyRoute(run, expectedGame, version) {
    const { report, gameId, samples, errors, cadence } = run;
    assert.ok(practiceRoutes.includes(gameId) && gameId === expectedGame, 'Unexpected Practice route');
    assert.equal(report.metadata.release, 'v' + version);
    assert.deepEqual(errors, []);
    assert.equal(run.profile, 'phone');
    assert.equal(run.renderer, 'software');
    assert.deepEqual(run.viewport, { width: 390, height: 844 });
    assert.equal(run.deviceScaleFactor, 2);
    assert.ok(cadence.callbacksPerSecond > 0 && report.eventToRenderSubmissionMs.count > 0);
    assert.ok(samples.every(s => s.gameId === gameId));
    assert.deepEqual(new Set(samples.map(s => s.character)), new Set(['helia', 'hannaneh']));
    assert.ok(report.targetSegments.length && !report.segmentOverflow, 'Incomplete target history');
    assert.deepEqual(report.frameRates.map(row => row.targetFps), [60]);
    assert.ok(report.targetSegments.every(s => s.context === gameId + ':high' && s.targetFps === 60));
    const intervals = report.targetSegments.reduce((n, s) => n + s.intervals, 0);
    assert.equal(intervals, report.frameIntervalMs.count);
    assert.equal(intervals, report.frameRates[0].frameIntervalMs.count);
    assert.ok(Math.abs(report.activeGameplayMs - report.frameRates[0].activeGameplayMs) < .01);
    const final = samples.at(-1);
    if (gameId === 'dino-run') {
        assert.ok(final.runningSeconds >= 900 && samples.some(s => s.passed > 0), 'Incomplete runner route');
    } else if (gameId === 'open-world') {
        assert.ok(samples.every(s => s.loaded <= s.limit && s.state === 'playing'), 'Invalid world route');
    } else {
        assert.ok(final.playingMs >= 900000 && final.playingMs <= report.activeGameplayMs + .01);
        assert.ok(samples.some(s => s.actions > 0 && s.progress > 0), 'Missing arcade gameplay');
    }
    const result = evaluateDeviceQaTargets(report).checks.sustained60;
    assert.ok(['within-target', 'outside-target'].includes(result.status), 'Incomplete timing evidence');
    return result;
}
