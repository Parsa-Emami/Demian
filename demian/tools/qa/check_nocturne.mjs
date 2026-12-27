import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { trackHeliaCrops } from './track_helia_crops.mjs';

const { values: { url, out } } = parseArgs({ options: {
    url: { type: 'string' }, out: { type: 'string' },
} });
assert(url && out && ['localhost', '127.0.0.1'].includes(new URL(url).hostname));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
const games = {
    'open-world': null,
    'dino-run': 'Space',
    'after-hours': '[data-shift-action="confirm"]',
    'cafe-rush': '[data-rush-action="confirm"]',
    'cafe-critters': '[data-critters-dialog-action="confirm"]',
    'coffee-crash': '[data-coffee-dialog-action="start"]',
    'cafe-drift': '[data-drift-practice]',
    'boss-arena': '[data-boss-start]',
};
const errors = [];
const report = [];
const arrivals = [];
try {
    for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1280, 720]]) {
        const mobile = width < 1000;
        const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile,
            isMobile: mobile, deviceScaleFactor: 1, serviceWorkers: 'block' });
        page.on('pageerror', e => errors.push(e.message));
        let resume;
        const ready = new Promise(resolve => { resume = resolve; });
        await page.route(/\/build\/assets\/app-.*\.js$/, async route => {
            await ready;
            await route.continue();
        });
        try {
            await page.goto(url, { waitUntil: 'commit' });
            await page.locator('.nocturne-arrival').waitFor();
            assert.equal(await page.locator('[data-lobby-active-name]').textContent(), 'هلیا');
            assert.equal(await page.locator('[data-lobby-active-avatar]').evaluate(async img => {
                await img.decode();
                return img.naturalWidth;
            }), 688);
            const bounds = await page.evaluate(async () => {
                await document.fonts.ready;
                const read = selector => {
                    const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
                    return { x, y, width, height };
                };
                return { player: read('.lobby__player'), text: read('.nocturne-arrival span') };
            });
            const { player, text } = bounds;
            assert(text.width > 90 && text.x >= 0 && text.x + text.width <= width);
            assert(text.y >= 0 && text.y + text.height <= height);
            assert(Math.abs(text.x + text.width / 2 - player.x - player.width / 2) <= 1);
            arrivals.push({ width, height, ...bounds });
            await page.locator('[data-shell-action="play"]').click();
        } finally {
            resume();
        }
        await page.locator('[data-game-launch="open-world"]').waitFor();
        await page.close();
    }
    for (const [width, height] of [[1440, 840], [390, 844]]) {
        const mobile = width === 390;
        const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile,
            isMobile: mobile, deviceScaleFactor: 1, serviceWorkers: 'block' });
        page.on('pageerror', e => errors.push(e.message));
        page.on('response', r => { if (r.status() >= 400) errors.push([r.status(), new URL(r.url()).pathname]); });
        await page.addInitScript(trackHeliaCrops);
        let musicRequests = 0;
        page.on('request', request => { if (request.url().endsWith('nocturne.mp3')) musicRequests++; });
        const press = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
        const menu = () => page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        const capture = name => page.screenshot({ path: join(out, width + '-' + name + '.png'), animations: 'disabled' });
        const button = '[data-menu-music]';
        const playing = () => page.waitForFunction(() => {
            const music = window.demianGameApplication.feedback.menuMusic.track;
            return music && music.currentTime > .1 && !music.paused && music.loop;
        });
        await page.goto(url);
        await menu();
        const preferences = () => page.evaluate(() => {
            const app = window.demianGameApplication, s = app.settings.snapshot();
            return [app.characterVisuals.activeSlug, s.quality, s.frameRate, app.root.dataset.renderQuality, s.musicEnabled];
        });
        assert.deepEqual(await preferences(), ['helia', 'high', '60', 'high', true]);
        assert.equal(musicRequests, 0);
        await page.locator('[data-lobby-figure]').evaluate(i => i.decode());
        assert.equal(await page.locator('[data-lobby-figure]').evaluate(i => i.naturalHeight), 1230);
        await capture('home');
        await press(button);
        await playing();
        await press(button);
        assert.equal((await preferences()).at(-1), false);
        await page.reload();
        await menu();
        assert.equal((await preferences()).at(-1), false);
        await press(button);
        await playing();
        for (const [id, start] of Object.entries(games)) {
            await press('[data-shell-action="play"]');
            const launch = '[data-game-launch="' + id + '"]';
            if (!await page.locator(launch).count() && id === 'boss-arena') break;
            await page.locator(launch).waitFor();
            if (id === 'open-world') {
                await page.locator('.demian-game__art img').evaluateAll(imgs => Promise.all(imgs.map(i => i.decode())));
                const frames = await page.locator('.demian-game__art').evaluateAll(items => items.map(item => {
                    const frame = getComputedStyle(item, '::after');
                    return [frame.top, frame.bottom, frame.pointerEvents];
                }));
                assert(frames.length >= 7);
                for (const frame of frames) assert.deepEqual(frame, ['0px', '0px', 'none']);
                await capture('library');
            }
            await press(launch);
            await page.waitForFunction(id => window.demianGameApplication.firstPlayableFrame.last?.gameId === id, id);
            if (id === 'dino-run') {
                if (mobile) await press('.runner-ready [data-input-press="jump"]');
                else await page.keyboard.press('Space');
                await page.waitForFunction(() => window.demianGameApplication.activeGame.model.tick >= 10);
            } else if (start) await press(start);
            if (id === 'boss-arena') {
                await page.waitForFunction(() => window.demianGameApplication.activeGame.running);
                assert.equal(await page.evaluate(() => window.demianGameApplication.activeGame.referenceAnimation
                    ?.pack.directionalJump?.presentationRevision), '16.19');
            }
            assert.equal(await page.evaluate(() => window.demianGameApplication.feedback.menuMusic.track.paused), true);
            const portrait = ['cafe-critters', 'coffee-crash', 'cafe-drift'].includes(id);
            if (portrait) {
                const picture = page.locator('[data-player-character-portrait]');
                await picture.waitFor({ state: 'visible' });
                assert.equal(await picture.evaluate(async img => { await img.decode(); return img.naturalWidth; }), 688);
            } else {
                await page.evaluate(() => {
                    const ctx = window.demianGameApplication.activeGame.context.renderer.bufferContext;
                    const draw = ctx.drawImage;
                    window.nocturneDraws = { lit: 0, direct: 0, tailored: 0 };
                    window.restoreDraw = () => { ctx.drawImage = draw; };
                    ctx.drawImage = function (image, ...args) {
                        const game = window.demianGameApplication.activeGame;
                        const avatar = game.characterManager?.activeEntity ?? game.avatar ?? game.avatars?.player;
                        const crop = window.heliaCrops.get(image);
                        const source = crop?.source;
                        const expected = game.referenceAnimation?.sample().image ?? avatar?.texture.image;
                        if (source && source === expected) {
                            window.nocturneDraws.lit++;
                            if (crop.tailored) {
                                window.nocturneDraws.tailored++;
                                window.nocturneDraws.density = crop.factor;
                            }
                        }
                        if (avatar && image === avatar.texture.image) window.nocturneDraws.direct++;
                        return draw.call(this, image, ...args);
                    };
                });
                await page.waitForFunction(id => id === 'dino-run' ? window.nocturneDraws.direct > 2
                    : window.nocturneDraws.tailored > 2, id, { timeout: 8000 });
                const row = await page.evaluate(() => {
                    window.restoreDraw();
                    const game = window.demianGameApplication.activeGame;
                    const a = game.characterManager?.activeEntity ?? game.avatar ?? game.avatars?.player;
                    return { ...window.nocturneDraws, variant: a.atlas.meta.variant, revision: a.atlas.meta.artRevision,
                        presentation: game.referenceAnimation?.pack.presentationRevision ?? a.atlas.meta.presentationRevision,
                        groundTravel: Boolean(a.animator.worldLocomotion) };
                });
                if (id === 'dino-run') {
                    assert.equal(row.variant, 'runner');
                    assert.equal(row.revision, '16.9');
                    assert.equal(row.lit, 0);
                } else {
                    const expected = await page.evaluate(() => window.demianGameApplication.characterVisuals.openingVariant());
                    if (expected === 'detail') assert.equal(row.variant, 'detail');
                    assert.equal(row.revision, '16.18');
                    assert.equal(row.presentation, '16.19');
                    const densities = { lite: 8, compact: 7, runtime: 4, mobile: 4, detail: 3 };
                    assert.equal(row.density, id === 'boss-arena' ? 2 : densities[row.variant]);
                    if (id !== 'boss-arena') assert(row.groundTravel);
                }
                report.push({ width, id, ...row });
            }
            if (portrait) report.push({ width, id, portrait: 688 });
            await capture(id);
            console.log(width, id, 'ok');
            await page.evaluate(() => window.demianGameApplication.exitGame());
            await menu();
            await playing();
        }
        await page.evaluate(() => {
            const app = window.demianGameApplication;
            app.characterVisuals.setActiveSlug('darya');
            app.settings.update({ quality: 'balanced', frameRate: '30', musicEnabled: false });
        });
        await page.reload();
        await menu();
        assert.deepEqual(await preferences(), ['darya', 'balanced', '30', 'balanced', false]);
        assert.deepEqual(errors, []);
        await page.close();
    }
    await writeFile(join(out, 'playtest.json'), JSON.stringify({ report, arrivals, errors }, null, 2) + '\n');
} finally {
    await browser.close();
}
