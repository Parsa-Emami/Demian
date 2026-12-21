import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values: { url, out, reference, compare } } = parseArgs({ options: {
    url: { type: 'string' }, out: { type: 'string' }, reference: { type: 'boolean', default: false },
    compare: { type: 'string' },
} });
assert(url && out && !(reference && compare), 'Pass --url http://127.0.0.1:4356/ --out /tmp/foyer [--reference | --compare /tmp/ref/foyer.json]');
const { version, sourceCommit, releaseId } = await (await fetch(new URL('release-version.json', url))).json();
if (reference) assert.equal(version, '3.9.0');
const output = resolve(out);
await mkdir(output, { recursive: true });
const profiles = [
    { name: 'desktop', width: 1280, height: 720, mobile: false, reduced: false },
    { name: 'portrait', width: 390, height: 844, mobile: true, reduced: false },
    { name: 'landscape', width: 844, height: 390, mobile: true, reduced: true },
];
const shots = [
    { name: 'entrance', x: .36, z: -4.68 },
    { name: 'library', x: -1.8, z: -13.32 },
    { name: 'terrace', x: .36, z: 6.12 },
    { name: 'lounge', x: .36, z: -68.76 },
];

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
        await document.fonts.ready;
        const app = window.demianGameApplication;
        const game = app.activeGame;
        const { garden } = game.pixelRenderer;
        app.runtime.pause({ notifyGame: false });
        return {
            revision: game.characterManager.activeEntity.atlas.meta.artRevision,
            reducedMotion: app.settings.resolvedReducedMotion(),
            images: [...garden.images.keys()].sort(),
        };
    });
}

async function survey(page, position, file) {
    await page.evaluate(({ x, z }) => {
        const game = window.demianGameApplication.activeGame;
        game.characterManager.setPosition({ x, z });
        game.focusCharacter();
        game.renderScene({ strict: true });
    }, position);
    await page.waitForFunction(() => {
        const { stream } = window.demianGameApplication.activeGame.pixelRenderer.cafe;
        return !stream.active.size && !stream.queue.length;
    });
    const { png, thumbnail, ...stats } = await page.evaluate(() => {
        const app = window.demianGameApplication;
        const game = app.activeGame;
        const renderer = game.pixelRenderer;
        const { camera, sceneCache } = renderer;
        const actor = game.characterManager.activeEntity;
        const manager = { activeEntity: actor, entities: new Map([['helia', actor]]) };
        const draw = () => renderer.render({ characterManager: manager, discovery: game.discovery, environmentPractice: true });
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
        sample.width = 96;
        sample.height = 64;
        const ctx = sample.getContext('2d');
        ctx.drawImage(sceneCache.canvas, 0, 0, sample.width, sample.height);
        const data = ctx.getImageData(0, 0, sample.width, sample.height).data;
        const colors = new Set(new Uint32Array(data.buffer)).size;
        const { x, z } = game.characterManager.position();
        const feet = camera.worldToScreen({ x, z });
        const scale = innerWidth / camera.viewportWidth;
        return {
            x, z, footX: feet.x * scale, footY: feet.y * innerHeight / camera.viewportHeight,
            bodySize: 3.75 * camera.pixelsPerUnit * scale,
            cacheBytes: after.bytes, reused: after.builds === before.builds && after.hits === before.hits + 1,
            failedTiles: renderer.cafe.stream.stats().failed, colors, thumbnail: sample.toDataURL(), png: screen.toDataURL(),
        };
    });
    const { width, height } = page.viewportSize();
    assert(Math.hypot(stats.x - position.x, stats.z - position.z) < .01, file + ' placement');
    assert(stats.footX > 0 && stats.footX < width && stats.footY > stats.bodySize && stats.footY < height, file + ' framing');
    assert(Math.abs(stats.bodySize - 90) < .01 && stats.reused && !stats.failedTiles, file + ' camera or cache');
    const bytes = Buffer.from(png.split(',')[1], 'base64');
    assert(stats.colors > 200 && bytes.length > 5000, file + ' missing static scene');
    await writeFile(join(output, file), bytes);
    return { file, ...stats, staticSampleSha256: createHash('sha256').update(thumbnail).digest('hex') };
}

