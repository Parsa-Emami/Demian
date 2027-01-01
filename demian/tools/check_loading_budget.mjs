import assert from 'node:assert/strict';
import { GAME_CATALOG } from '../resources/js/game/catalog/GameCatalog.js';
import { BOSS_ARENA_ART, BOSS_ARENA_ID } from '../resources/js/game/combat/CombatPreview.js';
import { offlineGameIds } from './offline_pack_manifest.mjs';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { chromium, errors as playwrightErrors } from 'playwright';
import { releaseCastForMarkup } from '../resources/js/game/characters/ReleaseCast.js';

const root = resolve(import.meta.dirname, '../_site');
const output = resolve(import.meta.dirname, '../docs/loading-budget');
export const loadingBudgetMs = 3000;
export const loadingNetwork = Object.freeze({ downMbps: 8, upMbps: 2, latencyMs: 80, cpuSlowdown: 2 });
export { serve as serveLoadingSite, session as loadingSession, launch as timeGameLaunch };
export function loadingGameIds(manifest, preview) {
    const ids = offlineGameIds(manifest);
    assert.deepEqual(ids.filter(id => id !== BOSS_ARENA_ID), GAME_CATALOG.filter(game => game.available).map(game => game.id));
    if (['0', '1'].includes(preview)) assert.equal(ids.includes(BOSS_ARENA_ID), preview === '1', 'Unexpected Boss Arena availability');
    return ids;
}
const profiles = [{ name: 'phone', width: 390, height: 844, mobile: true },
    { name: 'desktop', width: 1366, height: 768, mobile: false }];
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
    '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const report = { schema: 1, status: 'pending', budgetMs: loadingBudgetMs, physicalDeviceVerified: false,
    liveHostVerified: false, ranked: false, network: loadingNetwork,
    evidence: 'Fresh Chromium contexts, uncompressed HTTP, launch press through Canvas presentation. Boss Arena includes pressing Start and rendering a running combat tick. No hardware scanout claim.',
    baseline: [], candidate: [], failures: [] };

function serve(directory) {
    return createServer((req, res) => {
        try {
            const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
            if (path.includes('\\') || path.split('/').includes('..')) throw Error('path');
            const file = resolve(directory, path.replace(/^\/+/, '') || 'index.html');
            if (!file.startsWith(directory + sep) || !statSync(file).isFile()) throw Error('missing');
            res.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
            res.setHeader('Content-Security-Policy', "connect-src 'self'");
            if (file.endsWith('index.html')) res.end(readFileSync(file, 'utf8')
                .replace(/(<meta name="demian-arcade-api" content=")[^"]*"/, '$1"')
                .replace(/(<meta name="demian-ops-client" content=")[^"]*"/, '$1off"'));
            else createReadStream(file).on('error', () => res.destroy()).pipe(res);
        } catch { res.writeHead(404); res.end(); }
    });
}

async function session(browser, origin, profile, initialSlug, operation, { retryNavigation = true } = {}) {
    const url = origin + '/?startupQa=1';
    const contextOptions = { viewport: { width: profile.width, height: profile.height },
        isMobile: profile.mobile, hasTouch: profile.mobile, deviceScaleFactor: profile.mobile ? 2 : 1,
        serviceWorkers: 'block' };
    for (let navigationAttempts = 1; ; navigationAttempts++) {
        const context = await browser.newContext(contextOptions);
        try {
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            if (browser.browserType().name() === 'chromium') {
                const cdp = await context.newCDPSession(page);
                await cdp.send('Network.enable');
                await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: loadingNetwork.latencyMs,
                    downloadThroughput: loadingNetwork.downMbps * 1024 * 1024 / 8,
                    uploadThroughput: loadingNetwork.upMbps * 1024 * 1024 / 8 });
                await cdp.send('Emulation.setCPUThrottlingRate', { rate: loadingNetwork.cpuSlowdown });
            }
            await page.addInitScript(slug => {
                localStorage.setItem('demian.character.slug.v1', slug);
                window.__budgetImages = new Map();
                const draw = CanvasRenderingContext2D.prototype.drawImage;
                CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
                    const result = draw.call(this, image, ...args);
                    if (image === window.demianGameApplication?.activeGame?.caspian?.active?.sheets?.[0]) {
                        if (!window.__budgetImages.has('caspian:arcade')) window.__budgetImages.set('caspian:arcade', performance.now());
                    } else if (image instanceof HTMLImageElement && image.naturalWidth) {
                        const path = new URL(image.src, document.baseURI).pathname;
                        if (!window.__budgetImages.has(path)) window.__budgetImages.set(path, performance.now());
                    }
                    return result;
                };
            }, initialSlug);
            let receivedDocument = false;
            const observeDocument = response => {
                if (response.url() === url && response.request().isNavigationRequest()) receivedDocument = true;
            };
            page.on('response', observeDocument);
            let documentResponse;
            try {
                documentResponse = await page.goto(url, { waitUntil: 'commit', timeout: 30000 });
            } catch (error) {
                const retry = retryNavigation && navigationAttempts === 1 && error instanceof playwrightErrors.TimeoutError
                    && !receivedDocument && errors.length === 0;
                if (!retry) throw error;
                console.warn('[Loading budget] Startup document did not respond. Retrying in a fresh context.',
                    { profile: profile.name, initialSlug });
                continue;
            } finally {
                page.off('response', observeDocument);
            }
            assert.ok(documentResponse?.ok(), 'Startup document returned HTTP ' + (documentResponse?.status() ?? 'no response'));
            await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu', null, { timeout: 30000 });
            const menuMs = await page.evaluate(() => window.demianGameApplication.startupDiagnostics.report().page.menuReadyAtMs);
            await page.evaluate(mobile => {
                const app = window.demianGameApplication;
                if (app.leaderboards.connected) throw Error('Production API must be disabled');
                if (!mobile) app.performanceProfile.tier = 'high';
                window.__budgetFrames = 0;
                const present = app.rendererService.present.bind(app.rendererService);
                app.rendererService.present = (...args) => {
                    const result = present(...args);
                    if (result === true) window.__budgetFrames++;
                    return result;
                };
            }, profile.mobile);
            const rows = await operation(page);
            assert.deepEqual(errors, [], 'Browser errors');
            return { menuMs, navigationAttempts, ...rows };
        } finally { await context.close(); }
    }
}

