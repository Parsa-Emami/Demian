import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, webkit } from 'playwright';
import { BOSS_ARENA_ID } from '../../resources/js/game/combat/CombatPreview.js';
import { loadingBudgetMs, loadingGameIds, loadingNetwork, loadingSession, serveLoadingSite, timeGameLaunch } from '../check_loading_budget.mjs';
import { distribution } from '../mobile_benchmark_metrics.mjs';

const sampleCount = 20;
const profiles = [
    { name: 'android-medium-size', width: 360, height: 800, mobile: true },
    { name: 'iphone-size', width: 390, height: 844, mobile: true },
];
const metrics = ['menuMs', 'entryMs', 'startPressMs', 'combatLoadMs', 'firstMs', 'environmentMs'];

export function summarizeArenaLatency(samples) {
    const complete = samples.length === sampleCount && samples.every(row =>
        metrics.every(key => Number.isFinite(row[key]) && row[key] >= 0));
    const stats = complete ? Object.fromEntries(metrics.map(key => [key, distribution(samples.map(row => row[key]))])) : null;
    const failed = samples.filter(row => row.error || row.navigationAttempts !== 1 || !(row.combatTick > 0)
        || !(row.entryMs <= row.startPressMs && row.startPressMs <= row.firstMs && row.firstMs <= row.environmentMs)
        || !metrics.every(key => Number.isFinite(row[key]) && row[key] >= 0 && row[key] < loadingBudgetMs));
    return { passed: complete && stats.firstMs.p95 < loadingBudgetMs && failed.length === 0,
        failedSamples: failed.map(row => row.index), stats };
}

async function run(engine) {
    assert.ok(['chromium', 'webkit'].includes(engine), 'Use --engine chromium or --engine webkit');
    const root = resolve(process.env.DEMIAN_QA_SITE ?? resolve(import.meta.dirname, '../../_site'));
    const output = resolve(process.env.DEMIAN_QA_REPORT_DIR ?? resolve(import.meta.dirname, '../../storage/app/qa/combat'));
    await mkdir(output, { recursive: true });
    const file = resolve(output, 'arena-latency-' + engine + '.json');
    const throttled = engine === 'chromium';
    const report = {
        schema: 1, status: 'pending', engine, sampleCountPerProfile: sampleCount, budgetMs: loadingBudgetMs,
        emulatedViewports: true, physicalDeviceMeasured: false, liveHostMeasured: false, deviceScaleFactor: 2,
        throttle: throttled ? loadingNetwork : null,
        conditions: throttled ? 'Chromium CDP network and CPU emulation.' : 'WebKit on localhost without CPU or network throttling. Separate compatibility result.',
        method: 'Fresh mobile context per sample, workers blocked, no retries. Menu measured separately. Trusted launch press to the first presented running combat tick including the automated Start press. Nearest-rank p95. All samples must pass.',
        profiles: [],
    };
    const save = () => writeFile(file, JSON.stringify(report, null, 2) + '\n');
    const server = serveLoadingSite(root);
    let browser;
    try {
        const read = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
        const pack = await read('offline-packs.json');
        report.release = pack.release;
        report.version = (await read('release-version.json')).version;
        loadingGameIds(await read('build/manifest.json'), '1');
        assert.ok(pack.games.some(row => row.id === BOSS_ARENA_ID), 'Build with VITE_DEMIAN_COMBAT_PREVIEW=1');
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const origin = 'http://127.0.0.1:' + server.address().port;
        browser = throttled ? await chromium.launch({ headless: true,
            executablePath: process.env.DEMIAN_CHROMIUM_PATH ?? process.env.DEMIAN_BROWSER_EXECUTABLE,
            args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] })
            : await webkit.launch({ headless: true, executablePath: process.env.DEMIAN_WEBKIT_PATH });
        report.browser = browser.version();
        for (const profile of profiles) {
            const result = { ...profile, samples: [] };
            report.profiles.push(result);
            for (let index = 1; index <= sampleCount; index++) {
                const row = { index };
                try {
                    const { stages, requests, ...times } = await loadingSession(browser, origin, profile, 'helia',
                        page => timeGameLaunch(page, BOSS_ARENA_ID, profile, 'cold'), { retryNavigation: false });
                    Object.assign(row, times);
                } catch (error) {
                    row.error = String(error);
                }
                result.samples.push(row);
                await save();
                console.log('[Arena cold]', engine, profile.name, index, JSON.stringify(row));
            }
            result.summary = summarizeArenaLatency(result.samples);
            console.log('[Arena summary]', engine, profile.name, JSON.stringify(result.summary));
        }
        assert.equal((await read('offline-packs.json')).release, pack.release, 'Release changed during the run');
        assert.ok(report.profiles.every(row => row.summary.passed), 'Incomplete or over-budget profile. See ' + file);
        report.status = 'passed';
    } catch (error) {
        report.status = 'failed';
        report.error = String(error);
        throw error;
    } finally {
        await save();
        await browser?.close();
        if (server.listening) await new Promise(done => server.close(done));
    }
}

if (import.meta.filename === resolve(process.argv[1] ?? '.')) {
    const { values } = parseArgs({ options: { engine: { type: 'string', default: 'chromium' } } });
    await run(values.engine);
}
