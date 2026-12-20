import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values } = parseArgs({ options: { url: { type: 'string' }, out: { type: 'string' } } });
assert(values.url, 'Pass --url http://127.0.0.1:4290/ [--out /tmp/runtime.json]');
const url = new URL(values.url);
const games = {
    'open-world': ['world', null],
    'dino-run': ['runner', '.runner-ready [data-input-press="jump"]'],
    'after-hours': ['world', '[data-shift-action="confirm"]'],
    'cafe-rush': ['world', '[data-rush-action="confirm"]'],
    'cafe-critters': ['table', '[data-critters-dialog-action="confirm"]'],
    'coffee-crash': ['grid', '[data-coffee-dialog-action="start"]'],
    'cafe-drift': ['track', '[data-drift-practice]'],
    'boss-arena': ['arena', '[data-boss-start]'],
};

async function checkMenu(page) {
    await page.locator('[data-shell-action="play"]').waitFor();
    assert.deepEqual(await page.evaluate(() => {
        const app = window.demianGameApplication;
        return [app.sessionState, app.input.contextName, app.activeGameId, app.activeGame,
            app.runtime.currentGame, app.runtime2D.snapshot(), app.runtime.paused, app.runtime.idlePollRequest];
    }), ['menu', 'MENU', null, null, null, null, false, null]);
}

async function checkProfile(browser, viewport, mobile) {
    const page = await browser.newPage({
        viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1, serviceWorkers: 'block',
    });
    page.setDefaultTimeout(15000);
    const errors = [];
    const sessions = [];
    const press = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname); });
    await page.route('**/*', route => new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
    try {
        await page.goto(url.href, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        assert.equal(await page.locator('meta[name="demian-static-release"]').getAttribute('content'), 'true');
        assert.equal(await page.evaluate(() => window.demianGameApplication.leaderboards.connected), false);
        await page.evaluate(() => {
            window.demianGameApplication.eventBus.on('game:exited', ({ gameId }) => { window.lastExit = gameId; });
        });
        await checkMenu(page);
        for (const [gameId, [space, start]] of Object.entries(games)) {
            console.log(viewport.width, viewport.height, gameId);
            await press('[data-shell-action="play"]');
            await press(`[data-game-launch="${gameId}"]`);
            await page.waitForFunction(id => window.demianGameApplication.firstPlayableFrame.last?.gameId === id, gameId);
            if (gameId === 'dino-run' && !mobile) await page.keyboard.press('Space');
            else if (start) await press(start);
            await page.waitForFunction(() => {
                const { activeGame: game, activeGameId: id, activeDefinition, input } = window.demianGameApplication;
                if (input.contextName !== activeDefinition.inputContext) return false;
                if (id === 'boss-arena') return game.running;
                if (id === 'cafe-drift') return game.active;
                return id === 'open-world' || ['playing', 'running'].includes(game.model.status);
            });
            const before = await page.evaluate(() => window.demianGameApplication.runtime2D.snapshot());
            assert.equal(before.gameId, gameId);
            assert(Number.isSafeInteger(before.sessionId) && before.sessionId > (sessions.at(-1)?.sessionId ?? 0));
            assert.equal(before.space, space);
            assert.equal(before.simulationHz, 60);
            assert.equal(before.renderer, 'shared-canvas2d-pixel');
            assert.equal(before.inputContext, gameId.toUpperCase().replaceAll('-', '_'));
            const cached = space === 'grid' || space === 'table';
            if (cached) await page.setViewportSize({ ...viewport, height: viewport.height - 24 });
            await page.waitForFunction(previous => {
                const app = window.demianGameApplication;
                const current = app.runtime2D.snapshot();
                return app.sessionState === 'playing' && app.runtime.currentGame === app.activeGame
                    && current.sessionId === previous.sessionId && current.ticks > previous.ticks && current.frames > previous.frames;
            }, before);
            if (cached) await page.setViewportSize(viewport);
            await press('[data-shell-action="pause"]:visible');
            await page.waitForFunction(() => window.demianGameApplication.sessionState === 'paused');
            const paused = await page.evaluate(() => window.demianGameApplication.runtime2D.snapshot());
            assert.equal(paused.sessionId, before.sessionId);
            assert(paused.ticks > 0 && paused.frames > 0);
            await press('[data-screen="pause"] [data-shell-action="exit-game"]');
            await page.waitForFunction(id => window.lastExit === id, gameId);
            await checkMenu(page);
            assert.deepEqual(errors, []);
            sessions.push(paused);
        }
        return { viewport, emulatedTouch: mobile, sessions };
    } finally {
        await page.close();
    }
}

const browser = await chromium.launch({
    executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE || process.env.CHROMIUM_PATH || undefined,
    args: ['--disable-gpu', '--disable-dev-shm-usage'],
});
try {
    const report = { schema: 1, browser: browser.version(), hardwareMeasured: false, profiles: [
        await checkProfile(browser, { width: 1366, height: 768 }, false),
        await checkProfile(browser, { width: 390, height: 844 }, true),
    ] };
    if (values.out) await writeFile(values.out, JSON.stringify(report, null, 2) + '\n');
    console.log('D2D runtime passed in desktop and touch emulation');
} finally {
    await browser.close();
}
