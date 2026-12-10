import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { HANNANEH_PRACTICE } from '../resources/js/game/characters/manifests/HannanehPractice.js';
import { requestWorkerFromPage } from '../tests/js/helpers/PwaWorkerClient.js';

const project = resolve(import.meta.dirname, '..');
const site = resolve(process.env.DEMIAN_QA_SITE ?? resolve(project, '../playable'));
const evidence = resolve(process.env.DEMIAN_QA_REPORT_DIR ?? resolve(project, 'storage/app/qa/hannaneh'));
const basePath = '/Demian/';
const { slug, rosterAfter, selectionPortrait, selectionHero, artRevision, animationContract } = HANNANEH_PRACTICE;
const contentTypes = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
    '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp',
    '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
await mkdir(evidence, { recursive: true });

const server = createServer(async (request, response) => {
    try {
        const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
        if (!path.startsWith(basePath)) throw new Error('Outside release');
        const relative = path.slice(basePath.length);
        const file = resolve(site, relative || 'index.html');
        if (!file.startsWith(site + sep)) throw new Error('Outside release');
        const bytes = await readFile(file);
        response.setHeader('Content-Type', contentTypes[extname(file)] ?? 'application/octet-stream');
        response.end(bytes);
    } catch {
        response.writeHead(404);
        response.end();
    }
});
await new Promise(ready => server.listen(0, '127.0.0.1', ready));
const url = `http://127.0.0.1:${server.address().port}${basePath}`;
const browser = await chromium.launch({
    ...(process.env.DEMIAN_BROWSER_EXECUTABLE ? { executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE } : {}),
    args: ['--no-sandbox', '--disable-gpu'],
});
const { release } = JSON.parse(await readFile(resolve(site, 'offline-packs.json'), 'utf8'));
const report = { release, browser: browser.version(), physicalDevice: false, viewports: [] };

async function launch(page, id) {
    await page.evaluate(game => window.demianGameApplication.launchGame(game, { seed: 127 }), id);
    await page.waitForFunction(game => {
        const app = window.demianGameApplication;
        return app.activeGameId === game && app.sessionState === 'playing';
    }, id, { timeout: 45_000 });
}

async function runnerReady(page) {
    await page.waitForFunction(() => window.demianGameApplication.activeGame?.model?.status === 'ready');
    const avatar = await page.evaluate(() => {
        const { atlas, slug } = window.demianGameApplication.activeGame.avatar;
        return { slug, version: atlas.meta.version, variant: atlas.meta.variant, artRevision: atlas.meta.artRevision,
            animationContract: atlas.meta.animationContract, revision: atlas.meta.imageRevision,
            contacts: atlas.animations.run.contactFrames, slideExitClips: atlas.motion.slideExitClips.length,
            directions: Object.keys(atlas.animations.run.framesByDirection), frames: atlas.animations.run.frames.length };
    });
    assert.equal(avatar.slug, slug);
    assert.equal(avatar.version, 16);
    assert.equal(avatar.variant, 'runner');
    assert.match(avatar.revision, /^[a-f0-9]{64}$/);
    assert.deepEqual(avatar.directions, ['e', 'w']);
    assert.equal(avatar.artRevision, artRevision);
    assert.equal(avatar.frames, 32);
    assert.equal(avatar.animationContract, animationContract);
    assert.deepEqual(avatar.contacts, [0, 16]);
    assert.equal(avatar.slideExitClips, 8);
    return avatar;
}

async function checkHero(page) {
    await page.waitForFunction(path => {
        const image = document.querySelector('[data-selection-art]');
        const name = document.querySelector('[data-selection-name]');
        return image.complete && image.naturalHeight >= 600 && image.src.endsWith(path)
            && name.textContent === 'حنانه';
    }, selectionHero);
    const hero = page.locator('[data-selection-hero]');
    await hero.scrollIntoViewIfNeeded();
    assert.equal(await hero.locator('img').evaluate(image => getComputedStyle(image).objectFit), 'contain');
    return hero;
}

