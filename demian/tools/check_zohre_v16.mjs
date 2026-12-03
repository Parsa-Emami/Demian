import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { requestWorkerFromPage, sendPwaMessage } from '../tests/js/helpers/PwaWorkerClient.js';

const site = resolve(process.argv[2] ?? '_site');
const evidence = resolve(process.argv[3] ?? 'storage/app/qa/zohre-v16');
const previous = process.argv[4] ? resolve(process.argv[4]) : null;
const previousVersion = Number(process.argv[5] ?? 14);
const expectedArtRevision = process.env.DEMIAN_QA_ZOHRE_ART_REVISION;
let served = site;
const inventory = JSON.parse(await readFile(new URL('../docs/release-v16-zohre/legacy-inventory.json', import.meta.url), 'utf8'));
const versions = await Promise.all([site, previous].filter(Boolean).map(async root => {
    return JSON.parse(await readFile(resolve(root, 'offline-packs.json'), 'utf8')).release;
}));
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json',
    '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
    '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
    try {
        const url = new URL(req.url, 'http://127.0.0.1');
        const path = resolve(served, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
        if (!path.startsWith(served + sep)) throw new Error('Outside the static release');
        const data = await readFile(path);
        res.writeHead(200, { 'Content-Type': mime[extname(path)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(data);
    } catch { res.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({
    executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE || undefined,
    args: ['--no-sandbox', '--disable-gpu'],
});
const report = { browser: browser.version(), rendering: 'software', physicalDevice: false,
    release: versions[0], ...(previous ? { previousRelease: versions[1] } : {}), profiles: [] };
await mkdir(evidence, { recursive: true });

async function select(page, mobile) {
    const press = locator => mobile ? locator.tap() : locator.click();
    await press(page.locator('.menu-character-button'));
    const card = page.locator('[data-character-card="builtin-zohre"]');
    await card.scrollIntoViewIfNeeded();
    await card.locator('[data-character-preview][data-preview-state="ready"]').waitFor();
    await press(card.locator('[data-select-character="builtin-zohre"]'));
    await page.waitForFunction(() => window.demianGameApplication.characterVisuals.activeSlug === 'zohre');
    if (!mobile) await page.keyboard.press('Escape');
}

async function launch(page, game) {
    await page.evaluate(id => window.demianGameApplication.launchGame(id, { seed: 127 }), game);
    await page.waitForFunction(id => {
        const app = window.demianGameApplication;
        return app.activeGameId === id && app.sessionState === 'playing';
    }, game, { timeout: 45000 });
}

async function activateWaitingRelease(page, expected) {
    await page.evaluate(async () => {
        const app = window.demianGameApplication;
        if (app.sessionState !== 'menu') await app.exitGame();
        await (await navigator.serviceWorker.ready).update();
    });
    await page.waitForFunction(`(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        registration?.waiting?.postMessage({ type: 'DEMIAN_ACTIVATE_UPDATE' });
        try {
            const state = await (${sendPwaMessage})(navigator.serviceWorker.controller,
                { type: 'DEMIAN_PACK_STATUS' }, { timeoutMs: 1500 });
            return state.release === ${JSON.stringify(expected)};
        } catch {
            return false;
        }
    })()`, undefined, { timeout: 45000, polling: 250 });
}

async function avatarEvidence(page, game) {
    return page.evaluate(id => {
        const { activeGame, characterManager } = window.demianGameApplication;
        const avatar = id === 'open-world' ? characterManager.activeEntity : activeGame.avatar ?? activeGame.avatars?.player;
        const { meta } = avatar.atlas;
        return { version: meta.version, slug: meta.slug, variant: meta.variant, artRevision: meta.artRevision,
            revision: meta.imageRevision, texture: new URL(avatar.texture.image.src).searchParams.get('sprite_rev') };
    }, game);
}

try {
    for (const [width, height] of [[1440, 900], [390, 844]]) {
        const mobile = width < 500;
        const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
        const page = await context.newPage();
        const errors = [];
        const portraits = new Set();
        page.on('pageerror', error => errors.push(error.message));
        page.on('response', response => {
            if (response.ok()) portraits.add(new URL(response.url()).pathname);
        });
        const snapshot = { width, height, released: {} };
        served = previous ?? site;
        await page.goto(origin + '/');
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        await select(page, mobile);
        if (previous) {
            await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
            await launch(page, 'open-world');
            snapshot.previous = await avatarEvidence(page, 'open-world');
            assert.equal(snapshot.previous.version, previousVersion);
            assert.equal(snapshot.previous.slug, 'zohre');
            served = site;
            assert.deepEqual(await avatarEvidence(page, 'open-world'), snapshot.previous);
            snapshot.openSessionStayedOnPreviousRevision = true;
            for (const [path, expected] of Object.entries(inventory.playableFiles)) {
                const response = await page.request.get(origin + '/' + path.slice('playable/'.length));
                assert.equal(response.status(), 200, path);
                assert.equal(createHash('sha256').update(await response.body()).digest('hex'), expected, path);
            }
            snapshot.legacyAssetsVerified = Object.keys(inventory.playableFiles).length;
            await activateWaitingRelease(page, versions[0]);
            snapshot.updatedWorkerRelease = versions[0];
            await page.reload();
            await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
            assert.equal(await page.evaluate(() => window.demianGameApplication.characterVisuals.activeSlug), 'zohre');
        }
        if (!portraits.has('/assets/characters/zohre/zohre-preview-v16.png')) {
            await page.waitForResponse(response => response.ok()
                && new URL(response.url()).pathname === '/assets/characters/zohre/zohre-preview-v16.png', { timeout: 6000 });
        }
        for (const game of ['open-world', 'dino-run', 'after-hours', 'cafe-rush', 'cafe-critters', 'coffee-crash', 'cafe-drift']) {
            await launch(page, game);
            console.log(width, game);
            if (['open-world', 'dino-run', 'after-hours', 'cafe-rush'].includes(game)) {
                const avatar = await avatarEvidence(page, game);
                assert.equal(avatar.slug, 'zohre');
                assert.equal(avatar.version, 16);
                assert.equal(avatar.texture, avatar.revision);
                if (expectedArtRevision) assert.equal(avatar.artRevision, expectedArtRevision);
                if (game === 'open-world' && previous) {
                    assert.notEqual(avatar.revision, snapshot.previous.revision);
                }
                snapshot.released[game] = avatar;
            } else {
                snapshot.released[game] = { launched: true };
            }
            if (game === 'open-world') {
                await page.evaluate(() => window.demianGameApplication.activeGame.focusCharacter({ close: true }));
                const directions = new Set();
                for (const keys of [['d'], ['d', 's'], ['s'], ['a', 's'], ['a'], ['a', 'w'], ['w'], ['d', 'w']]) {
                    for (const key of keys) await page.keyboard.down(key);
                    await page.waitForTimeout(155);
                    const frame = await page.evaluate(() => {
                        const actor = window.demianGameApplication.characterManager.activeEntity;
                        return { name: actor.animator.currentFrameName(), direction: actor.direction };
                    });
                    assert.match(frame.name, new RegExp(expectedArtRevision
                        ? '^walk-' + frame.direction + '-'
                        : '^v16_walk_' + frame.direction + '_'));
                    directions.add(frame.direction);
                    for (const key of keys) await page.keyboard.up(key);
                }
                assert.equal(directions.size, 8);
                snapshot.released[game].walkDirections = [...directions].sort();
                await page.screenshot({ path: resolve(evidence, 'world-' + width + '.png') });
            }
            if (game === 'dino-run') {
                assert.equal(snapshot.released[game].variant, 'runner');
                const ready = page.locator('.runner-ready:not(.runner-lesson) [data-input-press="jump"]');
                await (mobile ? ready.tap() : ready.click());
                await page.waitForFunction(() => window.demianGameApplication.activeGame.model.status === 'running');
                await page.waitForFunction(() => window.demianGameApplication.activeGame.model.y === 0);
                if (mobile) await page.locator('.runner-controls__jump').tap();
                else await page.keyboard.press('Space');
                await page.waitForFunction(() => window.demianGameApplication.activeGame.model.y > 8);
                await page.waitForFunction(() => window.demianGameApplication.activeGame.model.y === 0);
                let release;
                if (mobile) {
                    const duck = await page.locator('.runner-controls__duck').boundingBox();
                    const touch = await context.newCDPSession(page);
                    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart',
                        touchPoints: [{ x: duck.x + duck.width / 2, y: duck.y + duck.height / 2 }] });
                    release = () => touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
                } else {
                    await page.keyboard.down('ArrowDown');
                    release = () => page.keyboard.up('ArrowDown');
                }
                await page.waitForFunction(prefix => window.demianGameApplication.activeGame.avatar.animator
                    .currentFrameName().startsWith(prefix), expectedArtRevision ? 'runner-slide-e-' : 'v16_runner_slide_e');
                await page.screenshot({ path: resolve(evidence, 'runner-' + width + '.png') });
                await release();
                await page.waitForFunction(() => !window.demianGameApplication.activeGame.model.duck);
                snapshot.released[game].inputs = mobile ? 'touch jump and slide' : 'keyboard jump and slide';
            }
            await page.evaluate(async () => {
                const app = window.demianGameApplication;
                app.pauseGame();
                app.resumeGame();
                await app.exitGame();
            });
        }
        if (previous) {
            served = previous;
            await activateWaitingRelease(page, versions[1]);
            snapshot.rollbackWorkerRelease = versions[1];
            await page.goto(origin + '/');
            await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
            assert.equal(await page.evaluate(() => window.demianGameApplication.characterVisuals.activeSlug), 'zohre');
            await launch(page, 'open-world');
            snapshot.rollback = await avatarEvidence(page, 'open-world');
            assert.deepEqual(snapshot.rollback, snapshot.previous);
        }
        assert.deepEqual(errors, []);
        report.profiles.push(snapshot);
        await context.close();
    }
    served = site;
    const mobile = report.profiles.find(profile => profile.width === 390);
    const context = await browser.newContext({ viewport: { width: mobile.width, height: mobile.height },
        isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await page.goto(origin + '/');
    await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu'
        && Boolean(navigator.serviceWorker?.controller));
    await select(page, true);
    const result = await requestWorkerFromPage(page, 'DEMIAN_PACK_DOWNLOAD', 'dino-run');
    assert.equal(result.release, versions[0]);
    assert.equal(result.games['dino-run'], true);
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
    assert.equal(await page.evaluate(() => window.demianGameApplication.characterVisuals.activeSlug), 'zohre');
    await launch(page, 'dino-run');
    mobile.offline = await avatarEvidence(page, 'dino-run');
    assert.deepEqual(mobile.offline, Object.fromEntries(Object.entries(mobile.released['dino-run'])
        .filter(([key]) => key !== 'inputs')));
    await page.locator('.runner-ready:not(.runner-lesson) [data-input-press="jump"]').tap();
    await page.waitForFunction(() => window.demianGameApplication.activeGame.model.status === 'running');
    await context.close();
    await writeFile(resolve(evidence, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
} finally {
    await browser.close();
    server.close();
}