export async function measureGameLaunch(page, game, mobile, timeout) {
    const button = page.locator('[data-game-card="' + game + '"] [data-game-launch]');
    const arena = game === BOSS_ARENA_ID;
    const gesture = mobile ? 'tap' : 'click';
    const previousSequence = await button.evaluate((element, { game, arena }) => {
        const app = window.demianGameApplication;
        const previous = app.firstPlayableFrame.sequence;
        const times = window.__launchTimes = {};
        window.__budgetStart = null;
        element.addEventListener('pointerdown', event => {
            if (!event.isTrusted) return;
            window.__budgetStart = performance.now();
            window.__budgetImages?.clear();
        }, { capture: true, once: true });
        const unsubscribe = app.eventBus.on('game:first-playable-frame', frame => {
            if (frame.gameId !== game || frame.sequence <= previous || window.__budgetStart === null) return;
            unsubscribe();
            times.entryMs = performance.now() - window.__budgetStart;
            if (!arena) {
                times.firstMs = times.entryMs;
                return;
            }
            const fight = app.activeGame;
            const start = document.querySelector('[data-boss-entry] [data-boss-start]');
            start.addEventListener('pointerdown', event => {
                if (!event.isTrusted) return;
                times.startPressMs = performance.now() - window.__budgetStart;
            }, { capture: true, once: true });
            const render = fight.render;
            fight.render = function (...args) {
                const before = app.rendererService.presentedFrames;
                const rendered = render.apply(this, args);
                if (rendered !== false && app.rendererService.presentedFrames > before
                    && Number.isFinite(times.startPressMs) && this.running && this.model.tick > 0
                    && this.model.status === 'playing' && app.activeGame === this && app.sessionState === 'playing'
                    && app.shell.loadingScreen.element.hidden && this.hud.form.hidden && !this.hud.status.hidden) {
                    times.firstMs = performance.now() - window.__budgetStart;
                    times.combatLoadMs = times.firstMs - times.startPressMs;
                    times.combatTick = this.model.tick;
                    this.render = render;
                }
                return rendered;
            };
        });
        return previous;
    }, { game, arena });
    await button[gesture]({ timeout });
    const ready = await page.waitForFunction(({ game, previousSequence, arena }) => {
        const app = window.demianGameApplication;
        const frame = app.firstPlayableFrame.last;
        if (frame?.gameId !== game || !(frame.sequence > previousSequence) || app.sessionState !== 'playing'
            || !app.shell.loadingScreen.element.hidden) return false;
        if (!arena) return true;
        const start = document.querySelector('[data-boss-entry] [data-boss-start]');
        if (!start || start.disabled || !start.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
        const box = start.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) {
            start.scrollIntoView({ block: 'center', behavior: 'instant' });
            return false;
        }
        return start.contains(document.elementFromPoint(x, y)) && { x, y };
    }, { game, previousSequence, arena }, { timeout });
    if (arena) {
        const { x, y } = await ready.jsonValue();
        if (mobile) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
        await page.waitForFunction(() => window.__launchTimes.combatTick > 0, null, { timeout });
    }
    await ready.dispose();
    const times = await page.evaluate(() => window.__launchTimes);
    assert.ok(Number.isFinite(times.firstMs) && times.firstMs >= times.entryMs, 'Missing launch-to-presentation timing');
    return times;
}

