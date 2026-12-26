import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { loadingGameIds, serveLoadingSite } from '../check_loading_budget.mjs';

const root = resolve(process.env.DEMIAN_QA_SITE || '_site');
const output = resolve(process.env.DEMIAN_QA_REPORT_DIR || 'storage/app/qa', 'scene-graphics');
const games = loadingGameIds(JSON.parse(readFileSync(resolve(root, 'build/manifest.json'), 'utf8')), process.env.VITE_DEMIAN_COMBAT_PREVIEW);
const software = process.argv.includes('--software');
const controls = {
    'dino-run': '.runner-ready [data-input-press="jump"]',
    'after-hours': '[data-shift-action="confirm"]',
    'cafe-rush': '[data-rush-action="confirm"]',
    'cafe-critters': '[data-critters-dialog-action="confirm"]',
    'coffee-crash': '[data-coffee-dialog-action="start"]',
    'cafe-drift': '[data-drift-start]',
    'boss-arena': '[data-boss-start]',
};
const server = serveLoadingSite(root);
mkdirSync(output, { recursive: true });

async function capture(browser, origin, game, mobile) {
    const name = game + (mobile ? '-phone' : '-desktop');
    const page = await browser.newPage({ viewport: mobile ? { width:390, height:844 } : { width:1440, height:900 },
        deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    try {
        await page.addInitScript(() => localStorage.setItem('demian.character.slug.v1', 'helia'));
        await page.goto(origin + '/?startupQa=1', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        await page.evaluate(async game => {
            const app = window.demianGameApplication;
            if (app.leaderboards.connected) throw Error('Practice only');
            if (!navigator.maxTouchPoints) app.performanceProfile.tier = 'high';
            const renderer = app.rendererService;
            const present = renderer.present.bind(renderer);
            renderer.present = (...args) => {
                const shown = present(...args);
                if (shown === true) window.sceneTimes?.push(performance.now());
                return shown;
            };
            const unsubscribe = app.eventBus.on('game:first-playable-frame', () => {
                unsubscribe();
                window.firstScene = renderer.bufferCanvas.toDataURL('image/jpeg', .96);
            });
            await app.launchGame(game, { seed:271 });
        }, game);
        await page.waitForFunction(() => !!window.firstScene);
        if (controls[game]) await page.locator(controls[game]).first().click();
        await page.evaluate(() => { window.sceneTimes = []; });
        const cached = game === 'coffee-crash' || game === 'cafe-critters';
        if (cached) {
            const portrait = page.locator('canvas[data-helia-portrait]');
            await portrait.waitFor({ state: 'visible' });
            const start = await portrait.evaluate(canvas => canvas.toDataURL());
            await page.waitForFunction(start => document.querySelector('canvas[data-helia-portrait]').toDataURL() !== start, start);
            assert.ok(await page.evaluate(() => window.demianGameApplication.activeGame.renderer.frameKey));
        } else {
            await page.waitForFunction(() => window.sceneTimes.length >= 30, null, { timeout: 20000 });
        }
        const data = await page.evaluate(() => {
            const app = window.demianGameApplication;
            const canvas = app.rendererService.bufferCanvas;
            const sample = document.createElement('canvas');
            sample.width = sample.height = 32;
            const ctx = sample.getContext('2d');
            ctx.drawImage(canvas, 0, 0, 32, 32);
            const colors = new Set(new Uint32Array(ctx.getImageData(0, 0, 32, 32).data.buffer)).size;
            const times = window.sceneTimes.slice(0, 30);
            const ms = times.slice(1).map((t, i) => t - times[i]).sort((a,b) => a - b);
            return { first: window.firstScene, sample: canvas.toDataURL('image/jpeg', .96), colors,
                resolution: [canvas.width,canvas.height], tier: app.performanceProfile.tier,
                presentCount: times.length, medianIntervalMs: ms[14] ?? null, p95IntervalMs: ms[27] ?? null };
        });
        await page.screenshot({path: resolve(output, name + '-display.jpg'), quality: 94});
        assert.ok(data.colors > 8, name + ' appears blank');
        assert.deepEqual(errors, [], name + ' page errors');
        for (const key of ['first', 'sample']) {
            writeFileSync(resolve(output, name + '-' + key + '.jpg'), Buffer.from(data[key].split(',')[1], 'base64'));
            delete data[key];
        }
        return { name, cached, ...data };
    } finally { await page.close(); }
}

let browser;
try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE || process.env.DEMIAN_CHROMIUM_PATH,
        args: software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-gpu-rasterization', '--enable-accelerated-2d-canvas'] : [] });
    const { gpu } = await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo');
    const report = { renderer: gpu.devices[0].deviceString, features: gpu.featureStatus, hardwareVerified: false,
        measurement: 'Canvas present calls, wall clock. No GPU pass times or scanout measurements.', captures: [] };
    console.log(report.renderer, report.features.gpu_compositing, report.features['2d_canvas']);
    if (software) {
        assert.match(report.renderer, /SwiftShader/i);
        assert.equal(report.features.gpu_compositing, 'enabled');
        assert.equal(report.features['2d_canvas'], 'enabled');
    }
    for (const mobile of [true,false]) for (const game of games) {
        const row = await capture(browser, origin, game, mobile);
        console.log(row.name, row.resolution.join('x'), row.colors, row.presentCount);
        report.captures.push(row);
        writeFileSync(resolve(output, 'graphics.json'), JSON.stringify(report,null,2) + '\n');
    }
} finally {
    await browser?.close();
    server.close();
}
