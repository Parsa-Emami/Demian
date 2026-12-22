import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { enter } from '../d2d/enter-world.mjs';
import { trackHeliaCrops } from '../qa/track_helia_crops.mjs';

const [, , url, output] = process.argv;
assert(url && output && ['127.0.0.1', 'localhost'].includes(new URL(url).hostname), 'Pass the URL of a locally served practice build and an output path');
const { version, sourceCommit } = await (await fetch(new URL('release-version.json', url))).json();

function measure() {
    const app = window.demianGameApplication, game = app.activeGame;
    const manager = game.characterManager, hero = manager.activeEntity;
    const renderer = game.pixelRenderer, queue = renderer.queue;
    const add = queue.add;
    const params = { characterManager: { activeEntity: hero, entities: new Map([['helia', hero]]) },
        discovery: game.discovery, environmentPractice: true };
    const log = [];
    let body;
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const draw = ctx.drawImage.bind(ctx);
    let sampled;
    ctx.drawImage = (source, ...args) => {
        sampled = window.heliaCrops.get(source);
        draw(source, ...args);
    };
    queue.add = function (item) {
        if (item.kind === 'player') body = item;
        return add.call(this, item);
    };
    function capture(label) {
        body = sampled = null;
        game.focusCharacter();
        if (!renderer.render(params) || !body?.silhouette || body.y !== hero.position.z) throw Error('Missing ground contact');
        const { left, top, right, bottom } = body.bounds;
        ctx.canvas.width = right - left;
        ctx.canvas.height = bottom - top;
        ctx.translate(-left, -top);
        body.silhouette(ctx);
        if (!sampled?.tailored || sampled.source !== hero.texture.image) throw Error('Missing fitted pose in ' + label);
        const pixels = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data;
        if (!pixels.some((v, i) => i % 4 === 3 && v > 128)) throw Error('Empty sprite');
        const animator = hero.animator;
        log.push([label, log.length + 1, app.sessionState, hero.direction, animator.animationName,
            animator.currentFrameName(), right - left]);
    }
    try {
        hero.setMovementResolver(null);
        hero.velocity.set(0, 0);
        for (const [index, heading] of ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'].entries()) {
            const angle = index * Math.PI / 4;
            for (const gait of ['walk', 'run', 'sprint']) {
                const magnitude = gait === 'run' ? .74 : 1;
                manager.setPosition({ x: -10 * Math.cos(angle), z: -12 - 10 * Math.sin(angle) });
                const input = { x: magnitude * Math.cos(angle), z: magnitude * Math.sin(angle), run: gait !== 'walk' };
                for (let i = 0; i < 42; i++) hero.update(1 / 60, input);
                if (hero.direction !== heading || hero.animator.animationName !== gait) throw Error(heading + '/' + gait);
                capture(heading + ' ' + gait);
                for (let i = 0; i < 150; i++) {
                    hero.update(1 / 60, { x: 0, z: 0, run: false });
                    if (i >= 35 && hero.animator.animationName === 'idle') break;
                }
                capture(heading + ' stand');
                const [move, stop] = log.slice(-2);
                if (hero.direction !== heading || !['idle', 'blink', 'ready'].includes(stop[4]) ||
                    move[6] !== stop[6]) throw Error(JSON.stringify([move, stop]));
            }
        }
        if (app.runtime.errorCounts.size) throw Error('Runtime error');
        return { log, variant: hero.atlas.meta.variant, sheet: hero.atlas.contours.turnaround.naturalWidth };
    } finally {
        queue.add = add;
    }
}

const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE,
    args: ['--disable-gpu', '--disable-dev-shm-usage'] });
const report = { version, sourceCommit, browser: browser.version(), physicalDeviceMeasured: false };
try {
    for (const [name, width, height, mobile, saveData] of [
        ['desktop', 1440, 900, false, false], ['normal', 390, 844, true, false], ['saveData', 390, 844, true, true],
    ]) {
        const errors = [];
        const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile,
            deviceScaleFactor: mobile ? 2 : 1, serviceWorkers: 'block' });
        page.on('pageerror', e => errors.push(e.message));
        await page.addInitScript(trackHeliaCrops);
        if (saveData) await page.addInitScript(() => Object.defineProperty(navigator.connection, 'saveData', { value: true }));
        await enter(page, mobile, url);
        await page.waitForFunction(() => window.demianGameApplication.activeGame.characterManager.activeEntity
            .atlas.contours?.turnaround?.complete);
        const data = await page.evaluate(measure);
        assert.equal(data.sheet, 1920);
        assert.equal(data.variant, saveData ? 'lite' : 'detail');
        assert.equal(data.log.length, 48);
        assert.deepEqual(errors, []);
        report[name] = { width, height, saveData, ...data, errors };
        console.log(name, data.variant, data.log.length);
        await page.close();
    }
    await writeFile(output, JSON.stringify(report, null, 2) + '\n');
} finally {
    await browser.close();
}
