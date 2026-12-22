import { releaseCastForMarkup } from '../../resources/js/game/characters/ReleaseCast.js';
import assert from 'node:assert/strict';
import { createReadStream, statSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';
import { recomputeCombatResult } from '../../resources/js/game/combat/CombatReplay.js';
import { HELIA_RULES_VERSION, COMBAT_RULES_VERSION, LEGACY_COMBAT_RULES_VERSION } from '../../resources/js/game/combat/CombatRules.js';
import { BOSS_ARENA_ART, BOSS_ARENA_ID } from '../../resources/js/game/combat/CombatPreview.js';
import { HELIA_PRESENTATION, starlightFiles } from '../../resources/js/game/characters/HeliaStarlight.js';
import { combatReferencePaths } from '../../resources/js/game/combat/CombatReferenceAssets.js';
import { checkDirectionalJumps } from './check_directional_jump.mjs';
import { requestWorkerFromPage } from '../../tests/js/helpers/PwaWorkerClient.js';

const root = resolve(process.env.DEMIAN_QA_SITE ?? resolve(import.meta.dirname, '../../_site'));
const output = resolve(process.env.DEMIAN_QA_REPORT_DIR ?? resolve(import.meta.dirname, '../../storage/app/qa/combat'));
const videoDirectory = process.env.DEMIAN_QA_VIDEO_DIR;
const types = {
    '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css',
    '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png',
    '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

let networkAvailable = true;
const server = createServer((request, response) => {
    if (!networkAvailable) {
        request.socket.destroy();
        return;
    }
    try {
        const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
        assert.ok(path.startsWith('/preview/'));
        const asset = resolve(root, path.slice('/preview/'.length) + (path.endsWith('/') ? 'index.html' : ''));
        assert.ok(asset.startsWith(root + sep) && statSync(asset).isFile());
        response.setHeader('Content-Type', types[extname(asset)] ?? 'application/octet-stream');
        createReadStream(asset).on('error', () => response.destroy()).pipe(response);
    } catch { response.writeHead(404); response.end(); }
});

const menu = page => page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
const tick = page => page.evaluate(() => window.demianGameApplication.activeGame.model.tick);
const entry = page => page.locator('[data-boss-entry]');
const selection = page => page.locator('[data-screen="game-selection"]');
const screenshot = (page, name) => page.screenshot({ path: resolve(output, name + '.jpg'), type: 'jpeg', quality: 83 });
const combatArt = page => page.evaluate(() => {
    const animation = window.demianGameApplication.activeGame.referenceAnimation;
    return animation ? { character: animation.pack.character, profile: animation.pack.profile,
        direction: animation.direction, clip: animation.sample().id } : null;
});
const chargeReady = page => page.waitForFunction(() => {
    const model = window.demianGameApplication.activeGame?.model;
    return model?.player.charge && model.tick - model.player.charge.startedAt + 1 >= model.rules.charge.minimumTicks;
});
const chargedAttack = page => page.waitForFunction(() => {
    const game = window.demianGameApplication.activeGame;
    return game?.model?.player.attack?.move.id === 'charged' && game.referenceAnimation?.sample().id === 'charged';
});

async function driveTutorial(page) {
    await page.evaluate(driveUsingKeyboard);
    assert.equal(await page.evaluate(() => window.demianGameApplication.activeGame.objectives.tutorialComplete), true);
}

async function selectBossArena(page, gesture = 'click') {
    await page.locator('[data-screen="cafe-menu"] [data-shell-action="play"]')[gesture]();
    await selection(page).locator('[data-game-launch="boss-arena"]')[gesture]();
    await entry(page).waitFor({ state: 'visible' });
}

async function start(page, difficulty, character, gesture = 'click') {
    await entry(page).locator('[name="difficulty"]').selectOption(difficulty);
    assert.deepEqual(await entry(page).locator('[name="character"] option').evaluateAll(list => list.map(option => option.value)), cast);
    if (character) await entry(page).locator('[name="character"]').selectOption(character);
    await entry(page).locator('[data-boss-start]')[gesture]();
    await page.waitForFunction(() => window.demianGameApplication.activeGame?.running === true);
}

async function touchCharge(page, session, end) {
    const box = await page.locator('[data-input-hold="charge"]').boundingBox();
    assert.ok(box?.width >= 44 && box.height >= 44);
    await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 8 }],
    });
    await chargeReady(page);
    await session.send('Input.dispatchTouchEvent', { type: end, touchPoints: [] });
}

