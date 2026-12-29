import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import DeviceQaSession from '../../../resources/js/game/performance/DeviceQaSession.js';
import assert from 'node:assert/strict';
import { readAndroid, captureAndroid } from '../../../tools/device-lab/android.mjs';
import { summarize } from '../../../tools/device-lab/summary.mjs';

const battery = `Current Battery Service state:
  AC powered: false
  USB powered: false
  Wireless powered: false
  Charge counter: 3500000
  status: 3
  present: true
  level: 76
  scale: 100
  temperature: 347`;
const thermal = `IsStatusOverride: false
  Thermal Status: 2
  HAL Ready: true`;
const sample = { batteryPct: 76, batteryC: 34.7, chargeUAh: 3500000, power: 'discharging', thermal: 'moderate' };
const startedAt = '2026-12-28T11:00:00.000Z';
const qa = {
    metadata: { release: 'v3.44.0', startedAt }, schemaVersion: 1, evidenceType: 'unverified-browser-session',
    physicalPhoneVerified: false, elapsedMs: 915000, activeGameplayMs: 902000,
    frameIntervalMs: { count: 54000, p95: 18 },
    frameRates: [{ targetFps: 60, frameIntervalMs: { count: 54000, p95: 18 }, activeGameplayMs: 902000 }],
    firstPlayableFrames: [{ gameId: 'dino-run' }], targetSegments: [{ context: 'dino-run:high' }],
    launchOverflow: 0, segmentOverflow: 0, markers: [], markerOverflow: 0
};
function trace() {
    return { schema: 1, source: 'android-adb', startedAt,
        samples: Array.from({ length: 64 }, (_, i) => ({ ...sample, elapsedMs: i * 15000,
            batteryPct: 76 - Math.floor(i / 30), chargeUAh: 3500000 - i * 1000 })) };
}

test('AOSP battery is in tenths Celsius and microampere-hours, OS status is separate', () => {
    assert.deepEqual(readAndroid(battery, thermal), sample);
    assert.equal(readAndroid(battery.replace('scale: 100', 'scale: 200'), thermal).batteryPct, 38);
    assert.equal(readAndroid(battery.replace('3500000', '-2147483648'), '').chargeUAh, null);
    assert.equal(readAndroid(battery.replace('temperature: 347', 'temperature: n/a'), '').batteryC, null);
    assert.equal(readAndroid(battery, '').thermal, null);
    assert.equal(readAndroid(battery, thermal.replace('Ready: true', 'Ready: false')).thermal, null);
    assert.equal(readAndroid(battery.replace('USB powered: false', 'USB powered: true'), '').power, 'external');
});

test('reject test overrides, absent batteries and unsupported dump formats', () => {
    assert.throws(() => readAndroid(battery + '\n(UPDATES STOPPED -- use reset)', thermal));
    assert.throws(() => readAndroid(battery, thermal.replace('Override: false', 'Override: true')));
    assert.throws(() => readAndroid(battery.replace('present: true', 'present: false'), thermal));
    assert.throws(() => readAndroid('Permission Denial', ''));
});

test('read-only Android collector samples on a monotonic schedule and rejects a known emulator', async () => {
    let now = 0;
    const run = async args => {
        if (args.at(-1) === 'battery') return battery;
        if (args.at(-1) === 'thermalservice') return thermal;
        assert.ok(args.includes('getprop'));
        return '';
    };
    const options = { run, seconds: 30, now: () => now, sleep: async ms => { now += ms; } };
    const report = await captureAndroid(options);
    assert.deepEqual(report.samples.map(x => x.elapsedMs), [0, 15000, 30000]);
    await assert.rejects(() => captureAndroid({ ...options, run: async () => '1' }));
    await assert.rejects(() => captureAndroid({ ...options, seconds: 0 }));
});

test('use only readings inside the gameplay session without claiming a physical certificate or energy use', () => {
    const t = trace();
    t.samples.at(-1).batteryC = 44;
    const result = summarize(t, qa);
    assert.equal(result.sampleCount, 62);
    assert.equal(result.observedMs, 915000);
    assert.equal(result.batteryDropPoints, 2);
    assert.equal(result.chargeDropMah, 61);
    assert.equal(result.maxBatteryC, 34.7);
    assert.deepEqual(result.games, ['dino-run']);
    assert.equal(result.frameIntervalP95At60Ms, 18);
    assert.deepEqual(result.frameRates, qa.frameRates);
    assert.equal(result.worstThermal, 'moderate');
    assert.equal(result.energyWh, null);
    assert.equal(result.physicalPhoneVerified, false);
    assert.deepEqual(result.warnings, []);
});

test('iPhone exposes thermal pressure, never invented temperature or charge', () => {
    const t = trace();
    t.source = 'ios-wkwebview';
    t.qa = qa;
    t.samples = t.samples.map(({ power, elapsedMs, batteryPct }) => ({ power, elapsedMs, batteryPct,
        thermal: elapsedMs === 30000 ? 'serious' : 'nominal' }));
    const r = summarize(t);
    assert.equal(r.worstThermal, 'serious');
    assert.equal(r.maxBatteryC, null);
    assert.equal(r.chargeDropMah, null);
    assert.equal(r.batteryDropPoints, 2);
    assert.ok(r.warnings.includes('thermal-pressure'));
    t.samples[1].batteryC = 36;
    assert.throws(() => summarize(t));
});

