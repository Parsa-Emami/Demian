import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { inspect, loadRun } from './compare.mjs';
import { read } from './summary.mjs';
import { practiceRoutes } from './verify-route.mjs';

const platforms = { android: 'android-adb', ios: 'ios-wkwebview' };
const slots = Object.keys(platforms).flatMap(platform => practiceRoutes.flatMap(game =>
    ['helia', 'hannaneh'].map(character => ({ platform, game, character }))));

export function deviceMatrix(build, recording) {
    if (build?.releaseStatus !== 'built' || !/^[a-f0-9]{40}$/.test(build.sourceCommit)
        || !/^\d+\.\d+\.\d+$/.test(build.version)) throw Error('Expected release-version.json from the tested build.');
    const spans = [];
    const rows = slots.map((slot, index) => {
        const { platform, game, character } = slot;
        const row = { ...slot, status: 'invalid' };
        try {
            const run = recording(slot, index);
            if (!run) return { ...row, status: 'missing' };
            if (run.native?.source !== platforms[platform]) return { ...row, status: 'wrong-platform' };
            const qa = platform === 'ios' ? run.native.qa : run.qa;
            if (qa.metadata.sourceCommit !== build.sourceCommit || qa.metadata.release.replace(/^v/, '') !== build.version) {
                return { ...row, status: 'wrong-build' };
            }
            const segments = qa.targetSegments;
            if (qa.metadata.activeRounds !== true || qa.metadata.settings?.quality !== 'high' || !segments.length
                || segments.some(s => s.context !== game + ':high' || s.character !== character || s.targetFps !== 60)
                || qa.firstPlayableFrames.some(f => f.gameId !== game || f.character !== character)) {
                return { ...row, status: 'wrong-route' };
            }
            const touches = qa.eventToRenderSubmissionMs?.count;
            if (!Number.isSafeInteger(touches) || touches < 1 || segments.some(s => !s.inputSamples)) {
                return { ...row, status: 'no-input' };
            }
            const { start, end, report, results } = inspect({ ...run, qa }, { field: true });
            if (!['aligned', 'segmented'].includes(report.windowTimeline.status) || report.games[0] !== game
                || report.windowTimeline.windows.some(w => w.activeMs >= 60000 && w.coverage !== 'observed')) return row;
            if (results.batteryPointsPer15Min === null && results.chargeMahPer15Min === null) {
                return { ...row, status: 'energy-unresolved' };
            }
            spans.push({ start, end, platform, device: run.conditions.device.trim(), index });
            const { meanFps, worstFps, worstP95Ms, worstP99Ms, failedMinutes, worstThermal, maxBatteryC,
                batteryPointsPer15Min, chargeMahPer15Min, maxSurfaceC, activeMs } = results;
            return { ...row, status: report.warnings.includes('thermal-pressure') ? 'thermal-pressure' : results.sustained60,
                meanFps, worstFps, worstP95Ms, worstP99Ms, failedMinutes, worstThermal, maxBatteryC, maxSurfaceC,
                batteryPointsPer15Min, chargeMahPer15Min, activeMs, touches, segments: segments.length,
                outsideGameplayMs: qa.elapsedMs - activeMs, observedMs: report.observedMs, energyScope: 'whole-session' };
        } catch {
            return row;
        }
    });
    for (const a of spans) {
        if (spans.some(b => a !== b && a.device === b.device && a.platform === b.platform && a.start < b.end && b.start < a.end)) {
            rows[a.index].status = 'overlap';
        }
    }
    const passed = rows.filter(r => r.status === 'within-target').length;
    return {
        schema: 1, evidenceType: 'unverified-field-matrix', version: build.version, sourceCommit: build.sourceCommit,
        physicalPhoneVerified: false, productionCertified: false, readyForReview: passed === slots.length,
        measured: rows.filter(r => r.activeMs && r.status !== 'overlap').length, passed, expected: slots.length, rows
    };
}

if (import.meta.main) {
    try {
        const [file, directory, option, ...rest] = process.argv.slice(2);
        if (!directory || rest.length || (option !== undefined && option !== '--prepare')) {
            throw Error('Usage: node matrix.mjs <release-version.json> <private-folder> [--prepare]');
        }
        const report = deviceMatrix(read(file), ({ platform, game, character }) => {
            const path = join(directory, platform, game, character);
            if (option === '--prepare') mkdirSync(path, { recursive: true, mode: 0o700 });
            if (!existsSync(join(path, 'device.json'))) return null;
            return loadRun(path);
        });
        console.log(JSON.stringify(report, null, 2));
        if (!report.readyForReview && !option) process.exitCode = 2;
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
