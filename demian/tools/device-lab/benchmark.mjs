import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { runnerControls, runnerProgress, runnerSeed } from './runner-benchmark.mjs';
import { arcadeControls, arcadeGames } from './arcade-benchmark.mjs';
import { observeBrowserCadence } from './browser-cadence.mjs';
import { serveLoadingSite } from '../check_loading_budget.mjs';
import { evaluateDeviceQaTargets } from '../../resources/js/game/performance/DeviceQaTargets.js';

const [profile = 'phone', output, duration = '900', ...flags] = process.argv.slice(2);
const seconds = Number(duration);
const gameId = flags.find(flag => flag.startsWith('--game='))?.slice(7) ?? 'open-world';
const strict = flags.includes('--strict');
const runner = gameId === 'dino-run';
const arcade = arcadeGames.includes(gameId);
if (!['phone', 'desktop'].includes(profile) || !output || !Number.isInteger(seconds) || seconds < 9
    || seconds > 1800 || (!arcade && !runner && gameId !== 'open-world')
    || flags.some(flag => flag !== '--strict' && flag !== '--game=' + gameId)
    || new Set(flags).size !== flags.length) {
    throw Error('Usage: node tools/device-lab/benchmark.mjs phone|desktop output.json [9–1800 seconds] [--game=game-id] [--strict]');
}

async function travel(page, index) {
    await page.evaluate(async index => {
        const game = window.demianGameApplication.activeGame;
        const manager = game.characterManager;
        const slug = index % 2 ? 'hannaneh' : 'helia';
        if (manager.activeEntity.character.slug !== slug) {
            await manager.select(manager.characters.find(row => row.slug === slug).id, { hydrateRoster: false });
        }
        if (manager.activeEntity.character.slug !== slug) throw Error('Character switch failed.');
        const points = game.manifest.savePoints;
        const point = points[index % points.length];
        game.savePoints.activate(point.id);
        if (!await game.fastTravel(point)) throw Error('Fast travel failed.');
        await game.chunkManager.whenIdle();
    }, index);
}

async function move(page, cdp, index) {
    const moves = [[25, 0], [0, 26], [-25, 0], [0, -26], [20, 18], [-18, -20]];
    const [dx, dy] = moves[index % moves.length];
    const keys = [dx > 0 && 'ArrowRight', dx < 0 && 'ArrowLeft', dy > 0 && 'ArrowDown', dy < 0 && 'ArrowUp'].filter(Boolean);
    if (cdp) {
        const stick = page.locator('[data-virtual-stick]').first();
        if (!await stick.isVisible()) await page.touchscreen.tap(188, 492);
        await stick.waitFor({ state: 'visible', timeout: 5000 });
        const box = await stick.boundingBox();
        const x = box.x + box.width / 2, y = box.y + box.height / 2;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy, id: 1 }] });
    } else for (const key of keys) await page.keyboard.down(key);
    await page.waitForTimeout(6000);
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else for (const key of keys) await page.keyboard.up(key);
    await page.waitForTimeout(3000);
}

