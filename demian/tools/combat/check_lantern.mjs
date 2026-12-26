import { chromium } from 'playwright';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { serveLoadingSite } from '../check_loading_budget.mjs';
import { trials } from '../../resources/js/game/games/boss-arena/LanternPresentation.js';

const root = resolve(process.env.DEMIAN_QA_SITE ?? '_site');
const output = resolve(process.env.DEMIAN_QA_REPORT_DIR ?? 'storage/app/qa/lantern');
mkdirSync(output, { recursive: true });
const server = serveLoadingSite(root);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
try {
    for (const slug of ['helia', 'hannaneh']) for (const mobile of [false, true]) {
        const viewport = mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 };
        const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile,
            reducedMotion: mobile ? 'reduce' : 'no-preference' });
        const errors = [];
        page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
        await page.addInitScript(({ slug, mobile }) => {
            localStorage.setItem('demian.character.slug.v1', slug);
            if (mobile) Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
        }, {slug,mobile});
        await page.goto('http://127.0.0.1:' + server.address().port);
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        await page.evaluate(() => window.demianGameApplication.launchGame('boss-arena', { seed: 271 }));
        const select = page.locator('[data-boss-entry] [name=mode]');
        const timing = [];
        for (const { id, index } of trials) {
            if (index) await page.evaluate(() => window.demianGameApplication.activeGame.startSession({ seed: 271 }));
            await select.selectOption(id);
            assert.equal(await page.locator('[data-boss-entry] [name=character]').inputValue(), slug);
            if (!index) {
                assert.equal(await page.locator('[data-boss-entry] [name=boss] option').count(), 10);
                await page.locator('[data-boss-entry] [name=boss]').selectOption('style-1');
            }
            await page.locator('[data-boss-start]')[mobile ? 'tap' : 'click']();
            await page.waitForFunction(() => window.demianGameApplication.activeGame.trial);
            if (!index) {
                if (mobile) await page.locator('[data-boss-touch] [data-input-press=jump]').tap();
                else await page.keyboard.press('Space');
                await page.waitForFunction(() => window.demianGameApplication.activeGame.trial.y > 0);
            }
            const sample = await page.evaluate(() => {
                const app = window.demianGameApplication, game = app.activeGame;
                app.runtime.pause({notifyGame:false});
                const t = game.trial, times = [];
                for (let i=0; i<120; i++) {
                    game.fixedUpdate(1/60,{ x:i<39 ? 1 : 0, jump:i===12, light:i===60, guard:i>86, parry:i===86 });
                    if (i%3===0) {
                        const before = performance.now();
                        game.render(1);
                        times.push(performance.now()-before);
                    }
                }
                game.render(1);
                return [t.mode, t.hero, t.tick, game.trialActors[t.ally].pack.character, times];
            });
            assert.deepEqual(sample.slice(0,2), [index, Number(slug === 'hannaneh')]);
            assert.ok(sample[2] >= 120);
            assert.equal(sample[3], slug);
            timing.push(...sample[4]);
            if ([0,2,8,13].includes(index)) await page.screenshot({path: resolve(output,slug+'-'+viewport.width+'-'+index+'.png')});
            assert.deepEqual(errors, []);
        }
        timing.sort((a,b)=>a-b);
        console.log(slug, viewport.width, trials.length, 'modes, JS render call ms P95', timing[Math.floor(.95*timing.length)]);
        await page.close();
    }
} finally {
    await browser.close();
    server.close();
}
