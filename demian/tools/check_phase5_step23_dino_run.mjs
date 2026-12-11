import assert from 'node:assert/strict';
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, extname, sep } from 'node:path';
import { RUNNER_CONFIG } from '../resources/js/game/games/dino-run/DinoRunModel.js';

const root = resolve(import.meta.dirname, '../_site');
const output = resolve(import.meta.dirname, '../docs/phase5-step23');
if (!existsSync(resolve(root, 'index.html'))) throw Error('Build the static release first');
mkdirSync(output, { recursive: true });

const mime = {
    '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
    '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp',
    '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};
const server = createServer((req, res) => {
    try {
        const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        if (pathname.includes('\\') || pathname.split('/').includes('..')) throw Error('invalid path');
        const file = resolve(root, pathname.replace(/^\/+/, '') || 'index.html');
        if (!file.startsWith(root + sep) || !statSync(file).isFile()) throw Error('not found');
        res.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
        createReadStream(file).on('error', () => res.destroy()).pipe(res);
    } catch { res.writeHead(404); res.end('not found'); }
});
const wait = (page, predicate, timeout = 18000) => page.waitForFunction(predicate, null, { timeout });
const report = {
    schema: 1, status: 'pending', deviceTests: [], errors: [], physicalDeviceVerified: false,
    serverScoreSubmissionVerifiedInBrowser: false,
    limitations: [
        'Chromium mobile emulation does not establish physical Android or iOS Safari performance.',
        'The static release has no production API credentials; the backend proof verifier is checked independently by PHP CI.',
        'A deterministic practice-only injected obstacle is used to exercise the game-over screen, not ranked score submission.',
    ],
};
async function checkUltimate(page, context, mobile) {
    await page.locator('[data-runner-ultimate]').click();
    await wait(page, () => {
        const game = window.demianGameApplication.activeGame;
        return game.run?.mode === 'ultimate' && !game.starting && !game.ultimateHud.hidden;
    });
    if (mobile) await page.locator('.runner-ready [data-input-press="jump"]').tap();
    else await page.keyboard.press('ArrowUp');
    await wait(page, () => window.demianGameApplication.activeGame.model.y > 8);
    if (mobile) await page.locator('[data-control-surface="dino-run"] [data-input-press="jump"]').tap();
    else await page.keyboard.press('ArrowUp');
    await wait(page, () => window.demianGameApplication.activeGame.model.body.jumps === 2);

    if (mobile) {
        const swipeDistance = 45;
        const surface = await page.waitForFunction(distance => {
            const { canvas } = window.demianGameApplication.rendererService;
            const bounds = canvas.getBoundingClientRect();
            const left = Math.max(bounds.left, 0), right = Math.min(bounds.right, innerWidth);
            const top = Math.max(bounds.top, 0), bottom = Math.min(bounds.bottom, innerHeight) - distance;
            if (right <= left || bottom <= top) return null;
            for (const row of [.5, .35, .65, .2, .8]) {
                for (const column of [.5, .3, .7, .15, .85]) {
                    const x = left + (right - left) * column;
                    const y = top + (bottom - top) * row;
                    if ([0, distance / 2, distance].every(offset => document.elementFromPoint(x, y + offset) === canvas)) {
                        return { x, y };
                    }
                }
            }
            return null;
        }, swipeDistance, { timeout: 3000 });
        const point = await surface.jsonValue();
        await surface.dispose();
        const touch = await context.newCDPSession(page);
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...point, y: point.y + swipeDistance }] });
        await wait(page, () => window.demianGameApplication.activeGame.replay.data.transitions.some(entry => entry.mask & 8));
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await touch.detach();
    } else {
        await page.keyboard.down('ArrowDown');
        await wait(page, () => window.demianGameApplication.activeGame.replay.data.transitions.some(entry => entry.mask & 8));
        await page.keyboard.up('ArrowDown');
    }

    const result = page.locator('[data-screen="results"]');
    await result.waitFor({ state: 'visible', timeout: 12000 });
    const terminal = () => page.evaluate(() => {
        const game = window.demianGameApplication.activeGame;
        return { score: game.model.score, tick: game.model.tick, reason: game.model.endReason,
            record: localStorage.getItem(game.bestKey) };
    });
    const original = await terminal();
    assert.ok(original.score > 0);
    assert.ok(['collision', 'fall'].includes(original.reason));
    await result.locator('[data-results-replay]').click();
    await wait(page, () => window.demianGameApplication.activeGame?.playback
        && window.demianGameApplication.sessionState === 'playing', 35000);
    await page.locator('[data-run-replay-badge]').waitFor({ state: 'visible', timeout: 10000 });
    await result.waitFor({ state: 'visible', timeout: 12000 });
    assert.deepEqual(await terminal(), original);
    assert.equal(await result.locator('[data-results-title]').textContent(), 'بازپخش تمام شد');
    assert.equal(await result.locator('[data-results-replay]').isVisible(), false);
    assert.equal(await result.locator('[data-results-guided-practice]').isVisible(), false);
    await result.locator('[data-shell-action="restart"]').click();
    await wait(page, () => {
        const game = window.demianGameApplication.activeGame;
        return game.run?.mode === 'ultimate' && !game.playback && game.model.status === 'ready' && game.model.tick === 0;
    }, 35000);
    return { ...original, input: mobile ? 'touch and canvas swipe' : 'keyboard', replayMatched: true };
}

