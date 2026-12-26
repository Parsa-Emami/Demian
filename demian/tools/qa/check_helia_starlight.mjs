import { act } from '../../resources/js/game/rendering2d/HeliaExpression.js';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { requestWorkerFromPage } from '../../tests/js/helpers/PwaWorkerClient.js';
import { trackHeliaCrops } from './track_helia_crops.mjs';
import { decodeContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { cuts, projectArenaPose } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { HELIA_CLASSIC_INTEGRITY } from '../../resources/js/game/characters/HeliaStarlight.js';

const [, , url, output] = process.argv;
assert.ok(url && output && ['127.0.0.1', 'localhost'].includes(new URL(url).hostname));
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
const report = { browser: browser.version(), physicalDevice: false, results: [] };

async function combatProbes(profile) {
    const root = new URL('../../public/assets/starlight/helia/16.19/', import.meta.url);
    const load = async path => JSON.parse(await readFile(new URL(path + '.json', root)));
    const data = await load('world/contours');
    const poses = {};
    for (const group of ['combat', 'jump']) {
        const atlas = await load(group + '/' + profile);
        const unit = atlas.canvas[0] / 160;
        for (const direction of ['right', 'left']) {
            for (const [key, [index, , dx, dy]] of Object.entries(data[group][direction])) {
                const sample = projectArenaPose(decodeContour(data.joints[index]), key);
                const { angle, collar, nod = 0, follow } = act({ ...sample, expression: key });
                const [id, n] = key.replace('~', '').split('_');
                const frames = key.endsWith('~') ? atlas.midpoints : atlas.frames;
                poses[group + '/' + direction + '/' + key] = {
                    angle: angle * .27 + nod + follow * .025, collar, dx, dy, unit, rect: frames[direction][id][Number(n)],
                };
            }
        }
    }
    const hash = Buffer.from(HELIA_CLASSIC_INTEGRITY.slice(7), 'base64').toString('hex');
    return { poses, hash, head: cuts.e };
}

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
    const result = await page.evaluate(async ({ poses, hash, head }) => {
        const app = window.demianGameApplication;
        app.runtime.pause({ notifyGame: false });
        const game = app.activeGame;
        const pack = game.referenceAnimation?.pack;
        const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        ctx.canvas.width = 224;
        ctx.canvas.height = 192;
        const draw = ctx.drawImage;
        let expected, draws = 0, least = Infinity, pose;
        ctx.drawImage = function (image, ...args) {
            draw.call(this, image, ...args);
            if (pack.classicContours) {
                const observed = window.heliaCombatHeads.get(image);
                if (!observed || observed.source !== expected.image || observed.source !== pack.classicContours.turnaround) {
                    throw Error('Missing classic combat head');
                }
                const [, , w, h, x, y] = pose.rect;
                const margin = Math.min(Math.ceil(pose.unit * 15), Math.floor((256 - Math.max(w, h)) / 2));
                const scale = game.model.player.bodyHeight / pack.bodyHeight;
                const width = w + 2 * margin, height = h + 2 * margin;
                const target = [0, 0, width * 2, height * 2, (x - margin - pack.pivot[0]) * scale,
                    (y - margin - pack.pivot[1]) * scale, width * scale, height * scale];
                if (args.length !== 8 || target.some((n, i) => Math.abs(args[i] - n) > .001)) throw Error('Incorrect combat placement');
                const side = expected.direction === 'right' ? 1 : -1;
                const matrix = new DOMMatrix()
                    .translate(2 * (margin + pose.dx * pose.unit / 100), 2 * (margin + h + pose.dy * pose.unit / 100))
                    .scale(2 * side * pose.unit, 2 * pose.unit).translate(...pose.collar)
                    .rotate(pose.angle * 180 / Math.PI).scale(head.side * .282, .282).translate(-head.cx, -head.cy);
                if (['a','b','c','d','e','f'].some(k => Math.abs(matrix[k] - observed.matrix[k]) > .002)) {
                    throw Error('Incorrect combat pose transform ' + draws);
                }
                draws++;
                return;
            }
            const crop = window.heliaCrops.get(image);
            if (crop?.source === expected.image && crop.box.every((n, i) => n === expected.rect[i])) draws++;
        };
        if (!pack || pack.character !== 'helia' || pack.presentationRevision !== '16.19'
            || pack.directionalJump?.presentationRevision !== '16.19') throw Error('Wrong combat actor');
        const { atlas } = game.avatar;
        const imageHash = await window.heliaTextures.get(game.avatar.texture.image.src);
        if (pack.classicContours) {
            if (imageHash !== hash || atlas.meta.imageRevision !== hash || atlas.contours !== pack.classicContours
                || atlas.contours.turnaround !== game.avatar.texture.image) throw Error('Incorrect classic combat image');
        } else if (imageHash !== atlas.meta.imageRevision || !atlas.frames[atlas.animations.idle.frames[0]].face?.image.complete) {
            throw Error('World face or body was not bound to the fighter');
        }
        let count = 0, motions = 0;
        for (const group of [pack, pack.directionalJump]) {
            for (const direction of ['right', 'left']) {
                for (const [id, clip] of Object.entries(group.clips[direction])) {
                    motions++;
                    for (const [i, rect] of [...clip.frames, ...clip.midpoints].entries()) {
                        if (!rect) continue;
                        const key = id + '_' + (i % clip.frames.length) + (i >= clip.frames.length ? '~' : '');
                        pose = poses[(group === pack ? 'combat' : 'jump') + '/' + direction + '/' + key];
                        if (rect.some((n, j) => n !== pose.rect[j])) throw Error('Incorrect rectangle for ' + key);
                        expected = { rect, direction, image: group.images[direction], pivot: pack.pivot, bodyHeight: pack.bodyHeight };
                        ctx.clearRect(0, 0, 224, 192);
                        game.renderer.drawPlayer(ctx, game.model, game.avatar, 112, -156, 1, { sample: () => expected });
                        if (draws !== ++count) throw Error('Incorrect rendered crop ' + count);
                        const data = ctx.getImageData(32, 54, 160, 112).data;
                        let coverage = 0;
                        for (let i = 3; i < data.length; i += 4) if (data[i] > 192) coverage++;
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
            direct: Boolean(pack.classicContours), motions, draws, minimumVisiblePixels: least, activeClip: game.referenceAnimation.sample().id };
    }, await combatProbes(offline ? 'lite' : 'detail'));
    if (result.classic === '17.0') assert.equal(result.direct, true);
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
            const cdp = await context.newCDPSession(page);
            await cdp.send('Network.enable');
            await context.setOffline(true);
            await page.reload({ waitUntil: 'domcontentloaded' });
            await cdp.send('Network.overrideNetworkState', {
                offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
            });
            assert.deepEqual(await page.evaluate(async () => {
                const blocked = await fetch('/probe-offline', { method: 'POST', cache: 'no-store' })
                    .then(() => false, () => true);
                return [navigator.onLine, blocked];
            }), [false, true]);
        }
        report.results.push({ offline, ...await enterArena(page, offline) });
    }
    assert.deepEqual(errors, []);
    await writeFile(join(output, 'starlight.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(report);
} finally {
    await browser.close();
}
