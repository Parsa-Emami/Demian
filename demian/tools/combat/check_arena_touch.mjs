import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { INPUT } from '../../resources/js/game/combat/CombatRules.js';
import { loadingNetwork, serveLoadingSite } from '../check_loading_budget.mjs';
import { trackHeliaCrops } from '../qa/track_helia_crops.mjs';

const { values } = parseArgs({ options: {
    trials: { type: 'string', default: '100' }, profile: { type: 'string', default: 'both' },
} });
const trials = Number(values.trials);
assert.ok(Number.isInteger(trials) && trials > 0 && trials <= 100, 'Use --trials 1 through 100 per viewport');
const profiles = { android: { width: 360, height: 800 }, iphone: { width: 390, height: 844 } };
assert.ok(values.profile === 'both' || Object.hasOwn(profiles, values.profile), 'Use --profile android, iphone or both');
const site = resolve(process.env.DEMIAN_QA_SITE ?? resolve(import.meta.dirname, '../../_site'));
const output = resolve(process.env.DEMIAN_QA_REPORT_DIR ?? resolve(import.meta.dirname, '../../storage/app/qa/combat'));
const release = JSON.parse(await readFile(resolve(site, 'release-version.json')));
const report = {
    schema: 1, status: 'pending', version: release.version, sourceCommit: release.sourceCommit, releaseId: release.releaseId,
    trialsPerViewport: trials, profile: values.profile, fullRun: trials === 100 && values.profile === 'both',
    physicalDeviceVerified: false, network: loadingNetwork, profiles: [],
    method: 'Chromium CDP two-finger touch in a new Practice round per trial. A real joystick movement precedes the second finger. Latency ends at simulation acceptance or game canvas render, not display scanout.',
};

function installObservers() {
    const app = window.demianGameApplication;
    const game = app.activeGame;
    if (!app.gameplayQuality?.lightTouches || !game.referenceAnimation?.pack.classicContours) {
        throw Error('This export requires the opt-in gameplay probe and the classic combat renderer');
    }
    const light = '[data-boss-touch] [data-input-press="light"]';
    const state = window.arenaTouchObservation = { current: null };
    window.addEventListener('pointerdown', event => {
        const row = state.current;
        if (!row || !event.target.closest(light)) return;
        const { player, tick, rules, status } = game.model;
        row.pointers++;
        row.trustedSecondary = event.isTrusted && event.pointerType === 'touch' && !event.isPrimary;
        row.inputAtMs = event.timeStamp;
        row.atX = player.x;
        row.legal = game.running && status === 'playing' && !player.attack && !player.charge && !player.guard
            && !player.buffer && !player.y && !player.vy && player.stamina >= rules.moves.light.stamina
            && tick >= player.hurtUntil && tick >= player.landingUntil && tick >= player.dodgeUntil;
    }, { capture: true, passive: true });
    window.addEventListener('touchstart', event => {
        if (state.current && event.target.closest(light)) {
            state.current.twoTouches = event.isTrusted && event.touches.length === 2;
        }
    }, { capture: true, passive: true });
    const ctx = game.context.renderer.bufferContext;
    const draw = ctx.drawImage;
    ctx.drawImage = function (source, ...args) {
        const result = draw.call(this, source, ...args);
        const row = state.current;
        if (!row?.pointers || row.drawMs != null || args.length !== 8) return result;
        const head = window.heliaCombatHeads.get(source);
        if (!head || head.source !== game.avatar.texture.image) return result;
        const sample = game.referenceAnimation.sample();
        const attack = game.model.player.attack;
        if (sample.id !== 'light-1' || attack?.move.id !== 'light') return result;
        row.drawMs = performance.now();
        row.drawTick = game.model.tick;
        row.attackTick = attack.startedAt;
        row.drawDirection = sample.direction;
        row.drawFrame = sample.frame;
        return result;
    };
}