const mobile = profile === 'phone';
const viewport = mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 };
const deviceScaleFactor = mobile ? 2 : 1;
const server = serveLoadingSite(resolve(process.env.DEMIAN_QA_RELEASE_DIR ?? '_site'));
let browser;
try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE,
        args: ['--disable-dev-shm-usage', '--disable-gpu'] });
    const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile, deviceScaleFactor, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/?deviceQa=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
    const cdp = mobile ? await context.newCDPSession(page) : null;
    const controls = runner ? runnerControls(page, cdp) : arcade ? arcadeControls(page, cdp, gameId) : null;
    const activate = selector => page.locator(selector)[mobile ? 'tap' : 'click']();
    const panel = '[data-device-qa] summary';
    await activate(panel);
    await page.locator('[data-qa-device]').fill('Chromium software emulation ' + profile);
    await activate('[data-qa-start]');
    await activate(panel);
    await page.evaluate(async ({ gameId, runnerSeed }) => {
        const app = window.demianGameApplication;
        if (app.leaderboards.connected) throw Error('Practice only');
        await app.launchGame(gameId, gameId === 'dino-run' ? { seed: runnerSeed } : {});
    }, { gameId, runnerSeed });
    await page.waitForFunction(() => window.demianGameApplication.firstPlayableFrame.last);
    if (controls) await controls.startRound();
    const observer = await page.evaluateHandle(observeBrowserCadence);
    const start = performance.now(), samples = [];
    const timeout = seconds + (runner || arcade ? Math.max(150, seconds / 3) : 150);
    for (let i = 0; ; i++) {
        assert.ok(performance.now() - start < timeout * 1000, 'Inactive gameplay');
        const sample = await page.evaluate(probe => {
            const app = window.demianGameApplication, game = app.activeGame;
            const qa = app.deviceQa.session.report();
            const shared = { cadence: probe.snapshot(), state: app.sessionState, gameId: app.activeGameId,
                activeMs: qa.activeGameplayMs, fps: qa.averageRenderedFps, p95: qa.frameIntervalMs.p95,
                dimensions: app.rendererService.logicalDimensions(),
                spriteBytes: app.characterVisuals.memorySnapshot().cacheBytesEstimated };
            if (app.activeGameId === 'dino-run') return { ...shared, character: game.avatar.slug,
                seed: game.run.seed, tick: game.model.tick,
                passed: game.model.passed, endReason: game.model.endReason };
            if (app.activeGameId !== 'open-world') {
                const model = game.model;
                const character = (game.avatar ?? game.avatars?.player)?.slug
                    ?? document.querySelector('[data-player-portrait]')?.dataset.playerPortrait;
                if (character !== app.characterVisuals.activeSlug || game.renderFailureCount) throw Error('Arcade render mismatch');
                return { ...shared, character, status: model.status ?? (game.active ? 'running' : 'over'),
                    progress: model.tick ?? model.playedSeconds ?? model.elapsed ?? model.score };
            }
            const chunks = game.chunkManager.stats();
            return { ...shared, character: game.characterManager.activeEntity.character.slug,
                loaded: chunks.loaded, limit: chunks.maxLoadedChunks };
        }, observer);
        assert.equal(sample.gameId, gameId);
        let remaining = seconds - sample.activeMs / 1000;
        if (runner) {
            assert.equal(sample.seed, runnerSeed);
            assert.ok(['playing', 'results'].includes(sample.state));
            const progress = runnerProgress(sample, samples.at(-1), seconds);
            sample.runningTicks = progress.runningTicks;
            sample.runningSeconds = progress.runningSeconds;
            remaining = progress.remaining;
        } else if (arcade) {
            assert.ok(['playing', 'results'].includes(sample.state));
            controls.record(sample, samples.at(-1));
            remaining = seconds - sample.playingMs / 1000;
        } else {
            assert.equal(sample.state, 'playing');
            assert.ok(sample.loaded <= sample.limit);
        }
        samples.push(sample);
        if (i % 5 === 0) console.log(Math.floor(sample.activeMs / 1000), sample.character, sample.fps?.toFixed(2), sample.p95);
        if (remaining <= 0 && i > 0) break;
        if (runner) {
            if (sample.state === 'results') await controls.nextRound();
            await controls.playUntil(sample.activeMs + Math.min(9000, Math.max(1000, remaining * 1000)));
            continue;
        }
        if (arcade) {
            await controls.step(sample);
            continue;
        }
        if (i && i % 5 === 0) await travel(page, i / 5);
        await move(page, cdp, i);
    }
    if (runner) await controls.release();
    const cadence = await observer.evaluate(probe => probe.stop());
    await observer.dispose();
    await activate(panel);
    await activate('[data-qa-stop]');
    const pending = page.waitForEvent('download');
    await activate('[data-qa-download]');
    const report = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
    const targets = evaluateDeviceQaTargets(report);
    const run = { gameId, report, targets, samples, cadence, errors, profile, viewport, deviceScaleFactor,
        browser: browser.version(), renderer: 'software', physicalPhoneVerified: false };
    await writeFile(output, JSON.stringify(run, null, 2), { flag: 'wx' });
    console.log(report.averageRenderedFps, report.frameIntervalMs, targets.checks.sustained60.status);
    assert.deepEqual(errors, []);
    if (mobile) assert.ok(report.eventToRenderSubmissionMs.count > 0);
    if (seconds >= 120) assert.deepEqual(new Set(samples.map(s => s.character)), new Set(['helia', 'hannaneh']));
    assert.ok(report.activeGameplayMs >= seconds * 1000);
    assert.ok(report.targetSegments.length && report.targetSegments.every(s => s.context === gameId + ':high' && s.targetFps === 60));
    assert.deepEqual(report.frameRates.map(row => row.targetFps), [60]);
    if (runner) assert.ok(samples.some(s => s.passed > 0), 'No hazards cleared');
    if (arcade) {
        assert.ok(samples.some(s => s.actions > 0 && s.progress > 0), 'Missing arcade gameplay');
        assert.ok(samples.at(-1).playingMs >= seconds * 1000);
    }
    if (strict) assert.equal(targets.checks.sustained60.status, 'within-target');
} finally {
    await browser?.close();
    server.close();
}
