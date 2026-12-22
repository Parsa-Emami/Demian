import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { requestWorkerFromPage } from '../../tests/js/helpers/PwaWorkerClient.js';
import { trackHeliaCrops } from './track_helia_crops.mjs';

const [, , url, output] = process.argv;
assert.ok(url && output && ['127.0.0.1', 'localhost'].includes(new URL(url).hostname));
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
const report = { browser: browser.version(), physicalDevice: false, results: [] };

async function enterArena(page, offline) {
    await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
    await page.evaluate(() => window.demianGameApplication.launchGame('boss-arena', { seed: 42 }));
    await page.locator('[data-boss-entry] [name="mode"]').selectOption('practice');
    await page.locator('[data-boss-entry] [name="difficulty"]').selectOption('story');
    await page.locator('[data-boss-entry] [name="character"]').selectOption('helia');
    await page.locator('[data-boss-start]').click();
    await page.waitForFunction(() => window.demianGameApplication.activeGame?.running);
    await page.waitForFunction(() => {
        if (!document.querySelector('meta[name="demian-helia-classic"]')) return true;
        const atlas = window.demianGameApplication.activeGame.avatar?.atlas;
        return atlas?.meta.classicRevision === '17.0' && atlas.contours?.turnaround?.naturalWidth === 1920;
    });
    const result = await page.evaluate(async () => {
        const app = window.demianGameApplication;
        app.runtime.pause({ notifyGame: false });
        const game = app.activeGame;
        const pack = game.referenceAnimation?.pack;
        const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        ctx.canvas.width = 224;
        ctx.canvas.height = 192;
        const draw = ctx.drawImage;
        let expected, draws = 0, least = Infinity;
        ctx.drawImage = function (image, ...args) {
            draw.call(this, image, ...args);
            const crop = window.heliaCrops.get(image);
            if (crop?.source === expected.image && crop.box.every((n, i) => n === expected.rect[i])) draws++;
        };
        if (!pack || pack.character !== 'helia' || pack.presentationRevision !== '16.19'
            || pack.directionalJump?.presentationRevision !== '16.19') throw Error('Wrong combat actor');
        const { atlas } = game.avatar;
        const imageHash = await window.heliaTextures.get(game.avatar.texture.image.src);
        if (imageHash !== atlas.meta.imageRevision || !atlas.frames[atlas.animations.idle.frames[0]].face?.image.complete) {
            throw Error('World face or body was not bound to the fighter');
        }
        let count = 0, motions = 0;
        for (const group of [pack, pack.directionalJump]) {
            for (const direction of ['right', 'left']) {
                for (const clip of Object.values(group.clips[direction])) {
                    motions++;
                    for (const rect of [...clip.frames, ...clip.midpoints.filter(Boolean)]) {
                        expected = { rect, image: group.images[direction], pivot: pack.pivot, bodyHeight: pack.bodyHeight };
                        ctx.clearRect(0, 0, 224, 192);
                        game.renderer.drawPlayer(ctx, game.model, game.avatar, 112, -156, 1, { sample: () => expected });
                        if (draws !== ++count) throw Error('Incorrect rendered crop ' + count);
                        const data = ctx.getImageData(32, 54, 160, 112).data;
                        let coverage = 0;
                        for (let i = 3; i < data.length; i += 4) if (data[i] > 64) coverage++;
                        least = Math.min(least, coverage);
                    }
                }
            }
        }
        for (let i = 0; i < 10; i++) game.fixedUpdate(1 / 60, { right: true });
        for (let i = 0; i < 6; i++) game.fixedUpdate(1 / 60, { light: i === 0 });
        game.render(1);
        return { profile: pack.profile, world: atlas.meta.variant, edition: pack.presentationRevision,
            classic: atlas.meta.classicRevision, turnaroundWidth: atlas.contours?.turnaround?.naturalWidth,
            motions, draws, minimumVisiblePixels: least, activeClip: game.referenceAnimation.sample().id };
    });
    assert.equal(result.motions, 84);
    assert.equal(result.draws, 1574);
    assert.ok(result.minimumVisiblePixels > 200);
    assert.equal(result.activeClip, 'light-1');
    assert.equal(result.profile, offline ? 'lite' : 'detail');
    assert.equal(result.world, result.profile);
    await page.screenshot({ path: join(output, (offline ? 'offline' : 'online') + '-strike.png') });
    return result;
}

try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.addInitScript(trackHeliaCrops);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 45000 });
    const installed = await requestWorkerFromPage(page, 'DEMIAN_PACK_DOWNLOAD', 'boss-arena');
    assert.equal(installed.games['boss-arena'], true);
    for (const offline of [false, true]) {
        if (offline) {
            await context.setOffline(true);
            await page.reload({ waitUntil: 'domcontentloaded' });
        }
        report.results.push({ offline, ...await enterArena(page, offline) });
    }
    assert.deepEqual(errors, []);
    await writeFile(join(output, 'starlight.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(report);
} finally {
    await browser.close();
}
