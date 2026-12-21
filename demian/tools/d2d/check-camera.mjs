import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { defaultFollowScale } from '../../resources/js/game/core/CameraController.js';
import { chromium } from 'playwright';

const { values: { url, out, reference } } = parseArgs({ options: {
    url: { type: 'string' }, out: { type: 'string' }, reference: { type: 'boolean', default: false },
} });
assert(url && out, 'Pass --url http://127.0.0.1:4342/ --out /tmp/camera [--reference]');
const { version, releaseId, sourceCommit } = await (await fetch(new URL('release-version.json', url))).json();
if (reference) assert.equal(version, '3.8.0');
const output = resolve(out);
await mkdir(output, { recursive: true });

function readCamera() {
    const app = window.demianGameApplication;
    const game = app.activeGame;
    const { camera, mode } = game.pixelRenderer;
    const { x, z } = game.characterManager.position();
    const point = camera.worldToScreen({ x, z });
    const inverse = camera.screenToWorld(point);
    const { width, height } = app.rendererService.canvas.getBoundingClientRect();
    const scale = width / camera.viewportWidth;
    const logical = app.rendererService.logicalDimensions();
    if (logical.width !== camera.viewportWidth || logical.height !== camera.viewportHeight) {
        throw Error('Projection does not match the active render buffer');
    }
    const { minX, maxX, minZ, maxZ } = game.manifest.bounds;
    const tl = camera.worldToScreen({ x: minX, z: minZ });
    const br = camera.worldToScreen({ x: maxX, z: maxZ });
    return {
        session: app.sessionState, mode, x, z, cameraX: camera.position.x, cameraZ: camera.position.z,
        width, height, zoom: camera.pixelsPerUnit * scale,
        footX: point.x * scale, footY: point.y * height / camera.viewportHeight,
        inverseError: Math.hypot(inverse.x - x, inverse.z - z) * camera.pixelsPerUnit,
        overviewMargin: Math.min(tl.x, tl.y, camera.viewportWidth - br.x, camera.viewportHeight - br.y),
        overflow: document.documentElement.scrollWidth > innerWidth + 2,
        reduced: app.settings.resolvedReducedMotion(), errors: [...app.runtime.errorCounts],
    };
}

