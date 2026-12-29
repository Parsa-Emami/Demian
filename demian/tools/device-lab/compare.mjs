import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { read, summarize } from './summary.mjs';

const optionalWarnings = new Set(['thermal-pressure', 'battery-change-unresolved', 'charge-change-unresolved']);

function inspect({ native, qa = native?.qa, probe, conditions }) {
    const report = summarize(native, qa, probe);
    const problems = report.warnings.filter(warning => !optionalWarnings.has(warning));
    if (problems.length) throw Error(`Unusable session: ${problems.join(', ')}.`);
    if (report.frameRates.length !== 1 || report.frameRates[0].targetFps !== 60
        || report.sustained60.status === 'insufficient-data' || report.frameIntervalP95At60Ms !== report.frameIntervalP95Ms
        || !qa.targetSegments.length || qa.elapsedMs - report.activeMs > 30_000
        || qa.markers.some(m => /^(settings|viewport)(:|$)/.test(m.label))) {
        throw Error('Expected continuous 60 Hz gameplay with complete pacing windows and stable settings.');
    }
    const { windows } = report.frameRates[0].pacing;
    if (windows.length > 61 || windows.some(row => !Number.isFinite(row.maxMs) || row.maxMs <= 0
        || row.p99Ms > Math.ceil(row.maxMs) || row.activeMs > 60_000 + row.maxMs
        || row.maxMs > row.activeMs || !Number.isFinite(row.fps)
        || Math.abs(row.fps - 1000 * row.intervals / row.activeMs) > 0.001)) {
        throw Error('Inconsistent minute windows.');
    }
    const { viewport, dpr, userAgent, settings } = qa.metadata;
    if (!Array.isArray(viewport) || viewport.length !== 2
        || !viewport.every(n => Number.isFinite(n) && n > 0) || !Number.isFinite(dpr) || dpr <= 0
        || (report.source === 'android-adb' && (typeof userAgent !== 'string' || !userAgent))
        || !settings?.quality || settings.frameRate !== '60') {
        throw Error('Provide a current export with viewport, quality and 60 Hz selected.');
    }
    const contexts = new Set(qa.targetSegments.map(s => s.context));
    if (contexts.size !== 1) throw Error('Render quality changed during the session.');
    if (!['device', 'scenario'].every(key => typeof conditions?.[key] === 'string' && conditions[key].trim())
        || !Number.isFinite(conditions.ambientC)) throw Error('Record device, scenario and ambientC in conditions.json.');
    const start = Date.parse(qa.metadata.startedAt);
    const offset = start - Date.parse(native.startedAt);
    const first = native.samples.find(sample => sample.elapsedMs >= offset);
    const normalized = value => value === null ? null : value * 900_000 / report.observedMs;
    const fields = {
        activeMs: report.activeMs, observedMs: report.observedMs,
        meanFps: 1000 * qa.frameIntervalMs.count / report.activeMs,
        worstFps: report.sustained60.worstFps, worstP95Ms: report.sustained60.worstP95Ms,
        worstP99Ms: report.sustained60.worstP99Ms,
        batteryPointsPer15Min: normalized(report.batteryDropPoints), chargeMahPer15Min: normalized(report.chargeDropMah),
        maxBatteryC: report.maxBatteryC, maxSurfaceC: report.surface?.maxC ?? null,
    };
    return {
        start, end: start + qa.elapsedMs, first, report, conditions,
        context: qa.targetSegments[0].context,
        browser: [viewport, dpr, userAgent, settings],
        results: { release: report.release, ...fields, worstThermal: report.worstThermal,
            sustained60: report.sustained60.status, failedMinutes: report.sustained60.failedMinutes,
            warnings: report.warnings },
        fields
    };
}

export function compareRuns(baseline, candidate) {
    const a = inspect(baseline), b = inspect(candidate);
    if (a.report.release.replace(/^v/, '') === b.report.release.replace(/^v/, '')
        || (a.start < b.end && b.start < a.end)) throw Error('Use independent sessions from different releases.');
    if (a.report.source !== b.report.source || a.conditions.device !== b.conditions.device
        || a.conditions.scenario !== b.conditions.scenario || a.context !== b.context
        || !isDeepStrictEqual(a.browser, b.browser) || a.report.surface?.position !== b.report.surface?.position) {
        throw Error('Use the same device, scenario, browser, game, rendering settings and probe placement.');
    }
    if (Math.abs(a.report.activeMs - b.report.activeMs) > 30_000 || Math.abs(a.report.observedMs - b.report.observedMs) > 30_000
        || a.first.thermal !== b.first.thermal || Math.abs(a.conditions.ambientC - b.conditions.ambientC) > 1
        || (a.report.source === 'android-adb' && Math.abs(a.first.batteryC - b.first.batteryC) > 1)
        || (a.report.surface && Math.abs(a.report.surface.firstC - b.report.surface.firstC) > 1)) {
        throw Error('Match run lengths and starting temperatures and repeat after cooldown.');
    }
    const delta = {};
    for (const [key, value] of Object.entries(a.fields)) {
        delta[key] = value === null || b.fields[key] === null ? null : b.fields[key] - value;
    }
    if (delta.batteryPointsPer15Min === null && delta.chargeMahPer15Min === null) {
        throw Error('No shared battery change measurement.');
    }
    return {
        schema: 1, evidenceType: 'unverified-paired-sessions', physicalPhoneVerified: false, productionCertified: false,
        source: a.report.source, game: a.report.games[0], probePosition: a.report.surface?.position ?? null,
        baseline: a.results, candidate: b.results, candidateMinusBaseline: delta
    };
}

function loadRun(folder) {
    const native = read(join(folder, 'device.json'));
    const probe = join(folder, 'surface.json');
    return {
        native, conditions: read(join(folder, 'conditions.json')),
        qa: native?.source === 'android-adb' ? read(join(folder, 'qa.json')) : native?.qa,
        probe: existsSync(probe) ? read(probe) : undefined
    };
}

if (import.meta.main) {
    try {
        if (process.argv.length !== 4) throw Error('Usage: node compare.mjs <baseline-directory> <candidate-directory>');
        const result = compareRuns(loadRun(process.argv[2]), loadRun(process.argv[3]));
        console.log(JSON.stringify(result, null, 2));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