function armTrial(sign) {
    const app = window.demianGameApplication;
    const game = app.activeGame;
    if (game.objectives.mode !== 'practice' || game.avatar.slug !== 'helia' || game.model.player.attack) {
        throw Error('Expected a new Helia practice round');
    }
    const point = (selector, min, id) => {
        const box = document.querySelector('[data-boss-touch] ' + selector).getBoundingClientRect();
        if (box.width < min || box.height < min || box.left < 0 || box.top < 0
            || box.right > innerWidth || box.bottom > innerHeight) throw Error('Bad target ' + selector);
        return { x: box.x + box.width / 2, y: box.y + box.height / 2, id };
    };
    const center = point('[data-virtual-stick]', 64, 1);
    const width = document.querySelector('[data-boss-touch] [data-virtual-stick]').getBoundingClientRect().width;
    const commands = [];
    const step = game.model.step.bind(game.model);
    game.model.step = mask => {
        commands[game.model.tick] = mask;
        return step(mask);
    };
    window.arenaTouchObservation.current = {
        commands,
        sign, seed: game.model.seed, originX: game.model.player.x, pointers: 0,
        before: app.gameplayQuality.lightTouches().length,
    };
    return { center, side: { ...center, x: center.x + sign * .34 * width },
        light: point('[data-input-press="light"]', 44, 2) };
}

function finishTrial() {
    const app = window.demianGameApplication;
    const game = app.activeGame;
    const row = window.arenaTouchObservation.current;
    window.arenaTouchObservation.current = null;
    const touches = app.gameplayQuality.lightTouches().slice(row.before);
    const released = app.input.virtualHeld.size === 0 && app.input.activeTouchStick().value.magnitude === 0;
    return { ...row, released, touchCount: touches.length, touch: touches[0] ?? null };
}

function assess(row) {
    const touch = row.touch;
    assert.ok(row.trustedSecondary && row.twoTouches && row.pointers === 1 && row.legal, 'Missing trusted two-finger press or illegal move');
    assert.ok(row.sign * (row.atX - row.originX) > 0 && row.released, 'Movement missing or stuck control');
    assert.ok(row.touchCount === 1 && touch?.moving && touch.secondary, 'Lost or duplicated moving touch');
    assert.equal(touch.downMs, row.inputAtMs);
    assert.equal(touch.status, 'accepted');
    assert.equal(touch.move, 'light');
    assert.equal(touch.acceptedTick, row.attackTick);
    assert.equal(touch.renderedTick, row.drawTick);
    assert.equal(row.drawDirection, row.sign > 0 ? 'right' : 'left');
    const times = [touch.downMs, touch.registeredMs, touch.consumedMs, touch.acceptedMs, touch.renderedMs];
    assert.ok(times.every((t, i) => Number.isFinite(t) && (!i || t >= times[i - 1])), 'Missing or out-of-order touch timestamps');
    assert.ok(row.drawMs >= touch.acceptedMs && row.drawMs <= touch.renderedMs, 'The canvas draw must occur inside the render interval');
    const masks = row.commands;
    const lights = masks.filter(mask => mask & INPUT.light);
    assert.deepEqual(lights, [INPUT.light | (row.sign > 0 ? INPUT.right : INPUT.left)], 'Expected exactly one simultaneous light + movement command');
    assert.equal(masks[row.attackTick - 1], lights[0]);
    row.acceptMs = touch.acceptedMs - touch.downMs;
    row.renderMs = touch.renderedMs - touch.downMs;
    row.acceptTicks = touch.acceptedTick - touch.downTick;
    row.renderTicks = touch.renderedTick - touch.downTick;
}

function distribution(rows, key) {
    const sorted = rows.map(row => row[key]).filter(Number.isFinite).sort((a, b) => a - b);
    if (!sorted.length) return null;
    const at = p => Number(sorted[Math.ceil(sorted.length * p) - 1].toFixed(2));
    return { count: sorted.length, p50: at(.5), p95: at(.95), p99: at(.99), max: at(1) };
}

