import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { requestWorkerFromPage } from '../../tests/js/helpers/PwaWorkerClient.js';

const [, , url, out] = process.argv;
assert(url && out, 'Pass the practice URL and output JSON file');
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const menu = () => page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
    await page.goto(url);
    await menu();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    const saved = await requestWorkerFromPage(page, 'DEMIAN_PACK_DOWNLOAD', 'open-world');
    assert(saved.games['open-world']);
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await menu();
    assert.equal(await page.evaluate(() => navigator.onLine), false);
    await page.locator('.menu-character-button').tap();
    await page.locator('[data-helia-view]').tap();
    await page.waitForFunction(() => document.querySelector('[data-orbit-angle]').value === '000°');
    await page.locator('[data-orbit-use]').tap();
    await page.locator('[data-orbit-close]').tap();
    await page.keyboard.press('Escape');
    await page.locator('[data-shell-action="continue"]').tap();
    await page.waitForFunction(() => window.demianGameApplication.activeGame?.pixelRenderer?.flight?.surface?.frames >= 5);
    const flight = await page.evaluate(() => {
        const g = window.demianGameApplication.activeGame;
        const f = g.pixelRenderer.flight;
        return { status: f.status, rabbit: !!g.rabbit?.position, variant: f.actor.atlas.meta.variant,
            glError: f.surface.gl.getError(), triangles: f.surface.count / 3, online: navigator.onLine };
    });
    assert.equal(flight.online, false);
    assert.equal(flight.glError, 0);
    assert(flight.rabbit);
    await page.evaluate(async () => {
        const m = window.demianGameApplication.activeGame.characterManager;
        await m.select(m.characters.find(v=>v.slug==='negar').id);
    });
    await page.waitForFunction(() => {
        const g = window.demianGameApplication.activeGame;
        const entry = g.pixelRenderer.cast.projections.get(g.characterManager.activeEntity);
        return entry?.player && entry.slug==='negar' && entry.frames>1;
    });
    const cast = await page.evaluate(() => {
        const { cast } = window.demianGameApplication.activeGame.pixelRenderer;
        return { status:cast.status, profiles:Object.keys(cast.api.designs).length,
            texture:cast.sheet.naturalWidth, glError:cast.surface.gl.getError(), online:navigator.onLine };
    });
    assert.deepEqual(cast,{status:'ready',profiles:25,texture:640,glError:0,online:false});
    assert.deepEqual(errors, []);
    const result = { release: saved.release, browser: browser.version(), flight, cast, errors };
    console.log(result);
    await writeFile(out, JSON.stringify(result, null, 2) + '\n');
} finally {
    await browser.close();
}