async function launch(page, game, profile, mode, runner = '/cafe-runner-v1/arcade-preview.webp') {
    await page.locator('[data-screen="cafe-menu"] [data-shell-action="play"]').click();
    const times = await measureGameLaunch(page, game, profile.mobile, 25000);
    const environments = game === BOSS_ARENA_ID ? ['/' + BOSS_ARENA_ART.background]
        : game === 'cafe-drift' ? [await page.evaluate(() => new URL(window.demianGameApplication.activeGame.renderer.terrace.src).pathname)]
        : game === 'dino-run' ? [runner, 'caspian:arcade']
        : ['/polished-v1/preview.webp'];
    await page.waitForFunction(suffixes => [...window.__budgetImages.keys()].some(path => suffixes.some(suffix => path.endsWith(suffix))),
        environments, { timeout: 25000 });
    return page.evaluate(({ environments, times, mode }) => {
        const app = window.demianGameApplication;
        const [backdrop, drawnAt] = [...window.__budgetImages].find(([path]) => environments.some(suffix => path.endsWith(suffix)));
        const environmentMs = drawnAt - window.__budgetStart;
        const diagnostic = app.startupDiagnostics.report().gameStarts.at(-1);
        return { mode, ...times, backdrop, backdropAtEntry: environmentMs <= times.entryMs, environmentMs: Math.max(times.firstMs, environmentMs),
            stages: diagnostic, qualityTier: app.performanceProfile.tier,
            requests: performance.getEntriesByType('resource').filter(row => row.startTime >= window.__budgetStart)
                .map(row => ({ path: new URL(row.name).pathname, bytes: row.encodedBodySize, ms: row.duration })) };
    }, { environments, times, mode });
}