async function exercise(browser, url, name, viewport) {
    const result = { name, viewport, samples: [], errors: [] };
    report.profiles.push(result);
    const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2, serviceWorkers: 'block' });
    try {
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        page.on('pageerror', e => result.errors.push(e.message));
        const session = await context.newCDPSession(page);
        await session.send('Network.enable');
        await session.send('Network.emulateNetworkConditions', {
            offline: false, latency: loadingNetwork.latencyMs,
            downloadThroughput: loadingNetwork.downMbps * 1024 * 1024 / 8,
            uploadThroughput: loadingNetwork.upMbps * 1024 * 1024 / 8,
        });
        await session.send('Emulation.setCPUThrottlingRate', { rate: loadingNetwork.cpuSlowdown });
        const dispatch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
        await page.addInitScript(trackHeliaCrops);
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        await page.locator('[data-screen="cafe-menu"] [data-shell-action="play"]').tap();
        await page.locator('[data-screen="game-selection"] [data-game-launch="boss-arena"]').tap();
        const start = page.locator('[data-boss-entry] [data-boss-start]');
        await start.waitFor({ state: 'visible' });
        await page.evaluate(installObservers);
        const deadline = Date.now() + 20000 + 2500 * trials;
        for (let i = 0; i < trials; i++) {
            assert.ok(Date.now() < deadline, 'Exceeded bounded touch trial duration');
            if (i) await page.evaluate(i => window.demianGameApplication.activeGame.startSession({ seed: 42000 + i }), i);
            await start.tap();
            await page.waitForFunction(() => window.demianGameApplication.activeGame.running);
            const { center, side, light } = await page.evaluate(armTrial, i % 2 ? -1 : 1);
            await dispatch('touchStart', center);
            try {
                await dispatch('touchMove', side);
                await page.waitForFunction(() => {
                    const row = window.arenaTouchObservation.current;
                    return row.sign * (window.demianGameApplication.activeGame.model.player.x - row.originX) > 0;
                }, null, { timeout: 2000 });
                await dispatch('touchStart', side, light);
                await page.waitForFunction(() => {
                    const row = window.arenaTouchObservation.current;
                    const touch = window.demianGameApplication.gameplayQuality.lightTouches()[row.before];
                    return touch?.status === 'rejected' || (row.drawMs != null && touch?.renderedMs != null);
                }, null, { timeout: 1500 }).catch(error => {
                    if (error.name !== 'TimeoutError') throw error;
                });
            } finally {
                await dispatch('touchEnd');
            }
            const row = await page.evaluate(finishTrial);
            result.samples.push(row);
            try { assess(row); } catch (error) { row.error = error.message; }
        }
        result.droppedFrameSeconds = await page.evaluate(() => window.demianGameApplication.gameplayQuality.snapshot()['boss-arena']?.droppedFrameSeconds ?? null);
    } finally {
        result.stages = Object.fromEntries(['down', 'registered', 'consumed', 'accepted', 'rendered'].map(name =>
            [name, result.samples.filter(row => Number.isFinite(row.touch?.[name + 'Ms'])).length]));
        result.passed = result.samples.filter(row => !row.error).length;
        result.lost = result.samples.filter(row => !Number.isFinite(row.touch?.acceptedMs)).length;
        result.failed = result.samples.length - result.passed;
        for (const key of ['acceptMs', 'renderMs', 'acceptTicks', 'renderTicks']) result[key] = distribution(result.samples, key);
        console.log(name, JSON.stringify({ ...result, samples: undefined }));
        await context.close();
    }
}

await mkdir(output, { recursive: true });
const server = serveLoadingSite(site);
let browser;
try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE || process.env.DEMIAN_CHROMIUM_PATH });
    report.chromium = browser.version();
    const origin = 'http://127.0.0.1:' + server.address().port + '/?gameplayQa=1';
    for (const [name, viewport] of Object.entries(profiles)) {
        if (values.profile === 'both' || name === values.profile) await exercise(browser, origin, name, viewport);
    }
    for (const result of report.profiles) {
        assert.deepEqual(result.errors, []);
        assert.equal(result.passed, trials, result.name + ' ' + (result.samples.find(row => row.error)?.error ?? 'Missing trials'));
    }
    report.status = 'passed';
} catch (error) {
    report.status = 'failed';
    report.error = String(error);
    process.exitCode = 1;
    console.error(error);
} finally {
    await browser?.close();
    server.close();
    const file = report.fullRun ? 'arena-touch.json' : 'arena-touch-smoke.json';
    await writeFile(resolve(output, file), JSON.stringify(report, null, 2) + '\n');
}