async function beginWalk(page, cdp) {
    if (!cdp) {
        await page.keyboard.down('ArrowUp');
        return () => page.keyboard.up('ArrowUp');
    }
    const box = await page.locator('[data-virtual-stick]').boundingBox();
    assert(box && box.width >= 44 && box.height >= 44);
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ x, y: y - Math.min(box.width, box.height) * .24, id: 1 }],
    });
    return () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function zoom(page, cdp, inward) {
    const { width, height } = page.viewportSize();
    const x = width / 2, y = height * .48;
    const spread = inward ? [.2, .24, .28, .32] : [.32, .26, .2, .14];
    const targets = await page.evaluate(({ x, y, mobile, initial }) => {
        const canvas = window.demianGameApplication.rendererService.canvas;
        return (mobile ? [1 - initial, 1 + initial] : [1]).every(f => document.elementFromPoint(x * f, y) === canvas);
    }, { x, y, mobile: Boolean(cdp), initial: spread[0] });
    assert(targets, 'Canvas does not receive zoom gestures');
    if (!cdp) {
        await page.mouse.move(x, y);
        await page.mouse.wheel(0, inward ? -240 : 480);
        return;
    }
    for (const [i, amount] of spread.entries()) {
        await cdp.send('Input.dispatchTouchEvent', {
            type: i === 0 ? 'touchStart' : 'touchMove',
            touchPoints: [{ x: x * (1 - amount), y, id: 1 }, { x: x * (1 + amount), y, id: 2 }],
        });
        await page.clock.runFor(32);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function check(page, { name, mobile, reduced, resize }) {
    const cdp = mobile ? await page.context().newCDPSession(page) : null;
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.install();
    await page.goto(url);
    await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
    await page.evaluate(() => window.demianGameApplication.launchGame('open-world'));
    await page.waitForFunction(() => {
        const app = window.demianGameApplication;
        const game = app.activeGame;
        return app.sessionState === 'playing' && game.firstFrameRendered
            && game.characterManager.activeEntity.texture.image.naturalWidth > 0;
    });
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 800));
    await page.evaluate(() => {
        const manager = window.demianGameApplication.activeGame.characterManager;
        const actor = manager.collisionScope.get(manager.activeColliderId());
        actor.mask &= ~actor.layer;
    });
    const frames = {};
    async function sample(label, ms, mode = 'FOLLOW') {
        await page.clock.runFor(ms);
        const s = await page.evaluate(readCamera);
        assert.equal(s.session, 'playing');
        assert.equal(s.mode, mode, name + ' ' + label);
        assert.equal(s.reduced, reduced);
        assert.deepEqual(s.errors, []);
        assert.equal(s.overflow, false);
        assert.deepEqual({ width: s.width, height: s.height }, page.viewportSize());
        assert(s.inverseError < .01 && s.zoom > 0 && Number.isFinite(s.zoom));
        assert(s.footX > 0 && s.footX < s.width && s.footY > 3.75 * s.zoom && s.footY < s.height, name + ' actor offscreen at ' + label);
        if (label) {
            const file = name + '-' + label + '.png';
            const image = await page.screenshot({ path: join(output, file), scale: 'css' });
            assert(image.length > 3000, 'Empty screenshot');
            frames[label] = { file, ...s };
        }
        return s;
    }

    const start = await sample('start', 320);
    const expected = s => reference ? 24 : defaultFollowScale(s.width, s.height);
    assert(Math.abs(start.zoom - expected(start)) < .03, name + ' default body scale');
    const release = await beginWalk(page, cdp);
    const motion = [start];
    for (let i = 1; i <= 12; i++) motion.push(await sample(i === 12 ? 'moving' : null, 80));
    await release();
    const end = motion.at(-1);
    assert(start.z - end.z > 1 && start.cameraZ - end.cameraZ > .5, name + ' northward follow');
    const steps = motion.slice(1).map((s, i) => (motion[i].cameraZ - s.cameraZ) * start.zoom);
    assert(Math.min(...steps) >= -1 && Math.max(...steps) / start.zoom < 22 / 24, name + ' follow discontinuity');
    const stop = await sample('stop', 1120);
    const idle = await sample(null, 320);
    const drift = Math.hypot(stop.cameraX - idle.cameraX, stop.cameraZ - idle.cameraZ) * stop.zoom;
    assert(drift < .75, name + ' camera still drifting ' + drift);

    await page.keyboard.press('f');
    const transition = await sample(null, 64, 'OVERVIEW');
    const overview = await sample('overview', 1056, 'OVERVIEW');
    assert(overview.zoom < start.zoom && overview.overviewMargin >= -1, name + ' incomplete overview');
    if (reduced) assert(Math.abs(transition.zoom - overview.zoom) < .01, 'Reduced motion must cut directly');
    else if (!reference) assert(transition.zoom > overview.zoom && transition.zoom < start.zoom, 'Expected a zoom blend');
    await page.keyboard.press('f');
    const follow = await sample(null, 1120);
    assert(Math.abs(follow.zoom - start.zoom) < .05, name + ' follow zoom');

    await zoom(page, cdp, true);
    const zoomed = await sample('zoom', 800);
    const ratio = zoomed.zoom / start.zoom;
    if (!reference) assert(ratio > 1.02 && ratio <= 1.251, name + ' manual zoom ' + ratio);
    assert(Math.hypot(zoomed.x - follow.x, zoomed.z - follow.z) < .01, name + ' zoom moved player');
    await zoom(page, cdp, false);
    const wide = await sample(null, 800);
    const wideRatio = wide.zoom / start.zoom;
    if (!reference) assert(wideRatio < .98 && wideRatio >= .819, name + ' wide zoom ' + wideRatio);
    assert(Math.hypot(wide.x - follow.x, wide.z - follow.z) < .01, name + ' wide zoom moved player');
    await page.keyboard.press('r');
    const reset = await sample(null, 80);
    assert(Math.abs(reset.zoom - start.zoom) < .05, name + ' reset zoom');

    await page.evaluate(() => {
        const game = window.demianGameApplication.activeGame;
        game.characterManager.setPosition(game.manifest.savePoint('save-restroom').position);
    });
    const relocated = await sample(null, 80);
    assert(Math.abs(reset.cameraZ - relocated.cameraZ) > 80, 'Camera trailed a teleport');
    await page.setViewportSize(resize);
    const resized = await sample('resize', 608);
    assert(Math.abs(resized.footX / resized.width - .5) < .4 && Math.abs(resized.zoom - expected(resized)) < .03);
    assert.deepEqual(errors, []);
    return { name, input: mobile ? 'stick and pinch' : 'keyboard and wheel', reduced, frames,
        playerTravel: start.z - end.z, cameraTravel: start.cameraZ - end.cameraZ, maxStepCss: Math.max(...steps),
        idleDriftCss: drift, transitionZoom: transition.zoom, zoomRatio: ratio, wideRatio, resetZoom: reset.zoom };
}

const browser = await chromium.launch({
    executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE || undefined, args: ['--disable-gpu', '--disable-dev-shm-usage'],
});
const report = { version, releaseId, sourceCommit, reference, browser: browser.version(),
    method: 'Stepped Chromium clock, software rendering, emulated touch. The player ignores NPC contacts on the test aisle. The relocation uses a local save point coordinate.',
    profiles: [] };
try {
    for (const profile of [
        { name: 'desktop', width: 1280, height: 720, mobile: false, reduced: false, resize: { width: 1440, height: 900 } },
        { name: 'portrait', width: 390, height: 844, mobile: true, reduced: false, resize: { width: 844, height: 390 } },
        { name: 'landscape', width: 844, height: 390, mobile: true, reduced: true, resize: { width: 320, height: 568 } },
    ]) {
        const { name, width, height, mobile, reduced } = profile;
        const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile,
            deviceScaleFactor: mobile ? 2 : 1, reducedMotion: reduced ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
        try {
            const result = await check(page, profile);
            report.profiles.push(result);
            console.log(name, 'idle drift (CSS px)', result.idleDriftCss, 'zoom ratio', result.zoomRatio);
        } finally {
            await page.close();
        }
    }
    await writeFile(join(output, 'camera.json'), JSON.stringify(report, null, 2) + '\n');
} finally {
    await browser.close();
}