async function checkPlayback(page, fixture, version, advanced) {
    assert.equal(fixture.replay.version, version);
    assert.deepEqual(recomputeCombatResult(fixture.replay), fixture.result);
    const actual = await page.evaluate(async ({ replay, advanced }) => {
        const app = window.demianGameApplication;
        await app.launchGame('boss-arena', { replay });
        const game = app.activeGame;
        const skills = new Set();
        const effects = new Set();
        const artwork = new Set();
        return new Promise((resolve, reject) => {
            const end = performance.now() + 35000;
            function frame() {
                if (game.model.version !== replay.version) return reject(new Error('Replay used a different rules version'));
                if (game.hud.skills.hidden === advanced) return reject(new Error('Replay displayed the wrong skill HUD'));
                const id = game.model.player.attack?.move.id;
                if (id) {
                    skills.add(id);
                    if (game.referenceAnimation?.sample().id === id) artwork.add(id);
                }
                for (const actor of [game.model.player, game.model.boss]) {
                    for (const id of Object.keys(actor.effects ?? {})) effects.add(id);
                }
                if (app.sessionState === 'results') return resolve({ result: game.model.result(), version: game.model.version,
                    skills: [...skills], artwork: [...artwork], effects: [...effects] });
                if (performance.now() > end) return reject(new Error('Versioned playback did not reach its result'));
                requestAnimationFrame(frame);
            }
            requestAnimationFrame(frame);
        });
    }, { replay: { ...fixture.replay, character: 'helia' }, advanced });
    assert.deepEqual(actual.result, fixture.result);
    if (advanced) {
        for (const id of ['charged', 'special', 'ultimate']) {
            assert.ok(actual.skills.includes(id) && actual.artwork.includes(id), 'Missing live V2 clip: ' + id);
        }
        assert.ok(actual.effects.includes('focus') && actual.effects.includes('exposed'));
    }
    return actual;
}

function driveUsingKeyboard() {
    return new Promise((resolve, reject) => {
        const game = window.demianGameApplication.activeGame;
        const held = new Set();
        const keys = { a: 'KeyA', d: 'KeyD', j: 'KeyJ', l: 'KeyL', k: 'KeyK', f: 'KeyF', Space: 'Space' };
        const key = (name, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', {
            code: keys[name], key: name, bubbles: true, cancelable: true,
        }));
        let commandForTick = -1;
        const began = performance.now();
        function frame() {
            if (!game.running || game.model.status !== 'playing') {
                for (const name of held) key(name, false);
                resolve(game.model.result());
                return;
            }
            if (performance.now() - began > 55000) {
                for (const name of held) key(name, false);
                reject(new Error('Combat browser fixture exceeded 55 seconds'));
                return;
            }
            const { player, boss, tick } = game.model;
            if (tick !== commandForTick) {
                commandForTick = tick;
                const target = new Set();
                if (Math.abs(player.x - boss.x) > 61) target.add(player.x < boss.x ? 'd' : 'a');
                const attack = boss.attack;
                const impact = attack ? attack.startedAt + attack.windup : -Infinity;
                if (attack?.pattern?.id === 'boiler-slam' && tick + 1 >= impact - 7 && tick + 1 < impact - 3) target.add('Space');
                if (attack?.pattern?.parryable && tick + 1 >= impact - 2 && tick + 1 <= impact + 4) {
                    target.clear();
                    target.add('k');
                }
                if (!attack || tick > impact + attack.pattern.active) {
                    if (tick % 12 === 0) target.add(player.energy >= 55 ? 'f' : 'l');
                }
                for (const name of held) if (!target.has(name)) { key(name, false); held.delete(name); }
                for (const name of target) if (!held.has(name)) { key(name, true); held.add(name); }
            }
            requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
    });
}

