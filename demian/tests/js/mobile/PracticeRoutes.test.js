import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import DeviceQaSession from '../../../resources/js/game/performance/DeviceQaSession.js';
import { practiceRoutes, verifyRoute } from '../../../tools/device-lab/verify-route.mjs';

function fixture(gameId, slow = false) {
    const qa = new DeviceQaSession({ now: () => 0 });
    qa.start({ release: 'v1.0.0' });
    qa.input(0, 0);
    for (let i = 0; i <= 54000; i++) qa.frame(i * 1000 / 60 + (slow && i > 8000 ? 3000 : 0), 60, gameId + ':high');
    const samples = ['helia', 'hannaneh'].map(character => ({
        character, gameId, actions: 8, progress: 2, playingMs: 900000, passed: 1, runningSeconds: 900,
        loaded: 4, limit: 8, state: 'playing',
    }));
    return { report: qa.stop(), gameId, samples, errors: [], cadence: { callbacksPerSecond: 60 },
        profile: 'phone', renderer: 'software', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
}

test('each Practice route is scheduled independently and checked from raw windows', () => {
    const workflow = readFileSync(new URL('../../../../.github/workflows/device-lab-browser.yml', import.meta.url), 'utf8');
    const routes = workflow.match(/game: \[([^\]]+)\]/)[1].split(', ');
    assert.equal(new Set(routes).size, 8);
    assert.deepEqual(routes, practiceRoutes);
    for (const id of routes) assert.equal(verifyRoute(fixture(id), id, '1.0.0').status, 'within-target');
    const run = fixture('cafe-drift', true);
    run.targets = { checks: { sustained60: { status: 'within-target' } } };
    assert.deepEqual(verifyRoute(run, 'cafe-drift', '1.0.0').failedMinutes, [3]);
});

test('no partial duration, substituted route, missing subject, idle board or mixed quality can pass', () => {
    const baseline = fixture('coffee-crash');
    for (const change of [r => r.samples.pop(), r => r.samples[0].gameId = 'dino-run',
        r => r.samples[1].playingMs--, r => r.samples.forEach(s => s.actions = 0),
        r => r.report.targetSegments[0].context = 'coffee-crash:balanced',
        r => r.report.frameRates[0].pacing.windows.pop(), r => r.report.segmentOverflow++]) {
        const run = structuredClone(baseline);
        change(run);
        assert.throws(() => verifyRoute(run, 'coffee-crash', '1.0.0'));
    }
});
