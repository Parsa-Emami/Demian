import assert from 'node:assert/strict';
import { capture } from './capture-frames.mjs';

const directions = ['w', 'nw', 'n', 'ne', 'e', 'se', 's', 'sw'];
const profiles = [
    { name: 'helia-desktop', slug: 'helia', width: 1280, height: 720, mobile: false, reduced: false },
    { name: 'helia-portrait', slug: 'helia', width: 390, height: 844, mobile: true, reduced: false },
    { name: 'mojtaba-landscape', slug: 'mojtaba', width: 844, height: 390, mobile: true, reduced: true },
];

async function controls(page, mobile) {
    if (!mobile) {
        let held = [];
        const keys = { w: 'ArrowLeft', e: 'ArrowRight', n: 'ArrowUp', s: 'ArrowDown' };
        return async direction => {
            const next = Array.from(direction, code => keys[code]);
            for (const key of held) if (!next.includes(key)) await page.keyboard.up(key);
            for (const key of next) if (!held.includes(key)) await page.keyboard.down(key);
            held = next;
        };
    }
    const cdp = await page.context().newCDPSession(page);
    const box = await page.locator('[data-virtual-stick]').boundingBox();
    assert(box && box.width >= 44 && box.height >= 44, 'Virtual stick is missing or too small');
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await touch('touchStart', [{ x, y, id: 1 }]);
    return async direction => {
        if (!direction) return touch('touchEnd', []);
        const dx = Number(direction.includes('e')) - Number(direction.includes('w'));
        const dy = Number(direction.includes('s')) - Number(direction.includes('n'));
        const radius = Math.min(box.width, box.height) * .23 / Math.hypot(dx, dy);
        await touch('touchMove', [{ x: x + dx * radius, y: y + dy * radius, id: 1 }]);
    };
}

await capture('world', profiles, async ({ page, profile: { name, slug, mobile, reduced }, frame, press }) => {
    await press('[data-shell-action="continue"]');
    await page.waitForFunction(slug => {
        const app = window.demianGameApplication;
        if (app.activeGameId !== 'open-world' || app.sessionState !== 'playing') return false;
        const game = app.activeGame;
        const actor = game.characterManager.activeEntity;
        const stream = game.pixelRenderer.cafe.stream;
        return game.firstFrameRendered && app.container.dataset.openWorldRenderState === 'ready'
            && game.chunkManager.stats().loaded > 0 && !stream.active.size && !stream.queue.length
            && actor.character.slug === slug && actor.texture.image.naturalWidth > 0;
    }, slug, { timeout: 45000 });
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 800));
    const actor = await page.evaluate(() => {
        const app = window.demianGameApplication;
        const actor = app.activeGame.characterManager.activeEntity;
        const { artRevision, imageRevision, variant } = actor.atlas.meta;
        return {
            slug: actor.character.slug, artRevision, imageRevision, variant, pivot: actor.atlas.pivot,
            reducedMotion: app.settings.resolvedReducedMotion(), quality: app.activeGame.pixelRenderer.cafe.stream.profile.quality,
            deviceScaleFactor: devicePixelRatio,
        };
    });
    assert.equal(actor.reducedMotion, reduced);
    assert.equal(actor.artRevision, '16.18');
    assert.deepEqual(actor.pivot, { x: .5, y: .94 });
    const samples = [];
    async function sample(label, frames, mode = 'FOLLOW') {
        const still = `${name}-${label}.png`;
        const count = await frame(frames, still);
        const reading = await page.evaluate(() => {
            const app = window.demianGameApplication;
            const game = app.activeGame;
            const renderer = game.pixelRenderer;
            const actor = game.characterManager.activeEntity;
            const { x, z } = game.characterManager.position();
            const chunks = game.chunkManager.stats();
            return {
                session: app.sessionState, mode: renderer.mode, camera: renderer.camera.position,
                zoom: renderer.camera.pixelsPerUnit, x, z, state: actor.state, direction: actor.animator.direction,
                sprite: actor.animator.currentFrameName(), chunks: chunks.loaded, budget: chunks.maxLoadedChunks,
                overflow: document.documentElement.scrollWidth > innerWidth + 2,
            };
        });
        assert.equal(reading.session, 'playing');
        assert.equal(reading.mode, mode);
        assert.equal(reading.overflow, false);
        assert(reading.chunks > 0 && reading.chunks <= reading.budget);
        if (directions.includes(label)) {
            const previous = samples.at(-1);
            assert.equal(reading.direction, label, name + ' direction');
            assert.equal(reading.state, 'walk');
            assert(Math.hypot(reading.x - previous.x, reading.z - previous.z) > .1, name + ' blocked on ' + label);
            assert(reading.sprite && reading.sprite !== previous.sprite, name + ' unchanged pose');
        }
        if (label === 'run') assert(['run', 'sprint'].includes(reading.state), 'Expected accelerated motion');
        if (label === 'jump') assert(['jump', 'fall'].includes(reading.state), 'Expected airborne motion');
        samples.push({ label, frame: count, still, ...reading });
    }
    await sample('spawn', 12);
    const move = await controls(page, mobile);
    for (const direction of directions) {
        await move(direction);
        await sample(direction, 12);
    }
    await move('');
    await sample('stop', 12);
    if (!mobile) {
        await page.keyboard.press('f');
        await sample('overview', 19, 'OVERVIEW');
        await page.keyboard.press('f');
        await sample('follow', 22);
        assert(samples.at(-1).zoom > samples.at(-2).zoom);
        await page.keyboard.down('Shift');
        await page.keyboard.down('ArrowUp');
        await sample('run', 16);
        await page.keyboard.press('Space');
        await sample('jump', 7);
        await sample('aisle', 24);
        await page.keyboard.up('ArrowUp');
        await page.keyboard.up('Shift');
        await sample('rest', 18);
    }
    return { input: mobile ? 'touch joystick' : 'keyboard', actor, samples };
});