let browser;
try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const { chromium } = await import('playwright');
    browser = await chromium.launch({
        headless: true, executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE,
        args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    });
    const url = 'http://127.0.0.1:' + server.address().port + '/';
    for (const { label, width, height, mobile } of [
        { label: 'phone-320-portrait', width: 320, height: 568, mobile: true },
        { label: 'phone-390-portrait', width: 390, height: 844, mobile: true },
        { label: 'phone-844-landscape', width: 844, height: 390, mobile: true },
        { label: 'desktop-1440', width: 1440, height: 900, mobile: false },
    ]) {
        const context = await browser.newContext({
            viewport: { width, height }, deviceScaleFactor: mobile ? 2 : 1,
            isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block',
        });
        try {
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
            await wait(page, () => window.demianGameApplication?.sessionState === 'menu', 30000);
            await page.evaluate(() => window.demianGameApplication.launchGame('dino-run', { seed: 127 }));
            await wait(page, () => window.demianGameApplication?.activeGame?.model?.status === 'ready', 35000);
            const initial = await page.evaluate(() => {
                const app = window.demianGameApplication, g = app.activeGame;
                const score = g.hud.getBoundingClientRect();
                const controls = [...document.querySelectorAll('[data-control-surface="dino-run"] button')]
                    .filter(node => node.getClientRects().length)
                    .map(node => {
                        const r = node.getBoundingClientRect();
                        return { x: r.x, y: r.y, width: r.width, height: r.height };
                    });
                return {
                    mode: g.run.mode, profile: g.model.profile.version, difficulty: g.model.difficulty.level, score: g.model.score, time: g.timeNode.textContent,
                    passed: g.passedNode.textContent, trackWidth: g.model.width,
                    screenOverflow: document.documentElement.scrollWidth > innerWidth + 2,
                    hud: { x: score.x, y: score.y, width: score.width, height: score.height },
                    controls, inputContext: app.root.dataset.inputContext,
                    controlLayout: app.root.dataset.controlLayout,
                };
            });
            assert.equal(initial.mode, 'practice');
            assert.equal(initial.profile, 'cafe-runner-practice-v1');
            assert.equal(initial.difficulty, 2);
            assert.equal(initial.score, 0);
            assert.equal(initial.inputContext, 'DINO_RUN');
            assert.equal(initial.controlLayout, 'dino-run');
            assert.equal(initial.screenOverflow, false);
            assert.equal(initial.time, new Intl.NumberFormat('fa-IR').format(0));
            assert.equal(initial.passed, new Intl.NumberFormat('fa-IR').format(0));
            assert.ok(initial.hud.x >= -1 && initial.hud.x + initial.hud.width <= width + 2
                && initial.hud.y >= -1 && initial.hud.y + initial.hud.height <= height + 2);
            if (mobile) {
                assert.equal(initial.controls.length, 2);
                for (const control of initial.controls) {
                    assert.ok(control.width >= 44 && control.height >= 44);
                    assert.ok(control.x >= -1 && control.y >= -1
                        && control.x + control.width <= width + 2
                        && control.y + control.height <= height + 2);
                }
            }
            if (mobile) {
                await page.locator('.runner-ready [data-input-press="jump"]').tap();
            } else {
                await page.keyboard.press('Space');
            }
            await wait(page, () => window.demianGameApplication.activeGame.model.status === 'running', 10000);
            await wait(page, () => window.demianGameApplication.activeGame.model.time > .2, 10000);
            await page.evaluate(() => {
                const g = window.demianGameApplication.activeGame;
                if (g.run.mode !== 'practice') throw Error('QA may only isolate practice gameplay');
                g.model.spawnIn = Infinity;
                g.model.obstacles = [];
            });
            await wait(page, () => {
                const g = window.demianGameApplication.activeGame;
                return g.model.y === 0 && g.model.vy === 0;
            }, 10000);
            await wait(page, () => {
                const g = window.demianGameApplication.activeGame;
                return Number(g.model.score) > 0
                    && g.scoreNode.textContent === new Intl.NumberFormat('fa-IR', {
                        useGrouping: false, minimumIntegerDigits: 5,
                    }).format(g.model.score)
                    && g.timeNode.textContent === new Intl.NumberFormat('fa-IR').format(Math.floor(g.model.time));
            }, 10000);
            if (mobile) {
                const duck = page.locator('.runner-controls__duck');
                const rect = await duck.boundingBox();
                if (!rect) {
                    const debug = await page.evaluate(() => {
                        const app = window.demianGameApplication;
                        const button = document.querySelector('.runner-controls__duck');
                        const surface = button?.closest('[data-control-surface]');
                        return {
                            sessionState: app.sessionState, modelStatus: app.activeGame?.model?.status,
                            activeGameId: app.activeGameId,
                            controlLayout: app.root.dataset.controlLayout,
                            inputContext: app.root.dataset.inputContext,
                            surfaceDisplay: surface ? getComputedStyle(surface).display : null,
                            surfaceVisibility: surface ? getComputedStyle(surface).visibility : null,
                            buttonDisplay: button ? getComputedStyle(button).display : null,
                            buttonVisibility: button ? getComputedStyle(button).visibility : null,
                            sidebarState: app.root.dataset.sidebarState,
                            buttonCount: document.querySelectorAll('.runner-controls__duck').length,
                        };
                    });
                    throw new Error('Runner duck button has no layout box: ' + JSON.stringify(debug));
                }
                const touch = await context.newCDPSession(page);
                const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
                await touch.send('Input.dispatchTouchEvent', {
                    type: 'touchStart', touchPoints: [{ x, y }],
                });
                await wait(page, () => window.demianGameApplication.activeGame.model.duck === true, 10000);
                await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            } else {
                await page.keyboard.down('ArrowDown');
                await wait(page, () => window.demianGameApplication.activeGame.model.duck === true, 10000);
                await page.keyboard.up('ArrowDown');
            }
            await wait(page, () => !window.demianGameApplication.activeGame.model.duck, 10000);
            await page.keyboard.down('Space');
            await wait(page, () => window.demianGameApplication.activeGame.model.y > 5, 10000);
            await page.keyboard.up('Space');
            await page.evaluate(() => window.demianGameApplication.pauseGame());
            await wait(page, () => window.demianGameApplication.sessionState === 'paused', 10000);
            const frozen = await page.evaluate(() => window.demianGameApplication.activeGame.model.time);
            await page.waitForTimeout(130);
            assert.equal(await page.evaluate(() => window.demianGameApplication.activeGame.model.time), frozen,
                'Game time must freeze during pause');
            await page.evaluate(() => window.demianGameApplication.resumeGame());
            await wait(page, () => window.demianGameApplication.sessionState === 'playing', 10000);
            await page.waitForFunction(
                elapsed => window.demianGameApplication.activeGame.model.time > elapsed,
                frozen, { timeout: 10000 },
            );
            await wait(page, () => window.demianGameApplication.activeGame.model.y === 0, 10000);
            await page.evaluate((playerX) => {
                const g = window.demianGameApplication.activeGame;
                if (g.run.mode !== 'practice') throw Error('QA collision only permitted in practice');
                g.model.spawnIn = Infinity;
                g.model.obstacles = [{
                    id: 9999, type: 'cactus', response: 'jump', appearance: 'coffee-crate',
                    x: playerX + 8, previousX: playerX + 8, y: 0, w: 32, h: 38,
                    scored: false, attacker: null,
                }];
            }, RUNNER_CONFIG.playerX);
            await wait(page, () => window.demianGameApplication?.sessionState === 'results', 10000);
            await page.locator('[data-screen="results"]').waitFor({ state: 'visible', timeout: 10000 });
            const final = await page.evaluate(() => {
                const g = window.demianGameApplication.activeGame;
                return {
                    score: g.model.score, passed: g.model.passed, tick: g.model.tick,
                    endReason: g.model.endReason, replayTicks: g.replay.ticks,
                    finished: g.finished,
                };
            });
            assert.equal(final.endReason, 'collision');
            assert.equal(final.finished, true);
            assert.ok(final.score > 0 && final.replayTicks > 0 && final.tick > 0);
            await page.waitForTimeout(110);
            assert.equal(await page.evaluate(() => window.demianGameApplication.activeGame.model.score),
                final.score, 'Score must stay frozen after the results screen');
            if (label === 'phone-390-portrait') {
                await page.screenshot({
                    path: resolve(output, 'dino-run-390-results.png'), animations: 'disabled',
                });
            }
            const result = page.locator('[data-screen="results"]');
            const drill = result.locator('[data-results-guided-practice]');
            const retry = result.locator('[data-shell-action="restart"]');
            assert.equal(await retry.isVisible(), true);
            assert.equal(await drill.isVisible(), true);
            assert.equal(await drill.textContent(), 'تمرین پیشنهادی · پرش و اسلاید');
            const bounds = await drill.boundingBox();
            const retryBounds = await retry.boundingBox();
            for (const box of [bounds, retryBounds]) {
                assert.ok(box && box.width >= 44 && box.height >= 44
                    && box.x >= -1 && box.x + box.width <= width + 2
                    && box.y >= -1 && box.y + box.height <= height + 2, 'Practice actions must fit without scrolling');
            }
            assert.ok(Math.abs(bounds.y - retryBounds.y) < 2, 'Practice and retry must share a row');
            if (mobile) await drill.tap();
            else { await drill.focus(); await page.keyboard.press('Enter'); }
            await wait(page, () => {
                const app = window.demianGameApplication;
                const game = app.activeGame;
                return app.sessionState === 'playing' && game.run.mode === 'practice'
                    && game.lessonStep === 'jump' && !game.lessonPanel.hidden;
            }, 35000);
            assert.equal(await result.isVisible(), false);
            assert.equal(await page.locator('[data-lesson-start]').evaluate(node => document.activeElement === node), true);
            await page.locator('[data-lesson-start]').click();
            await wait(page, () => {
                const game = window.demianGameApplication.activeGame;
                return game.lessonActive && game.model.lesson === 'jump' && game.model.tick > 0;
            }, 10000);
            await wait(page, () => {
                const game = window.demianGameApplication.activeGame;
                return game.lessonStep === 'jump' && !game.lessonActive && !game.lessonPanel.hidden;
            }, 10000);
            assert.equal(await result.isVisible(), false);
            assert.equal(await page.evaluate(() => window.demianGameApplication.activeGame.replay.ticks), 0);
            await page.locator('[data-lesson-exit]').click();
            await wait(page, () => window.demianGameApplication.activeGame.model.status === 'ready'
                && !window.demianGameApplication.activeGame.lessonStep && !window.demianGameApplication.activeGame.starting, 35000);
            await page.evaluate(playerX => {
                const game = window.demianGameApplication.activeGame;
                if (game.run.mode !== 'practice') throw Error('QA collision only permitted in practice');
                game.model.status = 'running';
                game.model.spawnIn = Infinity;
                game.model.obstacles = [{ id: 9999, type: 'cactus', response: 'jump', appearance: 'coffee-crate',
                    x: playerX + 8, previousX: playerX + 8, y: 0, w: 32, h: 38, scored: false }];
            }, RUNNER_CONFIG.playerX);
            await result.waitFor({ state: 'visible', timeout: 10000 });
            assert.equal(await drill.isVisible(), true);
            await retry.click();
            await wait(page, () => window.demianGameApplication?.activeGame?.model?.status === 'ready', 35000);
            assert.equal(await page.evaluate(() => window.demianGameApplication.activeGame.lessonStep), null);
            assert.equal(await page.evaluate(() => window.demianGameApplication.activeGame.model.score), 0);
            const ultimate = await checkUltimate(page, context, mobile);
            await page.evaluate(() => window.demianGameApplication.showMenu());
            await wait(page, () => window.demianGameApplication.sessionState === 'menu', 15000);
            assert.equal(await page.evaluate(() => window.demianGameApplication.activeGameId), null);
            assert.deepEqual(errors, [], 'Browser must not report an unhandled error');
            report.deviceTests.push({
                label, width, height, mobileEmulated: mobile, status: 'passed',
                controls: mobile ? 'touch + keyboard' : 'keyboard',
                runMode: initial.mode, serverSubmitted: false,
                score: final.score, replayTicks: final.replayTicks, trackWidth: initial.trackWidth,
                pauseFrozen: true, restartReset: true, guidedPracticeFromLoss: true, inputContext: initial.inputContext, ultimate,
            });
        } finally {
            await context.close();
        }
    }
    report.status = 'passed';
} catch (error) {
    report.status = 'failed';
    report.errors.push(error.stack ?? String(error));
} finally {
    writeFileSync(resolve(output, 'dino-run-browser.json'), JSON.stringify(report, null, 2) + '\n');
    await browser?.close().catch(() => undefined);
    if (server.listening) await new Promise(resolve => server.close(resolve));
}
if (report.status !== 'passed') {
    console.error('[Step 23] Dino Run browser acceptance failed:', report.errors);
    process.exitCode = 1;
} else {
    console.log('[Step 23] Dino Run browser acceptance passed:', report.deviceTests);
}
