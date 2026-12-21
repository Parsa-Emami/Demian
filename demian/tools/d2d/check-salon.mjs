import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { CAFE_WALKTHROUGH_ROUTE, cafeRoomAt } from '../../resources/js/game/shared/cafe/CafeWalkthroughScene.js';

const { values: { url, out, reference, compare } } = parseArgs({ options: {
    url: { type: 'string' }, out: { type: 'string' }, reference: { type: 'boolean', default: false }, compare: { type: 'string' },
} });
assert(url && out && !(reference && compare), 'Pass --url http://127.0.0.1:4360/ --out /tmp/salon [--reference | --compare /tmp/ref/salon.json]');
const { version, sourceCommit, releaseId } = await (await fetch(new URL('release-version.json', url))).json();
if (reference) assert.equal(version, '3.10.0');
const output = resolve(out);
await mkdir(output, { recursive: true });
const profiles = [['desktop', 1280, 720], ['portrait', 390, 844], ['landscape', 844, 390]];
const shots = [...CAFE_WALKTHROUGH_ROUTE, { id: 'rear-room', x: .36, z: -156.6 }, { id: 'overview', x: .36, z: -68.76 }];
const baseArt = ['canal', 'runner', 'planter', 'parquet', 'salon', 'loggia'];
const salonArt = ['arcade', 'banquette', 'counterwork', 'mosaic', 'skyline'];

async function enter(page, mobile) {
    await page.goto(url);
    await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
    const press = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
    await press('.menu-character-button');
    await press('[data-select-character="builtin-helia"]');
    await page.waitForFunction(() => window.demianGameApplication.characterVisuals.activeSlug === 'helia');
    if (!mobile) await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('[data-character-manager]').dataset.sidebarState === 'collapsed');
    await press('[data-shell-action="continue"]');
    await page.waitForFunction(() => {
        const app = window.demianGameApplication;
        const game = app.activeGame;
        if (app.sessionState !== 'playing' || app.activeGameId !== 'open-world' || !game.firstFrameRendered) return false;
        const actor = game.characterManager.activeEntity;
        return actor.character.slug === 'helia' && actor.texture.image.naturalWidth && !game.pixelRenderer.garden.pending.size;
    });
    return page.evaluate(async () => {
        const app = window.demianGameApplication;
        app.runtime.pause({ notifyGame: false });
        const manager = app.activeGame.characterManager;
        const variant = manager.visualService.runtimeVariant({ player: true, slug: 'helia' });
        const actor = await manager.ensureEntity(manager.activeRecord, 0, { variant });
        actor.animator.play('idle', { restart: true });
        actor.presentationTime = 2;
        return { revision: actor.atlas.meta.artRevision, idle: actor.animator.currentFrameName(), variant: actor.runtimeSpriteVariant,
            reduced: app.settings.resolvedReducedMotion() };
    });
}

function renderIsolated() {
    const app = window.demianGameApplication;
    const game = app.activeGame;
    const renderer = game.pixelRenderer;
    const { camera, sceneCache } = renderer;
    const actor = game.characterManager.activeEntity;
    const characterManager = { activeEntity: actor, entities: new Map([['helia', actor]]) };
    const draw = () => renderer.render({ characterManager, discovery: game.discovery, environmentPractice: true });
    renderer.visualElapsed = 2;
    draw();
    const before = sceneCache.stats();
    if (!draw()) throw Error('Presentation failed');
    const after = sceneCache.stats();
    const screen = document.createElement('canvas');
    screen.width = innerWidth;
    screen.height = innerHeight;
    screen.getContext('2d').drawImage(app.rendererService.canvas, 0, 0, innerWidth, innerHeight);
    const sample = document.createElement('canvas');
    sample.width = 128;
    sample.height = 96;
    const ctx = sample.getContext('2d');
    ctx.drawImage(sceneCache.canvas, 0, 0, sample.width, sample.height);
    const data = ctx.getImageData(0, 0, sample.width, sample.height).data;
    const { x, z } = game.characterManager.position();
    const feet = camera.worldToScreen({ x, z });
    return {
        x, z, mode: camera.mode, footX: feet.x * innerWidth / camera.viewportWidth, footY: feet.y * innerHeight / camera.viewportHeight,
        bodySize: 3.75 * camera.pixelsPerUnit * innerWidth / camera.viewportWidth,
        cacheBytes: after.bytes, reused: after.builds === before.builds && after.hits === before.hits + 1,
        failedTiles: renderer.cafe.stream.stats().failed, colors: new Set(new Uint32Array(data.buffer)).size,
        thumbnail: sample.toDataURL(), png: screen.toDataURL(),
    };
}

