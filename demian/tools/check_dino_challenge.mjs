import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = await import(process.env.DEMIAN_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.DEMIAN_PLAYWRIGHT_MODULE).href : 'playwright');
const root = resolve(import.meta.dirname, '../..');
const playable = resolve(process.env.DEMIAN_QA_SITE ?? resolve(root, 'playable'));
const out = resolve(process.env.DEMIAN_QA_REPORT_DIR ?? resolve(root, 'demian/storage/app/qa/dino-challenge'));
await mkdir(out, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
    '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
    try {
        const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        const file = resolve(playable, `.${path.endsWith('/') ? path + 'index.html' : path}`);
        if (!file.startsWith(playable + '/')) throw new Error('Invalid path');
        res.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
        res.end(await readFile(file));
    } catch { res.writeHead(404); res.end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ headless: true,
    ...(process.env.DEMIAN_BROWSER_EXECUTABLE ? { executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const report = { browser: browser.version(), rendering: 'headless software Chromium', physicalDeviceMeasured: false,
    viewports: [], errors: [] };
try {
    for (const [width, height, seed, character] of [[1440, 900, 1, 'helia'], [390, 844, 3, 'hannaneh'], [844, 390, 2, 'helia']]) {
        const attacker = character === 'helia' ? 'hannaneh' : 'helia';
        const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1,
            isMobile: width < 1000, hasTouch: width < 1000, reducedMotion: width === 844 ? 'reduce' : 'no-preference' });
        const page = await context.newPage(); page.on('pageerror', e => report.errors.push(e.message));
        await page.goto(`http://127.0.0.1:${server.address().port}/#runner=classic`);
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu', null, { timeout: 45000 });
        const press = selector => width < 1000 ? page.locator(selector).tap() : page.locator(selector).click();
        await press('.menu-character-button');
        await press(`[data-select-character="builtin-${character}"]`);
        await page.waitForFunction(slug => window.demianGameApplication.characterVisuals.activeSlug === slug, character);
        if (width >= 1000) await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.querySelector('[data-character-manager]').dataset.sidebarState === 'collapsed');
        await page.evaluate(seed => window.demianGameApplication.launchGame('dino-run', { seed }), seed);
        await page.waitForFunction(() => window.demianGameApplication?.activeGame?.model.status === 'ready');
        assert.equal(await page.locator('[data-run-difficulty]').count(), 0);
        assert.ok(!(await page.locator('.runner-hud').innerText()).includes('سختی'));
        await page.waitForFunction(() => window.demianGameApplication.activeGame.environment.image);
        const ready = await page.evaluate(attacker => {
            const g = window.demianGameApplication.activeGame;
            g.model.nextEncounter = Infinity;
            g.model.course = [{ anchor: 70, pickups: [], hazards: [{
                anchor: 70, x: 415, y: 0, w: 40, h: 58, appearance: 'charge', attacker, response: 'jump',
            }] }];
            return { character: g.avatar.slug, variant: g.avatar.atlas.meta.variant,
                spritesLoaded: g.avatar.texture.image.naturalWidth > 0,
                backgroundLoaded: Boolean(g.environment.image), overflow: document.documentElement.scrollWidth > innerWidth + 1 };
        }, attacker);
        assert.equal(ready.character, character);
        assert.equal(ready.variant, 'runner');
        assert.equal(ready.spritesLoaded, true);
        assert.equal(ready.backgroundLoaded, true); assert.equal(ready.overflow, false);
        await page.screenshot({ path: resolve(out, `ready-${width}x${height}.jpg`), quality: 90 });
        if (width < 1000) await page.locator('.runner-ready [data-input-press="jump"]').tap();
        else { await page.keyboard.down('Space'); await page.waitForTimeout(80); await page.keyboard.up('Space'); }
        await page.waitForFunction(() => window.demianGameApplication.activeGame.model.y > 0);
        await page.screenshot({ path: resolve(out, `opening-${width}x${height}.jpg`), quality: 90 });
        await page.waitForFunction(() => window.demianGameApplication.sessionState === 'results', null, { timeout: 10000 });
        const loss = await page.evaluate(() => {
            const m = window.demianGameApplication.activeGame.model;
            return { reason: m.endReason, attacker: m.hitBy, time: m.time, score: m.score };
        });
        assert.equal(loss.reason, 'attack'); assert.equal(loss.attacker, attacker); assert.ok(loss.time < 1.6);
        await page.screenshot({ path: resolve(out, `loss-${width}x${height}.jpg`), quality: 90 });
        await press('[data-screen="results"] [data-shell-action="restart"]');
        await page.waitForFunction(() => window.demianGameApplication.activeGame.model.status === 'ready');
        const scene = await page.evaluate(() => {
            const g = window.demianGameApplication.activeGame;
            g.model.nextEncounter = Infinity;
            g.model.course = [{ anchor: 42, pickups: [], hazards: [
                { anchor: 21, attacker: 'helia', response: 'jump', appearance: 'charge', x: 124, y: 0, w: 40, h: 58 },
                { anchor: 45, attacker: 'hannaneh', response: 'duck', appearance: 'pounce', x: 269, y: 44, w: 40, h: 58 },
                { anchor: 70, response: 'jump', appearance: 'floor-fan', x: 424, y: 0, w: 44, h: 56 },
                { anchor: 88, response: 'jump', appearance: 'traffic-cone', x: 534, y: 0, w: 30, h: 46 },
            ] }];
            g.render(1);
            return { reducedMotion: g.environment.reducedMotion,
                attacks: g.model.snapshot().obstacles.filter(o => o.attacker).map(o => o.response) };
        });
        assert.deepEqual(scene.attacks, ['jump', 'duck']);
        assert.equal(scene.reducedMotion, width === 844);
        await page.waitForFunction(() => {
            const renderer = window.demianGameApplication.activeGame.context.renderer;
            const pixel = renderer.context2d.getImageData(20, Math.floor(renderer.canvas.height * .35), 1, 1).data;
            return pixel[0] + pixel[1] + pixel[2] > 80;
        });
        await page.screenshot({ path: resolve(out, `attackers-${width}x${height}.jpg`), quality: 90 });
        report.viewports.push({ width, height, input: width < 1000 ? 'emulated touch' : 'keyboard', ...ready, loss, ...scene });
        await context.close();
    }
    assert.deepEqual(report.errors, []);
    await writeFile(resolve(out, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report));
} finally { await browser.close(); await new Promise(done => server.close(done)); }
