import assert from 'node:assert/strict';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { evaluateDeviceQaTargets } from '../../resources/js/game/performance/DeviceQaTargets.js';
import { createHash } from 'node:crypto';
import { displayStats } from './ensemble-display.mjs';
import { benchmarks, pair } from '../cast/lock.mjs';
import { subjects } from '../cast/released-subjects.mjs';
import { practiceRoutes } from './verify-route.mjs';

export const roster = [...pair, ...subjects].map(row => row.slug);
export const activeMs = 30_000;
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const fixed = n => n.toFixed(2);

export function buildAt(root) {
    const { version, sourceCommit, releaseId, releaseStatus } = read(join(root, 'release-version.json'));
    const ensemble = read(join(root, 'ensemble.json'));
    assert.equal(releaseStatus, 'built');
    assert.match(sourceCommit, /^[0-9a-f]{40}$/);
    assert.match(releaseId, /^[0-9a-f]{16}$/);
    assert.ok(ensemble.practice === true && ensemble.ranked === false);
    assert.equal(ensemble.release, releaseId);
    assert.equal(ensemble.version, version);
    assert.equal(new Set(roster).size, 29);
    assert.deepEqual(ensemble.skins, subjects.map(({ slug, sheetSha256, stripSha256 }) => ({ slug, sheetSha256, stripSha256 })));
    benchmarks(root);
    for (const { slug, stripSha256 } of subjects) {
        const texture = readFileSync(join(root, 'ensemble', slug + '.webp'));
        assert.equal(createHash('sha256').update(texture).digest('hex'), stripSha256, 'Unreviewed strip for ' + slug);
    }
    return { version, sourceCommit, releaseId };
}

export function scoreLook(run, game, look, build) {
    const { report, cadence, samples } = run;
    const rig = look === 'hannaneh' ? 'hannaneh' : 'helia';
    assert.ok(roster.includes(look) && practiceRoutes.includes(game));
    assert.equal(run.look, look);
    assert.equal(run.game, game);
    assert.deepEqual(run.build, build);
    assert.equal(run.renderer, 'software');
    assert.deepEqual(run.errors, []);
    const display = displayStats(run);
    assert.equal(report.metadata.sourceCommit, build.sourceCommit);
    assert.equal(report.metadata.release, 'v' + build.version);
    assert.deepEqual(report.metadata.viewport, [390, 844]);
    assert.equal(report.metadata.dpr, 2);
    assert.equal(report.metadata.settings.quality, 'high');
    assert.equal(report.metadata.settings.finish, 'cinema');
    assert.equal(report.metadata.settings.frameRate, '60');
    assert.equal(report.metadata.activeRounds, true);
    assert.ok(!report.markerOverflow && !report.launchOverflow && !report.segmentOverflow);
    assert.ok(report.firstPlayableFrames.length && report.firstPlayableFrames.every(
        frame => frame.gameId === game && frame.character === rig), 'Unexpected launch');
    assert.ok(report.targetSegments.length && report.targetSegments.every(
        s => s.context === game + ':high' && s.character === rig && s.targetFps === 60), 'Wrong rig, game or quality');
    assert.ok(report.eventToRenderSubmissionMs.count > 0, 'No gameplay touch');
    assert.deepEqual(report.frameRates.map(rate => rate.targetFps), [60]);
    const frames = report.frameIntervalMs;
    const [rate] = report.frameRates;
    assert.ok(report.activeGameplayMs >= activeMs && Math.abs(rate.activeGameplayMs - report.activeGameplayMs) < .01);
    assert.deepEqual(rate.frameIntervalMs, frames);
    assert.ok(frames.count > 20 && frames.p50 > 0 && frames.max > 0);
    assert.equal(report.targetSegments.reduce((n, s) => n + s.intervals, 0), frames.count);
    assert.ok(Math.abs(report.targetSegments.reduce((n, s) => n + s.activeMs, 0) - report.activeGameplayMs) < .01);
    assert.ok(cadence.intervals > 0 && cadence.submitted > 0 && cadence.callbacksPerSecond > 0);
    assert.ok(samples.length > 1 && samples.every(s => s.game === game && s.look === look && s.rig === rig && s.character === rig));
    const last = samples.at(-1);
    assert.ok(last.activeMs >= activeMs && last.activeMs <= report.activeGameplayMs + .01);
    if (look !== rig) assert.ok(last.draws > 0, 'Missing selected look');
    if (game === 'dino-run') {
        assert.ok(last.runningSeconds >= activeMs / 1000 && samples.some(s => s.passed > 0), 'Incomplete runner route');
    } else if (game === 'open-world') {
        assert.ok(samples.every(s => s.state === 'playing' && s.loaded <= s.limit), 'Unexpected world state');
    } else {
        assert.ok(samples.some(s => s.actions > 0 && s.progress > 0), 'Missing arcade actions');
    }
    const short = evaluateDeviceQaTargets(report, { minActiveMs: activeMs }).checks.sustained60;
    assert.notEqual(short.status, 'insufficient-data', 'Incomplete frame evidence');
    return { game, look, status: short.status, sustained15min: evaluateDeviceQaTargets(report).checks.sustained60.status,
        seconds: report.activeGameplayMs / 1000, frames: frames.count, fps: frames.count * 1000 / report.activeGameplayMs,
        display, meanMs: frames.mean, p50: frames.p50, p95: frames.p95, p99: frames.p99, max: frames.max, workP95: report.frameCpuWorkMs.p95,
        callbacks: cadence.callbacksPerSecond, slowFrames: report.slowFrames, rounds: last.round };
}

