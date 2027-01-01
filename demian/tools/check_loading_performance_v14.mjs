import { releaseCastForMarkup } from '../resources/js/game/characters/ReleaseCast.js';
/** Browser regressions for decode failure, slow loading, selection order and scene-cache reuse. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { CAFE_BOUNDS } from '../resources/js/game/shared/cafe/CafeWalkthroughScene.js';
const root = resolve(import.meta.dirname, '../..');
const out = resolve(process.env.DEMIAN_QA_REPORT_DIR ?? resolve(root, 'demian/storage/app/qa/helia-loading'));
const screenshotDir = resolve(process.env.DEMIAN_QA_SCREENSHOT_DIR ?? resolve(tmpdir(), 'demian-helia-loading'));
const playable = resolve(process.env.DEMIAN_BROWSER_RELEASE_DIR ?? resolve(root, 'playable'));
const cast = releaseCastForMarkup(await readFile(resolve(playable, 'index.html'), 'utf8'));
const runtimeImage = /(?:\/starlight\/helia\/[\d.]+\/world\/runtime\.webp|helia-spritesheet-v\d+-runtime\.(?:webp|png))$/;
const modulePath = process.env.DEMIAN_PLAYWRIGHT_MODULE;
const { chromium } = await import(modulePath ? pathToFileURL(modulePath).href : 'playwright');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
await mkdir(out, { recursive: true });
await mkdir(screenshotDir, { recursive: true });
const server = createServer(async (request, response) => {
    try {
        let path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
        if (path.endsWith('/')) path += 'index.html';
        const file = resolve(playable, `.${path}`);
        if (!file.startsWith(`${playable}/`)) throw new Error('Outside export');
        response.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
        response.end(await readFile(file));
    } catch { response.writeHead(404); response.end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ headless: true,
    ...(process.env.DEMIAN_BROWSER_EXECUTABLE ? { executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE } : {}),
    args: ['--no-sandbox', '--disable-gpu'] });
const results = { browser: browser.version(), physicalPhoneMeasured: false, cases: [] };
try {
    for (const scenario of ['slow-phone', 'failed-runtime-image']) {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
        await context.addInitScript(({ constrained }) => {
            Object.defineProperty(navigator, 'deviceMemory', { get: () => constrained ? 2 : 8 });
            Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => constrained ? 4 : 8 });
            localStorage.setItem('demian.character.slug.v1', 'retired');
        }, { constrained: scenario === 'slow-phone' });
        if (scenario === 'failed-runtime-image') {
            await context.route(url => runtimeImage.test(url.pathname),
                route => route.fulfill({ status: 503, body: 'deliberately unavailable' }));
        }
        const page = await context.newPage(); const errors = [], sheets = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('request', (request) => {
            if (/\/starlight\/helia\/[\d.]+\/world\/\w+\.webp/.test(request.url()) || /spritesheet-v\d+-.*\.(?:png|webp)(?:\?|$)/.test(request.url())) sheets.push(new URL(request.url()).pathname);
        });
        const cdp = await context.newCDPSession(page);
        if (scenario === 'slow-phone') {
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
            await cdp.send('Network.enable');
            await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 120,
                downloadThroughput: 200 * 1024, uploadThroughput: 100 * 1024, connectionType: 'cellular4g' });
        }
        const coldBootStarted = Date.now();
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu', null, { timeout: 60000 });
        const coldBootMs = Date.now() - coldBootStarted;
        const started = Date.now();
        await page.evaluate(() => window.demianGameApplication.launchGame('open-world'));
        await page.waitForFunction(() => window.demianGameApplication.activeGame?.characterManager?.activeRecord?.slug === 'helia', null, { timeout: 60000 });
        const elapsedMs = Date.now() - started;
        if (scenario === 'slow-phone') {
            await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        }
        await page.waitForFunction(() => window.demianGameApplication.activeGame.characterManager.activeEntity != null, null, { timeout: 45000 });
        const state = await page.evaluate(() => {
            const app = window.demianGameApplication, game = app.activeGame;
            return { slug: game.characterManager.activeRecord.slug, variant: game.characterManager.activeEntity.runtimeSpriteVariant,
                roster: app.characterVisuals.rosterSlugs(),
                bounds: game.manifest.bounds, entities: game.characterManager.entities.size,
                decodedCacheBytes: [...game.context.services.characterVisuals.packCache.values()].reduce((sum, pack) =>
                    sum + pack.image.naturalWidth * pack.image.naturalHeight * 4, 0) };
        });
        assert.equal(state.slug, 'helia');
        assert.deepEqual(state.roster, cast);
        assert.ok(state.entities >= 1 && state.entities <= cast.length);
        assert.ok(['lite', 'runtime', 'detail'].includes(state.variant), JSON.stringify(state));
        assert.deepEqual(state.bounds, CAFE_BOUNDS, 'scene geometry must match the café layout');
        assert.ok(state.decodedCacheBytes <= (state.variant === 'detail' ? 72 : 24) * 1024 * 1024, JSON.stringify(state));
        assert.ok(!sheets.some((url) => /-(desktop|mobile|compact)\.png/.test(url)));
        assert.deepEqual(errors, []);
        if (scenario === 'failed-runtime-image') {
            const fallbackVariant = await page.evaluate(async () => {
                const pack = await window.demianGameApplication.characterVisuals.loadPack('helia', 'runtime');
                return pack.variant;
            });
            assert.equal(fallbackVariant, 'lite');
            const selected = await page.evaluate(async () => {
                const app = window.demianGameApplication, manager = app.activeGame.characterManager;
                app.runtime.pause();
                const results = await Promise.allSettled([manager.select('builtin-retired'), manager.select('builtin-helia')]);
                return { status: results.map(r => r.status), active: manager.activeRecord.slug,
                    visual: app.characterVisuals.setActiveSlug('retired'), entities: manager.entities.size };
            });
            const { entities, ...selection } = selected;
            assert.deepEqual(selection, { status: ['rejected', 'fulfilled'], active: 'helia', visual: 'helia' });
            assert.ok(entities >= state.entities && entities <= cast.length);
            const cache = await page.evaluate(() => {
                const app = window.demianGameApplication, game = app.activeGame;
                game.pixelRenderer.setMode('FOLLOW', game.characterManager.position(), { immediate: true });
                game.renderScene({ strict: true });
                const before = game.pixelRenderer.sceneCache.stats();
                const start = performance.now();
                for (let i = 0; i < 120; i++) game.renderScene({ strict: true });
                const renderMs = performance.now() - start, after = game.pixelRenderer.sceneCache.stats();
                return { before, after, renderMs, frames: 120 };
            });
            assert.ok(cache.after.hits - cache.before.hits >= 119);
            assert.ok(cache.after.builds - cache.before.builds <= 1);
            assert.ok(cache.after.bytes <= 8800000);
            for (const [area, x, z] of [['entrance', 0, 28.4], ['lounge', 1.6, -58], ['washroom', 6.6, -118]]) {
                await page.evaluate(({ x, z }) => {
                    const game = window.demianGameApplication.activeGame;
                    game.characterManager.setPosition({ x, z });
                    game.pixelRenderer.setMode('FOLLOW', { x, z }, { immediate: true });
                    game.renderScene({ strict: true });
                }, { x, z });
                await page.screenshot({ path: resolve(screenshotDir, `cafe-simple-${area}-390.png`) });
            }
            const failedFetches = sheets.filter(url => runtimeImage.test(url));
            assert.ok(failedFetches.length > 0 && failedFetches.every(url => failedFetches.filter(item => item === url).length <= 2),
                'HTTP 503 must be bounded by one retry per URL even across repeated selection attempts');
            results.cases.push({ scenario, coldBootMs, sessionStartMs: elapsedMs, state, sheets, errors, overlappingSelection: selected, cache });
        } else results.cases.push({ scenario, coldBootMs, sessionStartMs: elapsedMs, state, sheets, errors,
            cpuThrottle: 4, network: '200 KiB/s, 120 ms latency, cold browser cache' });
        await context.close();
    }
    await writeFile(resolve(out, 'loading-performance.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
} finally { await browser.close(); await new Promise((done) => server.close(done)); }