try {
    for (const [width, height] of [[390, 844], [1440, 900]]) {
        const mobile = width === 390;
        const context = await browser.newContext({
            viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1,
        });
        try {
            const page = await context.newPage();
            const press = locator => mobile ? locator.tap() : locator.click();
            const errors = [];
            let portraitLoaded = false;
            page.on('pageerror', failure => errors.push(failure.message));
            page.on('response', response => {
                if (response.status() >= 400) errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
                if (response.ok() && new URL(response.url()).pathname === basePath + selectionPortrait) portraitLoaded = true;
            });

            await page.goto(url);
            await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu', null, { timeout: 45_000 });
            await press(page.locator('.menu-character-button'));
            const card = page.locator(`[data-character-card="builtin-${slug}"]`);
            await card.scrollIntoViewIfNeeded();
            await page.waitForFunction(id => document.querySelector(`[data-character-card="builtin-${id}"] [data-character-preview]`)?.dataset.previewState === 'ready', slug);
            assert.ok(portraitLoaded);
            for (const testWidth of mobile ? [width, 360, 320] : [width]) {
                if (testWidth !== width) await page.setViewportSize({ width: testWidth, height });
                assert.deepEqual(await card.evaluate(node => {
                    const previous = node.previousElementSibling;
                    return { slug: previous?.dataset.characterCard,
                        sameRow: previous?.offsetTop === node.offsetTop };
                }), { slug: `builtin-${rosterAfter}`, sameRow: true }, `Roster pair at ${testWidth}px`);
            }
            if (mobile) await page.setViewportSize({ width, height });
            const clip = await card.evaluate(node => {
                const current = node.getBoundingClientRect();
                const previous = node.previousElementSibling.getBoundingClientRect();
                return { x: Math.min(current.left, previous.left), y: current.top,
                    width: Math.max(current.right, previous.right) - Math.min(current.left, previous.left),
                    height: Math.max(current.height, previous.height) };
            });
            await page.screenshot({ path: resolve(evidence, `card-${width}.png`), clip });
            await press(card.locator('[data-select-character]'));
            await page.waitForFunction(id => window.demianGameApplication.characterVisuals.activeSlug === id, slug);
            if (!mobile) await page.keyboard.press('Escape');
            await page.waitForFunction(() => document.querySelector('[data-character-manager]').dataset.sidebarState === 'collapsed');

            await press(page.locator('.menu-character-button'));
            const hero = await checkHero(page);
            await hero.screenshot({ path: resolve(evidence, `hero-${width}.png`) });
            await press(page.locator('.character-sheet-close'));
            await launch(page, 'dino-run');
            const runner = await runnerReady(page);
            await press(page.locator('.runner-ready:not(.runner-lesson) [data-input-press="jump"]'));
            await page.waitForFunction(() => window.demianGameApplication.activeGame.avatar.animator.currentFrameName()?.startsWith('side_run_e_'));
            if (mobile) {
                await press(page.locator('.runner-controls__jump'));
            } else {
                await page.keyboard.down('Space');
            }
            await page.waitForFunction(() => /^side_(takeoff|jump|fall)_e_/.test(window.demianGameApplication.activeGame.avatar.animator.currentFrameName()));
            if (!mobile) await page.keyboard.up('Space');
            await page.waitForFunction(() => window.demianGameApplication.activeGame.model.y === 0);
            let touch;
            if (mobile) {
                touch = await context.newCDPSession(page);
                const duck = page.locator('.runner-controls__duck');
                await duck.waitFor({ state: 'visible' });
                const box = await duck.boundingBox();
                await touch.send('Input.dispatchTouchEvent', {
                    type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
                });
            } else {
                await page.keyboard.down('ArrowDown');
            }
            await page.waitForFunction(() => window.demianGameApplication.activeGame.avatar.animator.currentFrameName()?.startsWith('side_slide_e_'));
            await page.screenshot({ path: resolve(evidence, `runner-${width}.png`) });
            if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            else await page.keyboard.up('ArrowDown');

            await launch(page, 'open-world');
            const world = await page.evaluate(() => {
                const entity = window.demianGameApplication.characterManager.activeEntity;
                const { atlas } = entity;
                return { slug: atlas.meta.slug, version: atlas.meta.version, variant: atlas.meta.variant,
                    artRevision: atlas.meta.artRevision, animationContract: atlas.meta.animationContract,
                    directions: Object.keys(atlas.animations.walk.framesByDirection),
                    gaitContacts: ['walk', 'run', 'sprint'].map(state => atlas.animations[state].contactFrames),
                    gaitFrames: ['walk', 'run', 'sprint'].map(state => atlas.animations[state].frames.length) };
            });
            assert.equal(world.slug, slug);
            assert.equal(world.version, 16);
            assert.equal(world.artRevision, artRevision);
            assert.equal(world.animationContract, animationContract);
            assert.deepEqual(world.gaitContacts, [[0, 8], [0, 8], [0, 8]]);
            assert.deepEqual(world.gaitFrames, [16, 16, 16]);
            assert.equal(world.directions.length, 8);
            const walked = new Set();
            const headings = { e: ['d'], se: ['d', 's'], s: ['s'], sw: ['a', 's'],
                w: ['a'], nw: ['a', 'w'], n: ['w'], ne: ['d', 'w'] };
            for (const [heading, keys] of Object.entries(headings)) {
                await page.evaluate(() => {
                    const game = window.demianGameApplication.activeGame;
                    game.characterManager.setPosition(game.manifest.spawn);
                });
                for (const key of keys) await page.keyboard.down(key);
                await page.waitForFunction(expected => {
                    const actor = window.demianGameApplication.characterManager.activeEntity;
                    return actor.direction === expected && actor.state === 'walk'
                        && actor.animator.currentFrameName()?.startsWith('world_' + expected + '_walk-');
                }, heading, { polling: 50 });
                walked.add(heading);
                for (const key of keys) await page.keyboard.up(key);
            }
            assert.deepEqual([...walked].sort(), [...world.directions].sort());
            await page.keyboard.down('Shift');
            await page.keyboard.down('d');
            await page.waitForFunction(() => /^world_e_(run|sprint)-/.test(
                window.demianGameApplication.characterManager.activeEntity.animator.currentFrameName()));
            await page.keyboard.up('Shift');
            await page.keyboard.down('z');
            await page.waitForFunction(() => /^world_e_crawl-/.test(
                window.demianGameApplication.characterManager.activeEntity.animator.currentFrameName()));
            await page.screenshot({ path: resolve(evidence, `world-${width}.png`) });
            await page.keyboard.up('z');
            await page.keyboard.up('d');
            for (const [key, state] of [['v', 'wave'], ['o', 'celebrate']]) {
                await page.waitForFunction(() => window.demianGameApplication.characterManager.activeEntity.state === 'idle');
                await page.keyboard.press(key);
                await page.waitForFunction(expected => {
                    const { animator } = window.demianGameApplication.characterManager.activeEntity;
                    return animator.currentFrameName()?.includes('_' + expected + '-');
                }, state);
            }

            const games = ['dino-run', 'open-world'];
            for (const id of ['after-hours', 'cafe-rush', 'cafe-critters', 'coffee-crash', 'cafe-drift']) {
                await launch(page, id);
                await press(id === 'cafe-drift'
                    ? page.locator('[data-drift-practice]') : page.locator('[data-shift-action="confirm"]:visible'));
                if (['after-hours', 'cafe-rush'].includes(id)) {
                    await page.waitForFunction(id => {
                        const game = window.demianGameApplication.activeGame;
                        const meta = (game.avatar ?? game.avatars?.player)?.atlas?.meta;
                        return meta?.slug === id;
                    }, slug);
                    await page.keyboard.down('d');
                    await page.waitForFunction(() => {
                        const game = window.demianGameApplication.activeGame;
                        return /^world_..?_walk-/.test((game.avatar ?? game.avatars?.player)?.animator?.currentFrameName());
                    });
                    await page.keyboard.down('Shift');
                    await page.waitForFunction(() => {
                        const game = window.demianGameApplication.activeGame;
                        return /^world_..?_sprint-/.test((game.avatar ?? game.avatars?.player)?.animator?.currentFrameName());
                    });
                    await page.keyboard.up('Shift');
                    await page.keyboard.up('d');
                } else {
                    await page.waitForFunction(id => {
                        const image = document.querySelector('.play-toolbar [data-player-character-portrait]');
                        return image?.complete && image.naturalWidth === 224 && image.src.endsWith(`/${id}-preview-v16.png`);
                    }, slug);
                }
                games.push(id);
            }

            await page.reload();
            await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
            assert.equal(await page.evaluate(() => window.demianGameApplication.characterVisuals.activeSlug), slug);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
            let offlineRunner = false;
            if (mobile) {
                await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller));
                const { games: cached } = await requestWorkerFromPage(page, 'DEMIAN_PACK_DOWNLOAD', 'dino-run');
                assert.equal(cached['dino-run'], true);
                await context.setOffline(true);
                await page.reload();
                await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
                await press(page.locator('.menu-character-button'));
                await checkHero(page);
                await press(page.locator('.character-sheet-close'));
                await launch(page, 'dino-run');
                assert.equal((await runnerReady(page)).revision, runner.revision);
                offlineRunner = true;
            }
            assert.deepEqual(errors, []);
            report.viewports.push({ width, height, games, selectionPersisted: true, rosterAfter,
                hero: true, runner: { ...runner, jump: true, slide: true },
                world: { ...world, walked: [...walked], ran: true, crawled: true, social: true }, offlineRunner });
        } finally {
            await context.close();
        }
    }
    await writeFile(resolve(evidence, 'browser-checks.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('Hannaneh V16 passed desktop and mobile practice replay and asset checks');
} finally {
    await browser.close();
    await new Promise(done => server.close(done));
}