test('incomplete coverage, charging and coarsely quantized charge cannot establish drain', () => {
    for (const change of [
        t => { t.samples[9].power = 'external'; },
        t => { t.samples[6].power = 'unknown'; },
        t => t.samples.splice(14, 3),
        t => { t.samples[2].interrupted = true; },
        t => t.samples.splice(0, 4)
    ]) {
        const t = trace();
        change(t);
        const result = summarize(t, qa);
        assert.equal(result.batteryDropPoints, null);
        assert.equal(result.chargeDropMah, null);
        assert.ok(result.warnings.length > 0);
    }
    const t = trace();
    t.samples.forEach(s => { s.batteryPct = 76; });
    assert.equal(summarize(t, qa).batteryDropPoints, null);
    assert.equal(summarize(t, qa).chargeDropMah, 61);
});

test('reject mismatched windows, malformed recordings and unordered readings', () => {
    assert.throws(() => summarize(trace(), { ...qa, metadata: { ...qa.metadata, startedAt:'2026-12-28T12:00:00.000Z' } }));
    assert.throws(() => summarize(trace(), { ...qa, elapsedMs: -1 }));
    assert.throws(() => summarize(trace(), { ...qa, physicalPhoneVerified: true }));
    for (const invalid of [{ elapsedMs: 0 }, { thermal: 'searing' }, { batteryPct: 200 }, { chargeUAh: -1 }]) {
        const t = trace();
        Object.assign(t.samples[1], invalid);
        assert.throws(() => summarize(t, qa));
    }
});

