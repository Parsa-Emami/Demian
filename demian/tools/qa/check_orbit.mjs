import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium, webkit } from 'playwright';
import { serveLoadingSite } from '../check_loading_budget.mjs';

const server = serveLoadingSite(resolve(process.env.DEMIAN_QA_SITE || '_site'));
await new Promise(ready => server.listen(0, '127.0.0.1', ready));
const site = 'http://127.0.0.1:' + server.address().port + '/';
const games = ['open-world', 'after-hours', 'dino-run', 'cafe-rush', 'cafe-critters', 'coffee-crash', 'cafe-drift', 'boss-arena'];
const directions = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'];
const views = [{ width: 320, height: 568 }, { width: 844, height: 390 }];
const engine = process.argv.includes('--webkit') ? webkit : chromium;
let browser;
try {
    browser = await engine.launch();
    for (const [index, game] of games.entries()) {
        const viewport = views[(index + Number(engine === webkit)) % views.length];
        const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport, serviceWorkers: 'block' });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const state = value => page.waitForFunction(key => window.demianGameApplication?.sessionState === key, value);
        const tap = query => page.locator(query + ':visible').first().tap({timeout: 8000});
        const ground = value => page.waitForFunction(key => document.querySelector('[data-orbit-canvas]')?.dataset.grounded === key, String(value), {timeout: 4000});
        try {
            await page.goto(site);
            await state('menu');
            await page.evaluate(async id => {
                const app = window.demianGameApplication;
                if (app.leaderboards.connected) throw Error('Practice only');
                await app.launchGame(id, { seed: 337 });
            }, game);
            await state('playing');
            await page.waitForTimeout(500);
            const guide = page.locator('[data-boss-start]:visible,[data-shift-action="confirm"]:visible,[data-coffee-dialog-action="start"]:visible,[data-drift-practice]:visible');
            if (await guide.count()) await guide.first().tap();
            await tap('[data-shell-action="pause"]');
            await state('paused');
            await tap('[data-pause-orbit]');
            await ground(true);
            const canvas = page.locator('[data-orbit-canvas]');
            for (let i = 0; i < index; i++) await page.keyboard.press('ArrowRight');
            await tap('[data-orbit-motion="walk"]');
            await page.waitForTimeout(300);
            await tap('[data-orbit-motion="run"]');
            await page.waitForFunction(dir => document.querySelector('[data-orbit-canvas]').dataset.direction === dir, directions[index], {timeout: 3600});
            await tap('[data-orbit-jump]');
            await ground(false);
            assert.equal(await canvas.getAttribute('data-direction'), directions[index]);
            if (process.env.DEMIAN_ORBIT_CAPTURES) await page.screenshot({path: resolve(process.env.DEMIAN_ORBIT_CAPTURES, game + '.png')});
            await ground(true);
            await tap('[data-orbit-close]');
            await state('paused');
            await tap('[data-shell-action="resume"]');
            await state('playing');
            assert.deepEqual(errors, []);
            console.log('PASS', game, directions[index], viewport.width);
        } catch (error) {
            console.error(game, errors, await page.locator('[data-orbit-status]').textContent());
            throw error;
        } finally {
            await page.close();
        }
    }
} finally {
    await browser?.close();
    server.close();
}
