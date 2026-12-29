import { evaluateDeviceQaTargets } from '../../resources/js/game/performance/DeviceQaTargets.js';
import { readFileSync, statSync } from 'node:fs';
import { parseArgs } from 'node:util';

export const thermalLevels = {
    'android-adb': ['none', 'light', 'moderate', 'severe', 'critical', 'emergency', 'shutdown'],
    'ios-wkwebview': ['nominal', 'fair', 'serious', 'critical']
};

const between = (x, min, max) => Number.isFinite(x) && x >= min && x <= max;
const optional = (x, min, max) => x == null || between(x, min, max);
const timestamp = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)
        || !Number.isFinite(Date.parse(value))) throw Error('A UTC timestamp is required.');
    return Date.parse(value);
};

function validateSamples(native, levels) {
    if (!Array.isArray(native.samples) || native.samples.length < 2 || native.samples.length > 2000) {
        throw Error('Expected 2–2000 device samples.');
    }
    let previous = -1;
    for (const row of native.samples) {
        if (!between(row?.elapsedMs, 0, 10900000) || row.elapsedMs <= previous ||
            !['external', 'unknown', 'discharging'].includes(row.power) ||
            !optional(row.batteryPct, 0, 100) || !optional(row.batteryC, -50, 120) ||
            !optional(row.chargeUAh, 1, 2147483646) || (row.thermal != null && !levels.includes(row.thermal)) ||
            (row.interrupted != null && typeof row.interrupted !== 'boolean') ||
            (native.source === 'ios-wkwebview' && (row.batteryC != null || row.chargeUAh != null))) {
            throw Error('Malformed or unordered OS readings.');
        }
        previous = row.elapsedMs;
    }
}

function validateRates(qa) {
    if (!Array.isArray(qa.frameRates) || !qa.frameRates.length || qa.frameRates.length > 2) {
        throw Error('Expected per-rate frame measurements.');
    }
    let activeMs = 0, count = 0;
    const rates = new Map();
    for (const rate of qa.frameRates) {
        const frames = rate?.frameIntervalMs;
        if (![30, 60].includes(rate?.targetFps) || rates.has(rate.targetFps)
            || !Number.isSafeInteger(frames?.count) || frames.count < 0
            || !between(rate.activeGameplayMs, 0, qa.elapsedMs + 1)
            || (frames.count === 0 ? frames.p95 !== null || rate.activeGameplayMs !== 0
                : !between(frames.p95, 1, qa.elapsedMs + 1) || rate.activeGameplayMs <= 0)) {
            throw Error('Invalid per-rate frame measurements.');
        }
        rates.set(rate.targetFps, frames.p95);
        activeMs += rate.activeGameplayMs;
        count += frames.count;
    }
    if (count !== qa.frameIntervalMs.count || Math.abs(activeMs - qa.activeGameplayMs) > 0.001) {
        throw Error('Per-rate frame counts or active durations disagree with QA totals.');
    }
    return rates.get(60) ?? null;
}

function sessionDetails(qa, warnings) {
    const overflows = [qa.markerOverflow, qa.segmentOverflow, qa.launchOverflow];
    if (!Array.isArray(qa.markers) || qa.markers.length > 100 || qa.markers.some(m => typeof m?.label !== 'string')
        || !Array.isArray(qa.targetSegments) || qa.targetSegments.length > 100
        || !Array.isArray(qa.firstPlayableFrames) || qa.firstPlayableFrames.length > 64
        || overflows.some(count => !Number.isSafeInteger(count) || count < 0)) {
        throw Error('Missing or malformed QA lifecycle history.');
    }
    if (overflows.some(Boolean)) warnings.push('incomplete-session-history');
    const games = new Set([
        ...qa.targetSegments.map(s => typeof s?.context === 'string' ? s.context.split(':', 1)[0] : null),
        ...qa.firstPlayableFrames.map(launch => launch?.gameId)
    ]);
    if (!games.size || games.has('')) warnings.push('game-unknown');
    games.delete('');
    for (const id of games) {
        if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,47}$/i.test(id)) throw Error('Invalid QA game ID.');
    }
    if (games.size > 1) warnings.push('mixed-games');
    const interrupted = qa.markers.some(m => /^(background|foreground|session:paused)(:|$)/.test(m.label));
    return { games: [...games], interrupted };
}

function surfaceReadings(probe, start, end, warnings) {
    if (probe === undefined) return null;
    if (probe?.schema !== 1 || probe.source !== 'surface-probe'
        || !['rear-top', 'rear-center', 'rear-bottom', 'screen-center'].includes(probe.position)
        || !Array.isArray(probe.samples) || probe.samples.length > 15000) {
        throw Error('Expected a timestamped surface-probe log.');
    }
    let previous = -Infinity, first, last, peak = -Infinity, count = 0, gap = false;
    for (const sample of probe.samples) {
        const time = timestamp(sample?.at);
        if (time <= previous || !between(sample.surfaceC, -50, 120)) throw Error('Malformed or unordered surface readings.');
        previous = time;
        if (time < start || time > end) continue;
        if (last && time - last.time > 90000) gap = true;
        last = { time, temperature: sample.surfaceC };
        first ??= last;
        peak = Math.max(peak, sample.surfaceC);
        count++;
    }
    if (count < 2) throw Error('Insufficient surface readings during the QA session.');
    if (gap || first.time - start > 60000 || end - last.time > 60000) warnings.push('surface-sampling-gap');
    return { source: probe.source, position: probe.position, sampleCount: count, observedMs: last.time - first.time,
        firstC: first.temperature, maxC: peak, lastC: last.temperature };
}

