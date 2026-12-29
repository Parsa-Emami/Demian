import test from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import DeviceQaSession from '../../../resources/js/game/performance/DeviceQaSession.js';
import { compareRuns } from '../../../tools/device-lab/compare.mjs';

function recording(candidate = false, ios = false) {
    const startedAt = candidate ? '2026-12-29T11:00:00Z' : '2026-12-28T11:00:00Z';
    const release = candidate ? 'v3.45.0' : 'v3.44.0';
    const samples = Array.from({ length: 61 }, (_, i) => ({
        elapsedMs: i * 15000, power: 'discharging', batteryPct: 79 - Math.floor(i / (candidate ? 30 : 20)),
        thermal: ios ? 'nominal' : 'light',
        ...ios ? {} : { chargeUAh: 3400000 - i * (candidate ? 900 : 1000), batteryC: 30 + i / 20 }
    }));
    const native = { schema: 1, source: ios ? 'ios-wkwebview' : 'android-adb', startedAt, samples };
    let elapsed = 0;
    const session = new DeviceQaSession({ now: () => elapsed });
    session.start({ release, startedAt,
        viewport: [390, 844], dpr: 2, settings: { quality: 'high', frameRate: '60' }, ...ios ? {} : { userAgent: 'private-UA' }
    });
    for (let i = 0; i <= 54000; i++) {
        elapsed = i * 1000 / 60;
        if (!candidate && i > 50400 && i % 2) continue;
        session.frame(elapsed, 60, 'open-world:high');
    }
    const qa = session.stop();
    if (ios) native.qa = qa;
    const conditions = { device: 'private-A', scenario: 'private-route', ambientC: 23 };
    return { native, qa, conditions };
}

test('pair raw recordings and preserve a failing final minute and whole-device battery units', () => {
    const r = compareRuns(recording(), recording(true));
    assert.equal(r.physicalPhoneVerified, false);
    assert.equal(r.productionCertified, false);
    assert.equal(r.candidate.sustained60, 'within-target');
    assert.deepEqual(r.baseline.failedMinutes, [15]);
    assert.equal(r.candidateMinusBaseline.worstFps, 30);
    assert.equal(r.candidateMinusBaseline.batteryPointsPer15Min, -1);
    assert.equal(r.candidateMinusBaseline.chargeMahPer15Min, -6);
    assert.equal(r.candidateMinusBaseline.maxSurfaceC, null);
    assert.doesNotMatch(JSON.stringify(r), /private/);
    const reverse = compareRuns(recording(true), recording());
    assert.equal(reverse.candidate.sustained60, 'outside-target');
});

test('iPhone comparisons keep pressure warnings and leave unsupported sensors unresolved', () => {
    const a = recording(false, true), b = recording(true, true);
    b.native.samples.at(-1).thermal = 'serious';
    const result = compareRuns(a, b);
    assert.equal(result.candidate.worstThermal, 'serious');
    assert.deepEqual(result.candidate.warnings, ['thermal-pressure']);
    assert.equal(result.candidateMinusBaseline.maxBatteryC, null);
    assert.equal(result.candidateMinusBaseline.chargeMahPer15Min, null);
    assert.equal(result.candidateMinusBaseline.batteryPointsPer15Min, -1);
    b.qa.metadata.settings.quality = 'balanced';
    assert.throws(() => compareRuns(a, b), /rendering settings/);
    b.qa.metadata.settings.quality = 'high';
    a.native.samples.forEach(row => { row.batteryPct = 76; });
    assert.throws(() => compareRuns(a, b), /battery/);
});

test('refuse incompatible runs, mixed quality, incomplete evidence and reused time periods', () => {
    const a = recording(), b = recording(true);
    for (const edit of [
        r => { r.conditions.device = 'different'; }, r => { r.conditions.scenario = ''; },
        r => { r.conditions.ambientC += 2; }, r => { r.native.samples[0].batteryC += 3; },
        r => { r.native.samples[0].thermal = 'moderate'; }, r => { r.native.samples[2].thermal = null; },
        r => { r.native.samples[1].power = 'unknown'; }, r => { r.native.samples.splice(3, 2); },
        r => { r.qa.frameRates[0].pacing.windows.pop(); }, r => { r.qa.frameRates[0].pacing.overflow = 1; },
        r => { r.qa.frameRates[0].pacing.windows[0].fps = 0; },
        r => { r.qa.frameRates[0].pacing.windows = [{ activeMs: 900000, intervals: 54000, p95Ms: 17, p99Ms: 17, fps: 60, maxMs: 17 }]; },
        r => { r.qa.frameRates[0].targetFps = 30; }, r => { r.qa.metadata.release = '3.44.0'; },
        r => { r.qa.metadata.dpr = 1; }, r => { r.qa.metadata.settings.quality = 'balanced'; },
        r => { r.qa.markers.push({ label: 'settings' }); }, r => { r.qa.targetSegments.push({ context: 'open-world:low' }); },
        r => { r.qa.metadata.startedAt = r.native.startedAt = a.native.startedAt; }
    ]) {
        const run = structuredClone(b);
        edit(run);
        assert.throws(() => compareRuns(a, run), undefined, edit.toString());
    }
});

test('CLI reads separate Android QA and optional aligned probes, rejects one-sided probe data', t => {
    const dir = mkdtempSync(join(tmpdir(), 'demian-pair-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const args = ['tools/device-lab/compare.mjs'];
    for (const index of [0, 1]) {
        const { native, qa, conditions } = recording(Boolean(index));
        const path = join(dir, String(index));
        args.push(path);
        mkdirSync(path);
        const surface = { schema: 1, source: 'surface-probe', position: 'rear-top',
            samples: Array.from({ length: 16 }, (_, i) => ({
                at: new Date(Date.parse(native.startedAt) + i * 60000).toISOString(), surfaceC: 27 + i / 5 + index
            })) };
        for (const [key, value] of Object.entries({ device: native, qa, conditions, surface })) {
            writeFileSync(join(path, key + '.json'), JSON.stringify(value));
        }
    }
    const invoke = () => execFileSync(process.execPath, args, { cwd: new URL('../../../', import.meta.url), stdio: 'pipe' });
    assert.equal(JSON.parse(invoke()).candidateMinusBaseline.maxSurfaceC, 1);
    rmSync(join(dir, '0', 'surface.json'));
    assert.throws(invoke, /probe placement/);
});