test('iPhone bridge starts and finishes the QA session, preserving rates and stripping labels', () => {
    const source = readFileSync(new URL('../../../tools/device-lab/ios/DemianLab.swift', import.meta.url), 'utf8');
    const scripts = [...source.matchAll(/web\.evaluateJavaScript\("""([\s\S]*?)"""/g)].map(match => match[1]);
    assert.equal(scripts.length, 2);
    let elapsed = 0;
    const session = new DeviceQaSession({ now: () => elapsed });
    const panel = {
        querySelector(key) {
            if (key === '[data-qa-start]') return { click: () => session.start({ ...qa.metadata, sourceCommit: 'a'.repeat(40), deviceLabel: 'private', userAgent: 'private', viewport: [390, 844], dpr: 2,
                settings: { frameRate: '60', quality: 'high', nickname: 'private' } }) };
            assert.equal(key, '[data-qa-stop]');
            return { click: () => session.stop() };
        }
    };
    const window = { demianGameApplication: { deviceQa: { session, panel } } };
    const record = () => runInNewContext(scripts[0], { window });
    const finish = () => runInNewContext(scripts[1], { window });
    assert.equal(finish(), null);
    assert.equal(record(), startedAt);
    assert.equal(record(), null);
    session.launch({ gameId: 'dino-run', durationMs: 10, sequence: 3 }, 'private');
    session.boundary('private notes');
    session.boundary('settings');
    session.boundary('viewport:390x844');
    session.boundary('background');
    session.boundary('foreground');
    for (elapsed = 0; elapsed <= 30000; elapsed += 16) session.frame(elapsed, 60, 'dino-run:high', 'hannaneh');
    const report = JSON.parse(JSON.stringify(finish()));
    assert.deepEqual(report.metadata, { ...qa.metadata, sourceCommit: 'a'.repeat(40), viewport: [390, 844], dpr: 2,
        settings: { frameRate: '60', quality: 'high' } });
    assert.equal(report.frameRates[0].targetFps, 60);
    assert.equal(JSON.stringify(report).includes('private'), false);
    assert.deepEqual(report.markers, [{ label: 'settings' }, { label: 'viewport' }, { label: 'background' }, { label: 'foreground' }]);
    assert.deepEqual(report.targetSegments, [{ context: 'dino-run:high', character: 'hannaneh',
        targetFps: 60, intervals: 1875, activeMs: 30000 }]);
    assert.deepEqual(report.eventToRenderSubmissionMs, { count: 0 });
    assert.deepEqual(report.firstPlayableFrames, [{ gameId: 'dino-run' }]);
    assert.equal(report.physicalPhoneVerified, false);
    assert.equal(session.running, false);
    const native = { source: 'ios-wkwebview', schema: 1, startedAt, qa: report,
        samples: [0, 15000, 30000].map(elapsedMs => ({ elapsedMs, power: 'discharging', thermal: 'nominal', batteryPct: 76 })) };
    assert.ok(summarize(native).warnings.includes('under-15-active-minutes'));
    assert.ok(summarize(native).warnings.includes('interrupted'));
    assert.equal(summarize(native).batteryDropPoints, null);
    assert.equal(finish(), null);
});

test('recording metadata requires scalar release and platform identifiers', () => {
    assert.throws(() => summarize({ ...trace(), source: ['android-adb'] }, qa));
    assert.throws(() => summarize(trace(), { ...qa, metadata: { ...qa.metadata, release: ['v3.44.0'] } }));
});

test('Ctrl+C during an ADB request preserves completed readings, other transport errors fail', async () => {
    let now = 0;
    const stop = new AbortController();
    const run = async args => {
        if (args.at(-1) === 'thermalservice') throw Error('unsupported service');
        if (args.at(-1) !== 'battery') return '';
        if (now < 30000) return battery;
        stop.abort();
        throw Error('interrupted ADB request');
    };
    const options = { run, seconds: 60, now: () => now, sleep: async ms => { now += ms; } };
    const report = await captureAndroid({ ...options, signal: stop.signal });
    assert.deepEqual(report.samples.map(s => s.elapsedMs), [0, 15000]);
    assert.ok(report.samples.every(s => s.thermal === null));
    now = 0;
    await assert.rejects(() => captureAndroid(options), /interrupted ADB request/);
});

test('browser background, pause, truncated histories and mixed games invalidate drain comparisons', () => {
    for (const change of [
        { markers: [{ label: 'background' }] }, { markers: [{ label: 'foreground' }] },
        { markers: [{ label: 'session:paused:dino-run' }] }, { markerOverflow: 1 }, { segmentOverflow: 2 },
        { launchOverflow: 1 }, { firstPlayableFrames: [], targetSegments: [] },
        { firstPlayableFrames: [{ gameId: 'open-world' }] }
    ]) {
        const result = summarize(trace(), { ...qa, ...change });
        assert.equal(result.chargeDropMah, null);
        assert.equal(result.batteryDropPoints, null);
        assert.ok(result.warnings.length > 0);
        if (result.games.length > 1) assert.ok(result.warnings.includes('mixed-games'));
    }
});

test('60 Hz p95 remains independent of adaptive 30 Hz intervals and QA totals are reconciled', () => {
    const frameRates = [
        { targetFps: 60, frameIntervalMs: { count: 42000, p95: 17 }, activeGameplayMs: 701000 },
        { targetFps: 30, frameIntervalMs: { count: 6000, p95: 35 }, activeGameplayMs: 201000 }
    ];
    const mixed = { ...qa, frameRates, frameIntervalMs: { count: 48000, p95: 34 } };
    const result = summarize(trace(), mixed);
    assert.deepEqual(result.frameRates, frameRates);
    assert.equal(result.frameIntervalP95Ms, 34);
    assert.equal(result.frameIntervalP95At60Ms, 17);
    const low = { ...qa, frameRates: [{ ...qa.frameRates[0], targetFps: 30 }] };
    assert.equal(summarize(trace(), low).frameIntervalP95At60Ms, null);
    for (const change of [
        { activeGameplayMs: 901000 }, { frameIntervalMs: { count: 47000, p95: 34 } },
        { frameRates: [] }, { frameRates: [frameRates[0], { ...frameRates[1], targetFps: 60 }] },
        { frameRates: [frameRates[0], { ...frameRates[1], targetFps: 50 }] }
    ]) assert.throws(() => summarize(trace(), { ...mixed, ...change }));
});

test('time-aligned external probe data distinguishes surface Celsius from battery and thermal pressure', () => {
    const probe = { schema: 1, source: 'surface-probe', position: 'rear-center',
        samples: Array.from({ length: 19 }, (_, i) => ({
            at: new Date(Date.parse(startedAt) + (i - 1) * 60000).toISOString(),
            surfaceC: i === 0 || i === 18 ? 48 : 28 + i / 2
        })) };
    const native = { source: 'ios-wkwebview', schema: 1, startedAt, qa,
        samples: trace().samples.map(({ power, elapsedMs, batteryPct }) => ({ power, elapsedMs, batteryPct, thermal: 'fair' })) };
    const report = summarize(native, qa, probe);
    assert.deepEqual(report.surface, { source: 'surface-probe', position: 'rear-center', sampleCount: 16,
        observedMs: 900000, firstC: 28.5, maxC: 36, lastC: 36 });
    assert.equal(report.maxBatteryC, null);
    assert.equal(report.worstThermal, 'fair');
    assert.equal(summarize(native).surface, null);
    assert.equal(summarize(trace(), qa, probe).maxBatteryC, 34.7);
    for (const change of [
        { source: 'thermal-state' }, { position: 'CPU' }, { samples: probe.samples.slice(-2) },
        { samples: [...probe.samples].reverse() }, { samples: [...probe.samples, { at: startedAt, surfaceC: 23 }] },
        { samples: probe.samples.map(s => ({ ...s, surfaceC: 'hot' })) }
    ]) assert.throws(() => summarize(native, qa, { ...probe, ...change }));
    probe.samples.splice(6, 3);
    const sparse = summarize(native, qa, probe);
    assert.ok(sparse.warnings.includes('surface-sampling-gap'));
    assert.equal(sparse.batteryDropPoints, 2);
});