export function summarize(native, qa = native?.qa, probe) {
    if (native?.schema !== 1 || typeof native.source !== 'string' || !Object.hasOwn(thermalLevels, native.source)) {
        throw Error('Unknown device recording.');
    }
    const levels = thermalLevels[native.source];
    validateSamples(native, levels);
    if (qa?.schemaVersion !== 1 || qa.evidenceType !== 'unverified-browser-session' || qa.physicalPhoneVerified !== false
        || typeof qa.metadata?.release !== 'string' || !/^v?\d+\.\d+\.\d+$/.test(qa.metadata.release)
        || !between(qa.elapsedMs, 1, 10800000) || !between(qa.activeGameplayMs, 0, qa.elapsedMs + 1)
        || !Number.isSafeInteger(qa.frameIntervalMs?.count) || qa.frameIntervalMs.count < 1
        || !Number.isFinite(qa.frameIntervalMs.p95) || qa.frameIntervalMs.p95 <= 0) {
        throw Error('Expected an unverified QA export with gameplay samples.');
    }
    const frameIntervalP95At60Ms = validateRates(qa);
    const qaStart = timestamp(qa.metadata.startedAt);
    const start = qaStart - timestamp(native.startedAt);
    const end = start + qa.elapsedMs;
    const rows = native.samples.filter(r => r.elapsedMs >= start && r.elapsedMs <= end);
    if (rows.length < 2) throw Error('Insufficient time overlap. Check clocks and recording dates.');
    const first = rows[0], last = rows.at(-1), warnings = [];
    const { games, interrupted } = sessionDetails(qa, warnings);
    if (qa.activeGameplayMs < 900000) warnings.push('under-15-active-minutes');
    if (first.elapsedMs - start > 20000 || end - last.elapsedMs > 20000
        || rows.some((r, i) => i && (r.elapsedMs - rows[i - 1].elapsedMs > 25000))) warnings.push('sampling-gap');
    if (interrupted || rows.some(r => r.interrupted)) warnings.push('interrupted');
    if (rows.some(r => r.power !== 'discharging')) warnings.push('power-source-not-confirmed');
    const comparable = !warnings.length;
    const drop = key => {
        if (!comparable || rows.some((r, i) => r[key] == null || (i && r[key] > rows[i - 1][key]))) return null;
        return first[key] > last[key] ? first[key] - last[key] : null;
    };
    const batteryDropPoints = drop('batteryPct');
    const chargeDrop = drop('chargeUAh');
    if (batteryDropPoints == null) warnings.push('battery-change-unresolved');
    if (native.source === 'android-adb' && chargeDrop == null) warnings.push('charge-change-unresolved');
    const temperatures = rows.map(r => r.batteryC).filter(Number.isFinite);
    const worst = Math.max(...rows.map(r => levels.indexOf(r.thermal)));
    if (rows.some(r => !r.thermal)) warnings.push('missing-thermal-status');
    if (native.source === 'android-adb' && temperatures.length !== rows.length) warnings.push('missing-battery-temperature');
    if (worst >= (native.source === 'android-adb' ? 3 : 2)) warnings.push('thermal-pressure');
    return {
        schema: 1, source: native.source, evidenceType: 'unverified-time-overlap', release: qa.metadata.release,
        physicalPhoneVerified: false, productionCertified: false, sampleCount: rows.length, activeMs: qa.activeGameplayMs,
        observedMs: last.elapsedMs - first.elapsedMs, frameIntervalP95Ms: qa.frameIntervalMs.p95,
        games, frameIntervalP95At60Ms, frameRates: qa.frameRates,
        sustained60: evaluateDeviceQaTargets(qa).checks.sustained60,
        batteryDropPoints, chargeDropMah: chargeDrop == null ? null : chargeDrop / 1000, energyWh: null,
        worstThermal: levels[worst] ?? null, maxBatteryC: temperatures.length ? Math.max(...temperatures) : null,
        surface: surfaceReadings(probe, qaStart, qaStart + qa.elapsedMs, warnings),
        warnings
    };
}

export function read(path) {
    const stat = statSync(path);
    if (!stat.isFile() || stat.size > 2097152) throw Error('Expected a local JSON file up to 2 MiB.');
    try { return JSON.parse(readFileSync(path, 'utf8')); }
    catch { throw Error('Cannot read JSON recording.'); }
}

if (import.meta.main) {
    try {
        const { positionals, values } = parseArgs({ options: { surface: { type: 'string' } }, allowPositionals: true });
        const [device, browser, ...extra] = positionals;
        if (!device || extra.length) throw Error('Usage: node summary.mjs <OS.json> [browser-QA.json] [--surface probe.json]');
        const native = read(device);
        if (Boolean(browser) !== (native.source === 'android-adb')) throw Error('Supply a separate QA export for Android only.');
        const probe = values.surface === undefined ? undefined : read(values.surface);
        console.log(JSON.stringify(summarize(native, browser ? read(browser) : native.qa, probe), null, 2));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