export function describe(result) {
    const { width, height, pixelRatio, level, tier, adaptive, pinHigh } = result.display;
    const grid = i => width[i] + '×' + height[i];
    const range = ([a, b]) => a === b ? a : a + '–' + b;
    return [result.game, result.look, result.status, fixed(result.seconds), fixed(result.fps), fixed(result.meanMs),
        result.p50, result.p95, result.p99, fixed(result.max), result.workP95, fixed(result.callbacks),
        result.slowFrames, result.rounds, range([grid(0), grid(1)]), range(pixelRatio), tier, range(level),
        pinHigh ? 'pinned' : adaptive ? 'adaptive' : 'default'].join(' | ');
}

export function summarize(rows, games, looks, build) {
    assert.deepEqual(rows.map(row => [row.game, row.look]), games.flatMap(game => looks.map(look => [game, look])));
    const count = status => rows.filter(r => r.status === status).length;
    const measured = rows.filter(r => r.status === 'within-target' || r.status === 'outside-target');
    const elapsed = measured.reduce((n, r) => n + r.seconds, 0);
    const mean = elapsed ? measured.reduce((n, r) => n + r.frames, 0) / elapsed : null;
    const expected = rows.length, outside = count('outside-target'), passed = count('within-target');
    const missing = expected - measured.length;
    const lines = [
        '## Ensemble ' + build.version + ' · ' + build.releaseId + ' · ' + (games.length === 1 ? games[0] : 'all games'),
        'Chromium touch emulation 390 × 844 DPR 2, software, High, target 60, active rounds only.',
        '30 s screen per look. Project thresholds ≥58 submissions/s, p95 ≤20 ms, p99 ≤34 ms.',
        'RAF includes round changes. Grid, renderer ratio and density level show observed ranges.',
        'Visual checks use pinned source assets and a nonblank canvas after timing.',
        'The 15-minute sustained criterion stays separate. No hardware, display or device certification.',
        'Measured ' + measured.length + '/' + expected + ' · within ' + passed + ' · outside ' + outside + ' · incomplete ' + missing,
        'Mean submissions/s ' + (elapsed ? fixed(mean) : 'n/a'),
        '', 'Game | Look | 30 s result | Seconds | FPS | Mean ms | Median ms | p95 ms | p99 ms | Worst ms | CPU p95 ms | RAF/s | Slow | Rounds | Logical grid | Ratio | Tier | Level | Density',
        '---|---|---|' + Array(16).fill('---:').join('|'),
        ...rows.map(row => row.error ? [row.game, row.look, 'incomplete'].join(' | ') : describe(row)),
    ];
    return { build, expected, passed, outside, missing, mean, physicalPhoneVerified: false, rows, markdown: lines.join('\n') + '\n' };
}

export function publish(report, directory, file) {
    writeFileSync(join(directory, file), JSON.stringify(report, null, 2) + '\n');
    console.log(report.markdown);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report.markdown);
    if (report.outside) console.log('::warning::' + report.outside + ' measured combinations outside 60 FPS target');
    if (report.missing || (report.outside && process.env.STRICT === 'true')) process.exitCode = 1;
}

if (import.meta.main) {
    const directory = process.argv[2];
    const build = buildAt(process.env.DEMIAN_QA_RELEASE_DIR ?? '../playable');
    const rows = practiceRoutes.flatMap(game => roster.map(look => {
        try {
            const run = read(join(directory, game, look + '.json'));
            assert.equal(run.pinHigh, process.env.DEMIAN_PIN_HIGH === 'true');
            return scoreLook(run, game, look, build);
        } catch (error) {
            return { game, look, status: 'incomplete', error: error.message };
        }
    }));
    publish(summarize(rows, practiceRoutes, roster, build), directory, 'ensemble.json');
}