async function measure(browser, directory, label) {
    const server = serve(directory);
    const manifest = JSON.parse(readFileSync(resolve(directory, 'build/manifest.json'), 'utf8'));
    const games = loadingGameIds(manifest, label === 'candidate' ? process.env.VITE_DEMIAN_COMBAT_PREVIEW : undefined);
    const slugs = label === 'candidate' ? releaseCastForMarkup(readFileSync(resolve(directory, 'index.html'), 'utf8'))
        : JSON.parse(readFileSync(resolve(directory, 'characters.json'), 'utf8')).data.map(character => character.slug);
    await new Promise(done => server.listen(0, '127.0.0.1', done));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const target = report[label];
    const runner = label === 'baseline' && !existsSync(resolve(directory, 'assets/environments/cafe-runner-v1/arcade-preview.webp'))
        ? '/cafe-runner-v1/interior.webp' : undefined;
    try {
        for (const profile of profiles) {
            for (const game of games) for (let sample = 0; sample < 2; sample++) {
                const slug = slugs[sample % slugs.length];
                const row = { type: 'game', profile: profile.name, game, sample, slug };
                try {
                    Object.assign(row, await session(browser, origin, profile, slug, async page => {
                        assert.equal(await page.evaluate(() => window.demianGameApplication.characterVisuals.activeSlug), slug);
                        const cold = await launch(page, game, profile, 'cold', runner);
                        await page.evaluate(() => window.demianGameApplication.showMenu());
                        const warm = await launch(page, game, profile, 'warm', runner);
                        if (sample === 0) await page.screenshot({ path: resolve(output, label + '-' + profile.name + '-' + game + '.png') });
                        return { cold, warm };
                    }));
                    row.passed = [row.menuMs, row.cold.firstMs, row.cold.environmentMs,
                        row.warm.firstMs, row.warm.environmentMs].every(ms => Number.isFinite(ms) && ms < loadingBudgetMs);
                    if (label === 'candidate' && (!row.cold.backdropAtEntry || !row.warm.backdropAtEntry)) {
                        row.passed = false;
                        row.error = 'Missing backdrop at the first playable frame';
                    }
                } catch (error) { row.passed = false; row.error = String(error); }
                target.push(row);
                writeFileSync(resolve(output, 'results.json'), JSON.stringify(report, null, 2) + '\n');
                const timing = sample => sample && { backdropAtEntry: sample.backdropAtEntry, entryMs: sample.entryMs, startPressMs: sample.startPressMs,
                    combatLoadMs: sample.combatLoadMs, combatTick: sample.combatTick, firstMs: sample.firstMs,
                    environmentMs: sample.environmentMs };
                console.log('[Loading budget]', label, JSON.stringify({ ...row, cold: timing(row.cold), warm: timing(row.warm) }));
            }
            for (const slug of slugs) {
                const row = { type: 'character-switch', profile: profile.name, slug };
                try {
                    Object.assign(row, await session(browser, origin, profile, slugs.find(other => other !== slug) ?? 'retired', async page => {
                        await page.evaluate(async () => {
                            const app = window.demianGameApplication;
                            app.eventBus.on('game:first-playable-frame', () => {
                                app.activeGame.characterManager.hydrationGeneration++;
                                app.characterVisuals.cancelBackgroundLoads();
                            });
                            await app.launchGame('open-world');
                        });
                        await page.waitForFunction(() => window.demianGameApplication.firstPlayableFrame.last);
                        return page.evaluate(async slug => {
                            const app = window.demianGameApplication;
                            const manager = app.activeGame.characterManager;
                            const record = manager.characters.find(row => row.slug === slug);
                            const started = performance.now();
                            await manager.select(record.id, { hydrateRoster: false });
                            const frame = window.__budgetFrames;
                            await new Promise(resolve => {
                                const deadline = performance.now() + 10000;
                                const check = () => window.__budgetFrames > frame || performance.now() > deadline ? resolve() : requestAnimationFrame(check);
                                requestAnimationFrame(check);
                            });
                            if (window.__budgetFrames <= frame) throw Error('Character presentation timed out');
                            const entity = manager.activeEntity;
                            if (entity.character.slug !== slug || !entity.texture?.image?.naturalWidth) throw Error('Character art missing');
                            return { durationMs: performance.now() - started, variant: entity.runtimeSpriteVariant,
                                requests: performance.getEntriesByType('resource').filter(row => row.startTime >= started)
                                    .map(row => ({ path: new URL(row.name).pathname, bytes: row.encodedBodySize, ms: row.duration })) };
                        }, slug);
                    }));
                    row.passed = Number.isFinite(row.durationMs) && row.durationMs < loadingBudgetMs;
                } catch (error) { row.passed = false; row.error = String(error); }
                target.push(row);
                writeFileSync(resolve(output, 'results.json'), JSON.stringify(report, null, 2) + '\n');
                console.log('[Loading budget]', label, JSON.stringify({ ...row, requests: undefined }));
            }
        }
    } finally { await new Promise(done => server.close(done)); }
    assert.equal(target.length, profiles.length * (games.length * 2 + slugs.length));
}

if (import.meta.filename === resolve(process.argv[1] ?? '.')) {
    mkdirSync(output, { recursive: true });
    let browser;
    try {
        browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
            ...(process.env.DEMIAN_CHROMIUM_PATH ? { executablePath: process.env.DEMIAN_CHROMIUM_PATH } : {}) });
        if (process.env.DEMIAN_FIRST_FRAME_BASELINE) await measure(browser, resolve(process.env.DEMIAN_FIRST_FRAME_BASELINE), 'baseline');
        await measure(browser, root, 'candidate');
        report.failures = report.candidate.filter(row => !row.passed).map(({ type, profile, game, slug, sample, error }) =>
            ({ type, profile, game, slug, sample, error }));
        assert.deepEqual(report.failures, [], 'Every cold/warm launch, environment and character switch must be below 3 seconds');
        report.status = 'passed';
    } catch (error) { report.status = 'failed'; report.error = String(error); process.exitCode = 1; }
    finally {
        await browser?.close();
        writeFileSync(resolve(output, 'results.json'), JSON.stringify(report, null, 2) + '\n');
        console.log('[Loading budget result]', report.status, JSON.stringify(report.failures));
    }
}