async function check(browser, { name, width, height, mobile, reduced }, fallback = false) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile,
        reducedMotion: reduced ? 'reduce' : 'no-preference', deviceScaleFactor: mobile ? 2 : 1, serviceWorkers: 'block' });
    const errors = [];
    const blocked = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(new URL(r.url()).pathname); });
    if (fallback) await page.route('**/assets/environments/foyer-v1/**', route => {
        blocked.push(new URL(route.request().url()).pathname.split('/').pop());
        return route.abort();
    });
    try {
        const actor = await enter(page, mobile);
        assert.equal(actor.revision, '16.18');
        assert.equal(actor.reducedMotion, reduced);
        for (const key of ['runner', 'canal', 'planter']) assert(actor.images.includes(key), key);
        for (const key of ['parquet', 'salon', 'loggia']) assert.equal(actor.images.includes(key), !reference && !fallback, key);
        if (fallback) assert.deepEqual([...new Set(blocked)].sort(), ['loggia.webp', 'parquet.webp', 'salon.webp']);
        const frames = [];
        for (const shot of fallback ? shots.slice(0, 1) : shots) {
            frames.push(await survey(page, shot, name + '-' + shot.name + '.png'));
        }
        assert.deepEqual(errors, []);
        assert.deepEqual(await page.evaluate(() => [...window.demianGameApplication.runtime.errorCounts]), []);
        console.log(name, frames.map(f => f.staticSampleSha256.slice(0, 8)).join(' '));
        return { name, width, height, mobile, ...actor, blocked: blocked.sort(), frames };
    } finally {
        await page.close();
    }
}

function compareFrames(before, after) {
    assert(before.reference && before.version === '3.9.0' && before.releaseId !== after.releaseId);
    assert.equal(before.browser, after.browser, 'Use the same Chromium version for pixel comparisons');
    for (const { name } of profiles) {
        const old = before.profiles.find(profile => profile.name === name);
        const current = after.profiles.find(profile => profile.name === name);
        for (const frame of current.frames) {
            const prior = old.frames.find(sample => sample.file === frame.file);
            for (const key of ['x', 'z', 'footX', 'footY', 'bodySize', 'cacheBytes']) {
                assert.equal(frame[key], prior[key], frame.file + ' ' + key);
            }
            if (frame.file.endsWith('-lounge.png')) assert.equal(frame.staticSampleSha256, prior.staticSampleSha256, frame.file);
            if (/-(entrance|library)\.png$/.test(frame.file)) assert.notEqual(frame.staticSampleSha256, prior.staticSampleSha256, frame.file);
        }
    }
    const original = before.profiles.find(p => p.name === 'portrait').frames[0];
    const fallback = after.profiles.find(p => p.name === 'fallback').frames[0];
    assert.equal(fallback.staticSampleSha256, original.staticSampleSha256, 'Blocked art must restore the original portrait scene');
    return { referenceRelease: before.releaseId, unchangedFallback: true, changedEntranceAndLibrary: true, unchangedLounge: true, sameFramingAndCacheBytes: true };
}

const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE || undefined,
    args: ['--disable-gpu', '--disable-dev-shm-usage'] });
try {
    const report = { version, releaseId, sourceCommit, reference, browser: browser.version(),
        method: 'Software Chromium, emulated touch, Helia selected through the menu. Canvas only, paused simulation, isolated actor, fixed scene time and direct placements including the separated terrace. Static samples hash 96 by 64 thumbnails of the cached scene.',
        profiles: [] };
    for (const profile of profiles) report.profiles.push(await check(browser, profile));
    if (!reference) report.profiles.push(await check(browser, { ...profiles[1], name: 'fallback' }, true));
    if (compare) report.comparison = compareFrames(JSON.parse(await readFile(compare, 'utf8')), report);
    await writeFile(join(output, 'foyer.json'), JSON.stringify(report, null, 2) + '\n');
} finally {
    await browser.close();
}
