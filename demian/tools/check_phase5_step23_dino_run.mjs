import assert from 'node:assert/strict';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, extname, sep } from 'node:path';
import { heliaProfileRevision } from '../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { ULTIMATE_RULES } from '../resources/js/game/games/dino-run/RunnerUltimateRules.js';

const root = resolve(process.env.DEMIAN_QA_SITE ?? resolve(import.meta.dirname, '../_site'));
const helia = process.argv.includes('--helia');
const output = process.env.DEMIAN_QA_REPORT_DIR ?? (helia ? resolve(import.meta.dirname, '../storage/app/qa/helia/dino')
    : resolve(import.meta.dirname, '../docs/phase5-step23'));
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
        'A deterministic local Ultimate injected obstacle is used to exercise the game-over screen, not ranked score submission.',
    ],
};
async function checkUltimate(page, context, mobile) {
    assert.equal(await page.locator('[data-runner-ultimate], [data-runner-mode]').count(), 0);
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
        await wait(page, () => window.demianGameApplication.activeGame.model.body.fastFall);
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await touch.detach();
    } else {
        await page.keyboard.down('ArrowDown');
        await wait(page, () => window.demianGameApplication.activeGame.model.body.fastFall);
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
    assert.equal(await result.locator('[data-results-replay], [data-shell-action="replay"]').count(), 0);
    assert.equal(await result.locator('[data-results-outcome]').textContent(), 'GAME OVER');
    assert.equal(await result.locator('[data-results-details]').evaluate(node => node.open), false);
    assert.equal(await result.locator('[data-results-stats]').isVisible(), false);
    assert.ok(await result.locator('.results-panel').evaluate(node => node.scrollHeight <= node.clientHeight + 1));
    assert.ok(await result.locator('[data-results-restart]').evaluate(node => {
        const r = node.getBoundingClientRect();
        return r.height >= 44 && r.top >= 0 && r.bottom <= innerHeight;
    }));
    await result.locator('[data-results-details] summary').click();
    assert.equal(await result.locator('[data-results-stats]').isVisible(), true);
    assert.deepEqual(await terminal(), original);
    assert.ok(await page.evaluate(() => {
        const app = window.demianGameApplication;
        return !('replay' in app.activeGame) && !('playback' in app.activeGame)
            && !('replay' in app.shell.resultsScreen.payload);
    }));
    await result.locator('[data-shell-action="restart"]').click();
    await wait(page, () => {
        const game = window.demianGameApplication.activeGame;
        return game.run?.mode === 'ultimate' && game.model.status === 'ready' && game.model.tick === 0;
    }, 35000);
    return { ...original, input: mobile ? 'touch and canvas swipe' : 'keyboard', freshRestart: true };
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
            if (helia) {
                const press = async selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
                await press('.menu-character-button');
                await page.locator('[data-character-card="builtin-helia"]').scrollIntoViewIfNeeded();
                await press('[data-select-character="builtin-helia"]');
                await wait(page, () => window.demianGameApplication.characterVisuals.activeSlug === 'helia');
                if (!mobile) await page.keyboard.press('Escape');
                await wait(page, () => document.querySelector('[data-character-manager]').dataset.sidebarState === 'collapsed');
            }
            await page.evaluate(() => window.demianGameApplication.launchGame('dino-run', { seed: 127 }));
            await wait(page, () => window.demianGameApplication?.activeGame?.model?.status === 'ready', 35000);
            const identity = helia ? await page.evaluate(() => {
                const { slug, atlas } = window.demianGameApplication.activeGame.avatar;
                const { artRevision, imageRevision, variant } = atlas.meta;
                return { slug, artRevision, imageRevision, variant };
            }) : {};
            if (helia) {
                assert.equal(identity.slug, 'helia');
                assert.equal(identity.variant, 'runner');
                const release = JSON.parse(readFileSync(resolve(root, 'release-version.json'), 'utf8'));
                assert.equal(identity.artRevision, heliaProfileRevision(release.characterRevisions.helia, identity.variant));
            }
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
                    passed: g.passedNode.textContent, trackWidth: g.trackWidth,
                    screenOverflow: document.documentElement.scrollWidth > innerWidth + 2,
                    hud: { x: score.x, y: score.y, width: score.width, height: score.height },
                    controls, inputContext: app.root.dataset.inputContext,
                    controlLayout: app.root.dataset.controlLayout,
                };
            });
            assert.equal(initial.mode, 'ultimate');
            assert.equal(initial.profile, ULTIMATE_RULES.version);
            assert.equal(initial.difficulty, 1);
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
                if (g.run.mode !== 'ultimate') throw Error('Expected local Ultimate');
                g.model.nextEncounter = Infinity;
                g.model.course = [];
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
            await page.evaluate(() => {
                const { model, run } = window.demianGameApplication.activeGame;
                if (run.mode !== 'ultimate') throw Error('Collision probe requires local Ultimate');
                model.course = [{ anchor: model.tick, pickups: [], hazards: [{
                    anchor: model.tick, response: 'jump', appearance: 'coffee-crate',
                    x: model.distance + 8, y: 0, w: 32, h: 38,
                }] }];
            });
            await wait(page, () => window.demianGameApplication?.sessionState === 'results', 10000);
            await page.locator('[data-screen="results"]').waitFor({ state: 'visible', timeout: 10000 });
            const final = await page.evaluate(() => {
                const g = window.demianGameApplication.activeGame;
                return {
                    score: g.model.score, passed: g.model.passed, tick: g.model.tick,
                    endReason: g.model.endReason,
                    finished: g.finished,
                };
            });
            assert.equal(final.endReason, 'collision');
            assert.equal(final.finished, true);
            assert.ok(final.score > 0 && final.tick > 0);
            await page.waitForTimeout(110);
            assert.equal(await page.evaluate(() => window.demianGameApplication.activeGame.model.score),
                final.score, 'Score must stay frozen after the results screen');
            if (label === 'phone-390-portrait') {
                await page.screenshot({
                    path: resolve(output, 'dino-run-390-results.png'), animations: 'disabled',
                });
            }
            await page.locator('[data-screen="results"] [data-shell-action="restart"]').click();
            await wait(page, () => window.demianGameApplication?.activeGame?.model?.status === 'ready', 35000);
            assert.equal(await page.evaluate(() => window.demianGameApplication.activeGame.model.score), 0);
            const ultimate = await checkUltimate(page, context, mobile);
            await page.evaluate(() => window.demianGameApplication.showMenu());
            await wait(page, () => window.demianGameApplication.sessionState === 'menu', 15000);
            assert.equal(await page.evaluate(() => window.demianGameApplication.activeGameId), null);
            assert.deepEqual(errors, [], 'Browser must not report an unhandled error');
            report.deviceTests.push({
                label, width, height, mobileEmulated: mobile, status: 'passed',
                controls: mobile ? 'touch + keyboard' : 'keyboard',
                ...identity, runMode: initial.mode, serverSubmitted: false,
                score: final.score, ticks: final.tick, trackWidth: initial.trackWidth,
                pauseFrozen: true, restartReset: true, inputContext: initial.inputContext, ultimate,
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