async function checkMoonstep(browser, url, touch) {
    const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 };
    const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch,
        reducedMotion: touch ? 'reduce' : 'no-preference' });
    const page = await context.newPage();
    const errors = [];
    const gesture = touch ? 'tap' : 'click';
    const name = touch ? 'phone' : 'desktop';
    page.on('pageerror', error => errors.push(error.message));
    try {
        await page.goto(url);
        await menu(page);
        await selectBossArena(page, gesture);
        await entry(page).locator('[name="character"]').selectOption('helia');
        assert.match(await entry(page).locator('[data-boss-mode-help]').innerText(), /پنهان/);
        await start(page, 'story', 'helia', gesture);
        await page.waitForFunction(() => window.demianGameApplication.activeGame.model.tick >= 10);
        await screenshot(page, name + '-helia-rabbit');
        if (touch) await page.locator('[data-boss-touch] [data-input-press="dodge"]').tap();
        else await page.keyboard.press('c');
        await page.waitForFunction(() => window.demianGameApplication.activeGame.model.invisible);
        const effects = page.locator('[data-boss-effects]');
        assert.match(await effects.innerText(), /نامرئی/);
        await screenshot(page, name + '-helia-hidden');
        await page.waitForFunction(() => !window.demianGameApplication.activeGame.model.invisible);
        assert.match(await effects.innerText(), /پنهان‌کاری/);
        await screenshot(page, name + '-helia-return');
        assert.deepEqual(errors, []);
        return { viewport, input: gesture === 'tap' ? 'touch' : 'keyboard', reducedMotion: touch, revealed: true };
    } finally {
        await context.close();
    }
}

const cast = releaseCastForMarkup(await readFile(resolve(root, 'index.html'), 'utf8'));
const pack = JSON.parse(await readFile(resolve(root, 'offline-packs.json'), 'utf8'));
const { characterRevisions, characterAtlasRevisions, characterPresentationRevisions } = JSON.parse(await readFile(resolve(root, 'release-version.json'), 'utf8'));
const combatPack = pack.games.find(game => game.id === BOSS_ARENA_ID);
assert.ok(combatPack, 'Build an opt-in combat preview before running browser QA');
assert.ok(combatPack.bytes < 2 * 1024 * 1024);
const starlight = (characterAtlasRevisions ?? characterPresentationRevisions)?.helia === HELIA_PRESENTATION;
const offlineFighters = starlight
    ? [...starlightFiles('combat', 'lite'), ...starlightFiles('jump', 'lite')]
    : combatReferencePaths(['lite'], ['helia']);
for (const path of [...Object.values(BOSS_ARENA_ART), ...offlineFighters]) {
    assert.ok(combatPack.files.some(file => file.path === path));
    assert.ok(!pack.core.some(file => file.path === path));
}
await mkdir(output, { recursive: true });
const report = { status: 'pending', release: pack.release, physicalDeviceMeasured: false, screens: [],
    optionalPackBytes: combatPack.bytes, practiceOnly: true };