async function capture(page, shot, name) {
    const overview = shot.id === 'overview';
    const file = name + '-' + shot.id + '.png';
    await page.evaluate(({ id, x, z }) => {
        const game = window.demianGameApplication.activeGame;
        game.characterManager.setPosition({ x, z });
        game.setCameraMode(id === 'overview' ? 'OVERVIEW' : 'FOLLOW', { immediate: true, resetZoom: true });
        game.renderScene({ strict: true });
    }, shot);
    await page.waitForFunction(() => {
        const { cafe, garden } = window.demianGameApplication.activeGame.pixelRenderer;
        return !cafe.stream.active.size && !cafe.stream.queue.length && !garden.pending.size;
    });
    const { png, thumbnail, ...stats } = await page.evaluate(renderIsolated);
    const { width, height } = page.viewportSize();
    assert(Math.hypot(stats.x - shot.x, stats.z - shot.z) < .01 && cafeRoomAt(shot), file + ' placement');
    assert(stats.footX > 0 && stats.footX < width && stats.footY > stats.bodySize && stats.footY < height, file + ' framing');
    assert.equal(stats.mode, overview ? 'OVERVIEW' : 'FOLLOW');
    assert(overview ? stats.bodySize < 30 : Math.abs(stats.bodySize - 90) < .01, file + ' scale');
    assert(stats.reused && !stats.failedTiles && stats.colors > (overview ? 30 : 200), file + ' scene');
    const bytes = Buffer.from(png.split(',')[1], 'base64');
    assert(bytes.length > 5000, file + ' empty');
    await writeFile(join(output, file), bytes);
    return { id: shot.id, file, ...stats, staticSampleSha256: createHash('sha256').update(thumbnail).digest('hex') };
}

async function check(browser, [name, width, height]) {
    const mobile = name !== 'desktop', reduced = name === 'landscape', fallback = name === 'fallback';
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block',
        reducedMotion: reduced ? 'reduce' : 'no-preference', deviceScaleFactor: mobile ? 2 : 1 });
    const errors = [], blocked = new Set();
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.status() >= 400) errors.push(new URL(response.url()).pathname); });
    if (fallback) await page.route('**/assets/environments/salon-v1/**', route => {
        blocked.add(new URL(route.request().url()).pathname.split('/').pop());
        return route.abort();
    });
    try {
        const actor = await enter(page, mobile);
        assert.equal(actor.revision, '16.18');
        assert.equal(actor.reduced, reduced);
        const frames = [];
        for (const shot of shots) {
            if (!fallback || ['counter', 'lounge', 'rear-room'].includes(shot.id)) frames.push(await capture(page, shot, name));
        }
        actor.images = await page.evaluate(() => [...window.demianGameApplication.activeGame.pixelRenderer.garden.images.keys()].sort());
        for (const key of baseArt) assert(actor.images.includes(key), key);
        for (const key of salonArt) assert.equal(actor.images.includes(key), !reference && !fallback, key);
        if (fallback) assert.deepEqual([...blocked].sort(), salonArt.map(key => key + '.webp'));
        assert.deepEqual(errors, []);
        assert.deepEqual(await page.evaluate(() => [...window.demianGameApplication.runtime.errorCounts]), []);
        console.log(name, frames.map(frame => frame.staticSampleSha256.slice(0, 8)).join(' '));
        return { name, width, height, mobile, ...actor, blocked: [...blocked].sort(), frames };
    } finally {
        await page.close();
    }
}

function compareFrames(before, report) {
    assert(before.reference && before.version === '3.10.0' && before.releaseId !== report.releaseId);
    assert.equal(before.browser, report.browser, 'Use the same Chromium version');
    for (const { name, frames, idle, variant } of report.profiles) {
        const prior = before.profiles.find(profile => profile.name === (name === 'fallback' ? 'portrait' : name));
        assert.equal(idle, prior.idle);
        assert.equal(variant, prior.variant);
        for (const frame of frames) {
            const old = prior.frames.find(f => f.id === frame.id);
            for (const key of ['x', 'z', 'footX', 'footY', 'bodySize', 'cacheBytes']) assert.equal(frame[key], old[key], frame.file + ' ' + key);
            frame.staticChanged = frame.staticSampleSha256 !== old.staticSampleSha256;
            if (name === 'fallback') assert(!frame.staticChanged, frame.file + ' fallback');
            else if (frame.id !== 'entrance') assert(frame.staticChanged, frame.file + ' unchanged');
        }
    }
    return { referenceRelease: before.releaseId, sameFramingAndCacheBytes: true };
}

const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE || undefined,
    args: ['--disable-gpu', '--disable-dev-shm-usage'] });
try {
    const report = { version, releaseId, sourceCommit, reference, browser: browser.version(),
        method: 'Software Chromium with emulated touch. Helia selected in menu, simulation paused. Direct placements on the surveyed route and rear room. Canvas only, isolated actor, fixed scene time. Static samples hash 128 by 96 thumbnails of the cached scene.',
        profiles: [] };
    for (const profile of profiles) report.profiles.push(await check(browser, profile));
    if (!reference) report.profiles.push(await check(browser, ['fallback', 390, 844]));
    if (compare) report.comparison = compareFrames(JSON.parse(await readFile(compare, 'utf8')), report);
    await writeFile(join(output, 'salon.json'), JSON.stringify(report, null, 2) + '\n');
} finally {
    await browser.close();
}
