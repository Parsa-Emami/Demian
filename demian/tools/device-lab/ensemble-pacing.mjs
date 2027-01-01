import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { runnerControls, runnerProgress, runnerSeed } from './runner-benchmark.mjs';
import { arcadeControls, arcadeGames } from './arcade-benchmark.mjs';
import { observeBrowserCadence } from './browser-cadence.mjs';
import { observeDisplay, inspectPixels } from './ensemble-display.mjs';
import { serveLoadingSite } from '../check_loading_budget.mjs';
import { practiceRoutes } from './verify-route.mjs';
import { activeMs, buildAt, describe, publish, roster, scoreLook, summarize } from './ensemble-report.mjs';

const [game, output, single, ...extra] = process.argv.slice(2);
if (!practiceRoutes.includes(game) || !output || (single !== undefined && !roster.includes(single)) || extra.length) {
    throw Error('Usage: node tools/device-lab/ensemble-pacing.mjs GAME OUTPUT_DIR [LOOK]');
}
const root = resolve(process.env.DEMIAN_QA_RELEASE_DIR ?? '../playable');
const build = buildAt(root);
const pinHigh = process.env.DEMIAN_PIN_HIGH === 'true';
const looks = single ? [single] : roster;
const directory = join(output, game);
const runner = game === 'dino-run';
const arcade = arcadeGames.includes(game);
const kind = runner ? 'runner' : game === 'boss-arena' ? 'combat'
    : ['cafe-critters', 'coffee-crash', 'cafe-drift'].includes(game) ? 'portrait' : 'world';
const server = serveLoadingSite(root);
const rows = [];
mkdirSync(directory, { recursive: true });

async function walk(page, cdp, index) {
    const stick = page.locator('[data-virtual-stick]').first();
    if (!await stick.isVisible()) await page.touchscreen.tap(188, 492);
    await stick.waitFor({ state: 'visible', timeout: 5000 });
    const box = await stick.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    const [dx, dy] = [[25, 0], [0, 26], [-25, 0], [0, -26], [20, 18], [-18, -20]][index % 6];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy, id: 1 }] });
    await page.waitForTimeout(4200);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(800);
}

function sampleLook(kind) {
    const app = window.demianGameApplication, scene = app.activeGame;
    const look = app.characterVisuals.activeSlug;
    const model = scene.model;
    if (scene.renderFailureCount || app.leaderboards.connected || document.documentElement.dataset.lookReady !== look) {
        throw Error('Unexpected Practice state');
    }
    const shared = { game: app.activeGameId, state: app.sessionState, look,
        rig: app.characterVisuals.activeSlug, activeMs: app.deviceQa.session.activeMs };
    if (kind === 'runner') return { ...shared, character: scene.avatar.slug, seed: scene.run.seed,
        tick: model.tick, passed: model.passed };
    if (app.activeGameId === 'open-world') {
        const chunks = scene.chunkManager.stats();
        return { ...shared, character: scene.characterManager.activeEntity.character.slug, loaded: chunks.loaded, limit: chunks.maxLoadedChunks };
    }
    const character = kind === 'portrait' ? document.querySelector('[data-player-portrait]')?.dataset.playerPortrait
        : (scene.avatar ?? scene.avatars?.player)?.slug;
    return { ...shared, character, progress: model.tick ?? model.playedSeconds ?? model.elapsed ?? model.score };
}