let browser;
try {
    await new Promise(ready => server.listen(0, '127.0.0.1', ready));
    const url = 'http://127.0.0.1:' + server.address().port + '/preview/';
    browser = await chromium.launch({
        executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE,
        args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
    });
    report.browser = browser.version();
    if (['16.16', '16.17', '16.18'].includes(characterRevisions.helia)) {
        report.moonstep = [await checkMoonstep(browser, url, false), await checkMoonstep(browser, url, true)];
    }

    const desktop = await browser.newContext({
        viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference',
        ...(videoDirectory ? { recordVideo: { dir: videoDirectory, size: { width: 864, height: 540 } } } : {}),
    });
    const page = await desktop.newPage();
    await page.addInitScript(() => {
        window.qaPadButtons = null;
        window.qaPadAxes = [0, 0];
        const realGamepads = navigator.getGamepads.bind(navigator);
        Object.defineProperty(navigator, 'getGamepads', { value: () => window.qaPadButtons === null ? realGamepads() : [{
            connected: true, mapping: 'standard', index: 0, axes: window.qaPadAxes,
            buttons: Array.from({ length: 16 }, (_, button) => ({ pressed: window.qaPadButtons.includes(button) })),
        }] });
    });
    const browserErrors = [];
    const network = [];
    page.on('pageerror', error => browserErrors.push(error.message));
    page.on('request', request => network.push(new URL(request.url()).pathname));
    await page.goto(url);
    await menu(page);
    assert.ok(await page.evaluate(() => window.demianGameApplication.registry.has('boss-arena')));
    assert.ok(!network.some(path => path.includes('/assets/combat/') || path.includes('BossArenaGame-')));
    await selectBossArena(page);
    await screenshot(page, 'desktop-entry');
    assert.equal(await entry(page).locator('[name="boss"]').inputValue(), 'clockwork-guardian');
    const results = page.locator('[data-screen="results"]');
    await entry(page).locator('[name="mode"]').selectOption('tutorial');
    assert.equal(await entry(page).locator('[name="difficulty"]').isDisabled(), true);
    await entry(page).locator('[data-boss-start]').click();
    await page.locator('[data-boss-objective]').filter({ hasText: 'حرکت کن' }).waitFor();
    await driveTutorial(page);
    await results.waitFor({ state: 'visible' });
    assert.match(await results.locator('[data-results-title]').textContent(), /آموزش مبارزه کامل شد/);
    assert.equal(await results.locator('[data-results-replay]').isVisible(), false);
    await results.locator('[data-shell-action="restart"]').click();
    await entry(page).waitFor({ state: 'visible' });
    await entry(page).locator('[name="mode"]').selectOption('speed');
    await start(page, 'story', 'helia');
    await page.locator('[data-boss-objective]').filter({ hasText: 'زمان تا پایان چالش' }).waitFor();
    await page.waitForFunction(() => window.demianGameApplication.activeGame.audio.musicNodes.length === 2);
    assert.deepEqual(await page.evaluate(() => {
        const { left, right } = window.demianGameApplication.activeGame.art;
        return [left.atlas.direction, right.atlas.direction, left.sprites.complete, right.sprites.complete];
    }), ['left', 'right', true, true]);
    const desktopArt = await combatArt(page);
    assert.equal(desktopArt?.character, 'helia');
    await page.keyboard.down('g');
    await chargeReady(page);
    await page.locator('[data-skill="charged"]').filter({ hasText: 'رها کن' }).waitFor();
    await screenshot(page, 'desktop-charge-ready');
    await page.keyboard.up('g');
    await chargedAttack(page);
    await page.waitForFunction(() => !window.demianGameApplication.activeGame.model.player.attack);
    await page.keyboard.down('a');
    await page.waitForFunction(() => window.demianGameApplication.activeGame.referenceAnimation.direction === 'left');
    await page.keyboard.up('a');
    const before = await page.evaluate(() => window.demianGameApplication.activeGame.model.player.x);
    await page.keyboard.down('d');
    await page.waitForFunction(x => window.demianGameApplication.activeGame.model.player.x > x + 20, before);
    await page.keyboard.up('d');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.demianGameApplication.sessionState === 'paused');
    const frozen = await tick(page);
    assert.equal(await page.evaluate(() => window.demianGameApplication.activeGame.audio.musicNodes.length), 0);
    await page.waitForTimeout(200);
    assert.equal(await tick(page), frozen);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.demianGameApplication.sessionState === 'playing');
    await page.waitForFunction(() => window.demianGameApplication.activeGame.audio.musicNodes.length === 2);

    const terminal = page.evaluate(driveUsingKeyboard);
    await page.waitForFunction(() => window.demianGameApplication.activeGame.model.boss.phase === 2);
    assert.equal(await page.locator('.play-toolbar').isVisible(), false);
    await screenshot(page, 'desktop-phase-2');
    const finish = await terminal;
    assert.equal(finish.status, 'win');
    assert.equal(finish.phase, 3);
    await page.waitForFunction(() => window.demianGameApplication.activeGame.outro >= 6);
    await results.waitFor({ state: 'visible' });
    assert.match(await results.locator('[data-results-title]').textContent(), /چالش کامل شد/);
    await screenshot(page, 'desktop-victory');
    const replay = await page.evaluate(() => window.demianGameApplication.shell.resultsScreen.payload.replay);
    assert.equal(replay.character, 'helia');
    assert.equal(replay.version, HELIA_RULES_VERSION);
    assert.deepEqual(recomputeCombatResult(replay), finish);
    assert.equal(replay.ticks, finish.tick, 'The cinematic must not be recorded as combat input');
    await results.locator('[data-shell-action="replay"]').click();
    await page.waitForFunction(() => window.demianGameApplication.activeGame?.replay?.character === 'helia');
    assert.equal((await combatArt(page))?.character, 'helia');
    await page.waitForFunction(() => window.demianGameApplication.sessionState === 'results', null, { timeout: 35000 });
    assert.deepEqual(await page.evaluate(() => window.demianGameApplication.activeGame.model.result()), finish);
    await results.locator('[data-shell-action="restart"]').click();
    await entry(page).waitFor({ state: 'visible' });
    assert.equal(await tick(page), 0);
    await start(page, 'story', 'helia');
    await page.evaluate(() => { window.qaPadButtons = []; });
    await page.waitForFunction(() => !window.demianGameApplication.input.gamepad.gated);
    await page.evaluate(() => { window.qaPadButtons = [6]; });
    await chargeReady(page);
    await page.evaluate(() => { window.qaPadButtons = []; });
    await chargedAttack(page);
    await page.waitForFunction(() => !window.demianGameApplication.activeGame.model.player.attack);
    const padBefore = await page.evaluate(() => window.demianGameApplication.activeGame.model.player.x);
    await page.evaluate(() => { window.qaPadAxes = [-1, 0]; window.qaPadButtons = []; });
    await page.waitForFunction(x => window.demianGameApplication.activeGame.model.player.x < x - 10, padBefore);
    await page.evaluate(() => { window.qaPadButtons = [1]; });
    await page.waitForFunction(() => window.demianGameApplication.activeGame.referenceAnimation?.sample().id === 'dodge-roll');
    await page.evaluate(() => { window.qaPadAxes = [0, 0]; window.qaPadButtons = []; });
    await page.waitForFunction(() => {
        const game = window.demianGameApplication.activeGame;
        return game.model.tick >= game.model.player.dodgeUntil && game.model.tick >= game.model.player.hurtUntil;
    });
    await page.evaluate(() => { window.qaPadAxes = [1, 0]; window.qaPadButtons = [0]; });
    await page.waitForFunction(() => window.demianGameApplication.activeGame.referenceAnimation?.sample().id === 'jump');
    await page.evaluate(() => { window.qaPadAxes = [0, 0]; window.qaPadButtons = null; });
    await page.waitForFunction(() => window.demianGameApplication.input.gamepad.stick.magnitude === 0);
    await page.evaluate(() => window.demianGameApplication.showMenu());
    await menu(page);

    const fixture = id => readFile(new URL('../../tests/js/combat/fixtures/' + id + '.json', import.meta.url), 'utf8').then(JSON.parse);
    const advancedReplay = await checkPlayback(page, await fixture('clockwork-practice-v2'), COMBAT_RULES_VERSION, true);
    const previous = await fixture('clockwork-practice-v1');
    const legacyReplay = await checkPlayback(page, previous.samples.at(-1), LEGACY_COMBAT_RULES_VERSION, false);
    await page.evaluate(() => window.demianGameApplication.showMenu());
    await menu(page);

    await page.locator('[data-screen="cafe-menu"] [data-shell-action="continue"]').click();
    await page.waitForFunction(() => window.demianGameApplication.activeGameId === 'open-world'
        && window.demianGameApplication.sessionState === 'playing');
    await page.keyboard.down('w');
    await page.waitForFunction(() => window.demianGameApplication.activeGame.characterManager.position().z < -8.1);
    await page.keyboard.up('w');
    await page.waitForFunction(() => window.demianGameApplication.activeGame.context.services.interaction
            .active(window.demianGameApplication.activeGame.interactionActorId)?.metadata?.cabinet?.id === 'combat-entrance');
    const entranceZ = await page.evaluate(() => window.demianGameApplication.activeGame.characterManager.position().z);
    await page.keyboard.press('Enter');
    await entry(page).waitFor({ state: 'visible' });
    await entry(page).locator('[data-shell-action="return-to-world"]').click();
    await page.waitForFunction(() => window.demianGameApplication.activeGameId === 'open-world'
        && window.demianGameApplication.sessionState === 'playing');
    const restoration = await page.evaluate(() => window.demianGameApplication.activeGame.characterManager.position().z);
    assert.ok(Math.abs(restoration - entranceZ) < 1.1, JSON.stringify({ restoration, entranceZ }));
    assert.ok(!network.some(path => /\/api\/.*(?:combat|run)/.test(path)));
    assert.deepEqual(browserErrors, []);
    report.screens.push({ viewport: '1440×900', kind: 'desktop/software Chromium', finish,
        characterArt: desktopArt, bothFacings: true, replayExact: true, closedNetworkPractice: true, pauseAndRetry: true,
        guardianAtlases: ['left', 'right'], adaptiveMusicPauseAndResume: true, victoryPresentationWithoutReplayTicks: true,
        inputCharge: ['keyboard', 'simulated standard gamepad'], advancedReplay, legacyReplay,
        worldReturn: { entranceZ, restoration } });
    const video = page.video();
    await desktop.close();
    if (video) await video.saveAs(resolve(output, 'desktop-session.webm'));

    const mobile = await browser.newContext({
        viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
        reducedMotion: 'reduce',
    });
    const phone = await mobile.newPage();
    phone.on('pageerror', error => browserErrors.push(error.message));
    await phone.goto(url);
    await menu(phone);
    await phone.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 25000 });
    await selectBossArena(phone, 'tap');
    const downloaded = await requestWorkerFromPage(phone, 'DEMIAN_PACK_DOWNLOAD', BOSS_ARENA_ID);
    assert.equal(downloaded.games[BOSS_ARENA_ID], true);
    await entry(phone).locator('[name="mode"]').selectOption('flawless');
    await start(phone, 'expert', 'helia', 'tap');
    const mobileArt = await combatArt(phone);
    assert.equal(mobileArt?.character, 'helia');
    const touch = phone.locator('[data-boss-touch]');
    await touch.waitFor({ state: 'visible' });
    assert.equal(await phone.locator('[data-character-manager]').getAttribute('data-touch-ui'), 'on');
    assert.equal(await phone.locator('[data-control-surface="world"]').isVisible(), false);
    await touch.locator('[data-input-press="parry"]').tap({ trial: true });
    const stick = await touch.locator('[data-virtual-stick]').boundingBox();
    const light = await touch.locator('[data-input-press="light"]').boundingBox();
    assert.ok(stick.width >= 64 && stick.height >= 64);
    const center = { x: stick.x + stick.width / 2, y: stick.y + stick.height / 2, id: 1 };
    const right = { ...center, x: center.x + stick.width * .34 };
    const left = { ...center, x: center.x - stick.width * .34 };
    for (const button of await touch.locator('button').all()) {
        const box = await button.boundingBox();
        assert.ok(box.width >= 44 && box.height >= 44, 'Action target is too small');
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 390 && box.y + box.height <= 844, 'Action target outside portrait viewport');
    }
    const session = await mobile.newCDPSession(phone);
    await touchCharge(phone, session, 'touchCancel');
    await phone.waitForFunction(() => !window.demianGameApplication.activeGame.model.player.charge);
    assert.equal(await phone.evaluate(() => window.demianGameApplication.activeGame.model.player.skillCooldowns.charged), undefined);
    assert.equal(await phone.evaluate(() => window.demianGameApplication.input.virtualHeld.size), 0);
    await phone.evaluate(() => window.demianGameApplication.activeGame.startSession({ seed: 716850356 }));
    await entry(phone).locator('[name="mode"]').selectOption('flawless');
    await start(phone, 'expert', 'helia', 'tap');
    const initialX = await phone.evaluate(() => window.demianGameApplication.activeGame.model.player.x);
    await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart', touchPoints: [center],
    });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [right] });
    await phone.waitForFunction(x => {
        const { player, tick } = window.demianGameApplication.activeGame.model;
        return player.x > x + 25 && tick >= player.hurtUntil && !player.attack && !player.charge;
    }, initialX);
    await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart', touchPoints: [right,
            { x: light.x + light.width / 2, y: light.y + light.height / 2, id: 2 }],
    });
    await phone.waitForFunction(() => window.demianGameApplication.activeGame.referenceAnimation?.sample().id === 'light-1');
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    assert.equal(await phone.evaluate(() => window.demianGameApplication.input.virtualHeld.size), 0);
    assert.equal(await phone.evaluate(() => window.demianGameApplication.input.activeTouchStick().value.magnitude), 0);
    await phone.waitForFunction(() => !window.demianGameApplication.activeGame.model.player.attack);
    const turnX = await phone.evaluate(() => window.demianGameApplication.activeGame.model.player.x);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [center] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [left] });
    await phone.waitForFunction(x => {
        const game = window.demianGameApplication.activeGame;
        const { tick, player, previous } = game.model;
        return game.referenceAnimation.direction === 'left' && tick >= player.hurtUntil
            && player.x < x && player.x < previous.playerX && !player.attack && !player.charge;
    }, turnX);
    const dodge = await touch.locator('[data-input-press="dodge"]').boundingBox();
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [left,
        { x: dodge.x + dodge.width / 2, y: dodge.y + dodge.height / 2, id: 3 }] });
    await phone.waitForFunction(() => window.demianGameApplication.activeGame.referenceAnimation?.sample().id === 'dodge-roll');
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await phone.waitForFunction(() => {
        const game = window.demianGameApplication.activeGame;
        return game.model.tick >= game.model.player.dodgeUntil && game.model.tick >= game.model.player.hurtUntil;
    });
    const jump = await touch.locator('[data-input-press="jump"]').boundingBox();
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [center] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [right] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [right,
        { x: jump.x + jump.width / 2, y: jump.y + jump.height / 2, id: 4 }] });
    await phone.waitForFunction(() => window.demianGameApplication.activeGame.referenceAnimation?.sample().id === 'jump');
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    assert.equal(await phone.evaluate(() => window.demianGameApplication.input.activeTouchStick().value.magnitude), 0);
    await screenshot(phone, 'mobile-portrait');
    await phone.setViewportSize({ width: 844, height: 390 });
    await phone.waitForFunction(() => window.innerWidth === 844);
    await screenshot(phone, 'mobile-landscape');
    const loss = phone.locator('[data-screen="results"]');
    await loss.waitFor({ state: 'visible', timeout: 45000 });
    assert.equal(await phone.evaluate(() => window.demianGameApplication.activeGame.model.status), 'loss');
    assert.match(await loss.locator('[data-results-title]').textContent(), /هدف چالش کامل نشد/);
    networkAvailable = false;
    await mobile.setOffline(true);
    await phone.reload({ waitUntil: 'domcontentloaded' });
    await menu(phone);
    await selectBossArena(phone, 'tap');
    await start(phone, 'story', 'helia', 'tap');
    const offlineArt = await combatArt(phone);
    assert.equal(offlineArt?.character, 'helia');
    assert.equal(offlineArt.profile, 'lite');
    assert.equal(await phone.evaluate(() => !!window.demianGameApplication.activeGame.referenceAnimation.pack.directionalJump), true);
    assert.deepEqual(await phone.evaluate(() => {
        const { art, reducedMotion } = window.demianGameApplication.activeGame;
        return [art.left.sprites.complete, art.right.sprites.complete, reducedMotion];
    }), [true, true, true]);
    await touchCharge(phone, session, 'touchEnd');
    await chargedAttack(phone);
    const uncachedReachable = await phone.evaluate(async () => {
        try {
            const response = await fetch(new URL('uncached-network-probe', document.baseURI), { cache: 'no-store' });
            return response.ok;
        } catch { return false; }
    });
    assert.equal(uncachedReachable, false);
    await phone.waitForFunction(() => window.demianGameApplication.activeGame.model.tick > 10);
    assert.deepEqual(browserErrors, []);
    report.screens.push({ viewport: '390×844 → 844×390', kind: 'emulated Android-sized Chromium/software',
        characterArt: mobileArt, simultaneousTouch: true, joystickReversal: true, joystickAttackDodgeJump: true, touchCancellation: true, defeat: true, offlineReload: true,
        cancelledChargeSpentNothing: true, offlineCharge: true, offlineVariant: 'lite',
        cachedDirectionalGuardianArt: true, reducedMotion: true });
    await mobile.close();
    networkAvailable = true;
    report.directionalJumps = await checkDirectionalJumps(browser, url, output, cast);
    report.status = 'passed';
} catch (error) {
    report.status = 'failed';
    report.error = error.message;
    throw error;
} finally {
    await browser?.close();
    await new Promise(done => server.close(done));
    await writeFile(resolve(output, 'browser-report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report, null, 2));
}