async function record(browser, look) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
        hasTouch: true, isMobile: true, serviceWorkers: 'block', reducedMotion: 'no-preference' });
    const errors = [], samples = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    page.setDefaultTimeout(15000);
    try {
        const cdp = await page.context().newCDPSession(page);
        await page.goto('http://127.0.0.1:' + server.address().port + '/play.html?deviceQa=1&measure=1&look=' + look,
            { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(slug => window.demianGameApplication?.sessionState === 'menu'
            && window.demianGameApplication.characterVisuals.activeSlug === slug && document.documentElement.dataset.lookReady === slug, look);
        if (pinHigh) await page.evaluate(() => window.demianGameApplication.settings.update({ quality: 'high' }));
        const panel = page.locator('[data-device-qa] summary');
        await panel.tap();
        await page.locator('[data-qa-device]').fill('Chromium software emulation · ' + look);
        await page.locator('[data-qa-field]').check();
        await page.locator('[data-qa-start]').tap();
        await panel.tap();

        let round = 0, controls, actions = 0;
        async function start() {
            await page.evaluate(async ({ id, seed, restart }) => {
                const app = window.demianGameApplication;
                if (app.leaderboards.connected) throw Error('Practice only');
                const options = id === 'dino-run' ? { seed, restart } : { forceReload: restart, restart };
                await app.launchGame(id, options);
            }, { id: game, seed: runnerSeed, restart: round > 0 });
            await page.waitForFunction(() => window.demianGameApplication.firstPlayableFrame.last);
            controls = runner ? runnerControls(page, cdp) : arcade ? arcadeControls(page, cdp, game) : null;
            if (controls) await controls.startRound();
            round++;
        }

        const density = await page.evaluateHandle(observeDisplay);
        const observer = await page.evaluateHandle(observeBrowserCadence);
        await start();
        const deadline = performance.now() + 95_000;
        for (;;) {
            assert.ok(performance.now() < deadline, 'Insufficient active gameplay');
            const sample = await page.evaluate(sampleLook, kind);
            assert.ok(['playing', 'results'].includes(sample.state));
            if (runner) {
                assert.equal(sample.seed, runnerSeed);
                Object.assign(sample, runnerProgress(sample, samples.at(-1), activeMs / 1000));
            }
            if (arcade) {
                controls.record(sample);
                sample.actions += actions;
            }
            sample.round = round;
            samples.push(sample);
            if (sample.activeMs >= activeMs && (!runner || sample.remaining <= 0)) break;
            if (sample.state === 'results') {
                if (runner) await controls.release();
                else actions = sample.actions;
                await start();
            }
            if (runner) await controls.playUntil(sample.activeMs + Math.min(6000, Math.max(1000, sample.remaining * 1000)));
            else if (arcade) {
                if (sample.state !== 'results') await controls.step(sample);
            } else await walk(page, cdp, samples.length - 1);
        }
        if (runner) await controls.release();
        const { display, cadence, report } = await page.evaluate(({ density, observer }) => {
            const qa = window.demianGameApplication.deviceQa;
            qa.stopRecording();
            return { display: density.stop(), cadence: observer.stop(), report: qa.session.report() };
        }, { density, observer });
        const pixels = await page.evaluate(inspectPixels);
        return { build, game, look, samples, report, cadence, errors, browser: browser.version(), pinHigh, display, pixels,
            renderer: 'software', physicalPhoneVerified: false };
    } finally {
        await page.close();
    }
}

let browser;
try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE,
        args: ['--disable-dev-shm-usage', '--disable-gpu'] });
    console.log('::group::' + game + ' · ' + build.releaseId + ' · ' + looks.length + ' looks · '
        + (pinHigh ? 'explicit High' : 'default settings') + ' · Chromium ' + browser.version());
    console.log('Game | Look | Result | Seconds | FPS | Mean ms | Median ms | p95 ms | p99 ms | Worst ms | CPU p95 ms | RAF/s | Slow | Rounds | Logical grid | Ratio | Tier | Level | Density');
    for (const look of looks) {
        let run;
        const path = join(directory, look + '.json');
        try {
            run = await record(browser, look);
            const result = scoreLook(run, game, look, build);
            writeFileSync(path, JSON.stringify(run));
            rows.push(result);
            console.log('Recorded ' + rows.length + '/' + looks.length + ' · ' + describe(result));
        } catch (error) {
            const failure = { game, look, status: 'incomplete', error: error.message };
            writeFileSync(path, JSON.stringify({ ...run, ...failure }));
            rows.push(failure);
            console.error(game, look, error);
        }
    }
    console.log('::endgroup::');
    publish(summarize(rows, [game], looks, build), directory, 'summary.json');
} finally {
    await browser?.close();
    server.close();
}
