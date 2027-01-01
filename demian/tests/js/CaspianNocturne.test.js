import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clearHeliaMaterials, drawActorFrame, lightHeliaCrop, nearestHeliaPose } from '../../resources/js/game/rendering2d/HeliaNocturne.js';
import { spriteDrawMetrics } from '../../resources/js/game/rendering2d/PixelActorRenderer.js';
import { criticalSpriteVariant } from '../../resources/js/game/performance/GameAssetWarmup.js';
import CharacterVisualService from '../../resources/js/game/characters/runtime/CharacterVisualService.js';
import CanvasCharacterAvatar from '../../resources/js/game/characters/CanvasCharacterAvatar.js';
import { DIRECTIONS } from '../../resources/js/game/characters/DirectionResolver.js';
import MenuMusic from '../../resources/js/game/services/MenuMusic.js';
import SettingsStore from '../../resources/js/game/settings/SettingsStore.js';

const pack = name => JSON.parse(readFileSync(new URL(
    '../../../playable/assets/characters/helia/helia-atlas-v16-' + name + '.json', import.meta.url)));
const runtime = pack('runtime');
const detail = pack('detail');

test('fresh high preferences respect explicit saves, device limits and dedicated runner warmup', () => {
    const store = new SettingsStore({ storage: null });
    assert.equal(store.snapshot().quality, 'high');
    assert.equal(store.snapshot().frameRate, '60');
    store.dispose();
    const saved = new SettingsStore({ storage: { getItem: () => '{"quality":"auto","frameRate":"30"}' } });
    assert.equal(saved.snapshot().quality, 'auto');
    assert.equal(saved.snapshot().frameRate, '30');
    saved.dispose();
    const performanceProfile = { tier: 'balanced', maxTextureSize: 4096, coarsePointer: true };
    const visuals = new CharacterVisualService({ initialSlug: 'helia', performanceProfile, storage: null });
    visuals.quality = 'high';
    assert.equal(criticalSpriteVariant('open-world', visuals), 'detail');
    assert.equal(criticalSpriteVariant('dino-run', visuals), 'lite');
    assert.equal(visuals.runtimeVariant({ player: false, slug: 'helia' }), 'lite');
    performanceProfile.tier = 'performance';
    assert.equal(visuals.openingVariant(), 'lite');
    performanceProfile.tier = 'high';
    performanceProfile.maxTextureSize = 2048;
    assert.equal(visuals.openingVariant(), 'lite');
    visuals.dispose();
});

test('lighting retains exact alpha at every subpixel including holes, fringe and the contact row', () => {
    const data = new Uint8ClampedArray([32,23,20,255, 0,0,0,0, 62,40,34,120, 194,190,182,255,
        62,40,32,89, 49,37,32,255, 255,140,110,255, 9,7,10,1, 21,18,20,255]);
    const original = data.slice();
    const output = new Uint8ClampedArray(data.length * 4);
    lightHeliaCrop(data, 3, 3, output);
    assert.deepEqual(data, original);
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
        const i = 4 * (y * 6 + x);
        assert.equal(output[i + 3], data[4 * ((y >> 1) * 3 + (x >> 1)) + 3]);
    }
    assert.ok(output[0] > data[0]);
    assert.ok(output.at(-2) > data.at(-2));
});

test('bounded material cache reuses a single crop without ever sharing one across textures', t => {
    let reads = 0;
    class Surface {
        getContext() { return this; }
        clearRect() {}
        drawImage() {}
        getImageData() { reads++; return { data: new Uint8ClampedArray(16) }; }
        createImageData() { return { data: new Uint8ClampedArray(64) }; }
        putImageData() {}
    }
    const previous = globalThis.OffscreenCanvas;
    globalThis.OffscreenCanvas = Surface;
    t.after(() => {
        clearHeliaMaterials();
        if (previous) globalThis.OffscreenCanvas = previous;
        else delete globalThis.OffscreenCanvas;
    });
    const ctx = { drawImage(...args) { this.args = args; } };
    const frame = { x: 1, y: 1, w: 2, h: 2, trim: { x: 5, y: 4, w: 10, h: 10 } };
    const sheet = {};
    const draw = (image, atlas = runtime, rect = frame) => drawActorFrame(ctx, { atlas }, image, rect, -10, -8, 20, 20);
    draw(sheet);
    const cached = ctx.args[0];
    assert.deepEqual(ctx.args.slice(1), [0, 0, 4, 4]);
    draw(sheet);
    assert.equal(ctx.args[0], cached);
    assert.equal(reads, 1);
    draw({});
    assert.notEqual(ctx.args[0], cached);
    for (let x = 3; x < 115; x++) draw(sheet, runtime, { ...frame, x });
    draw(sheet);
    assert.notEqual(ctx.args[0], cached);
    for (const meta of [{ slug: 'helia', variant: 'runner' }, { slug: 'unknown' }]) {
        draw(sheet, { meta });
        assert.deepEqual(ctx.args, [sheet, 1, 1, 2, 2, 0, 0, 4, 4]);
    }
});

test('filtered Helia anchors stabilize at quarter pixels without shifting screen coordinates or the runner', () => {
    const screen = { x: 10.36, y: 9.66 };
    const camera = { pixelSnap: false, worldToScreen: () => screen, pixelsPerUnit: 32.5 };
    const anchor = (atlas) => {
        const metrics = spriteDrawMetrics(camera, { atlas }, { w: 128, h: 128 }, { jumpHeight: 0 });
        assert.deepEqual(metrics.screen, { x: 10.36, y: 9.66 });
        return [metrics.anchorX, metrics.anchorY];
    };
    assert.deepEqual(anchor(detail), [10.25, 9.75]);
    assert.deepEqual(anchor(runtime), [10.25, 9.75]);
    assert.deepEqual(anchor({ meta: { slug: 'helia', variant: 'runner' } }), [10.36, 9.66]);
    assert.deepEqual(anchor({ meta: { slug: 'unknown' } }), [10.36, 9.66]);
    camera.pixelSnap = true;
    assert.deepEqual(anchor(detail), [10, 10]);
});

test('actual eight-way travel owns gait phase during turns, reversals, upgrades and blocked input', () => {
    for (let i = 0; i < DIRECTIONS.length; i++) {
        const a = new CanvasCharacterAvatar({ slug: 'helia', atlas: runtime, image: {}, player: true });
        a.followGroundTravel();
        let x = 0, z = 0;
        const dt = 1 / 60;
        const tick = (heading, motionState, speed) => {
            const angle = heading * Math.PI / 4;
            x += Math.cos(angle) * speed * dt;
            z += Math.sin(angle) * speed * dt;
            a.sync({ x, z, speed, motionState, travelledDistance: speed * dt, forward: { x: 1, z: 0 } }, dt);
        };
        tick(i, 'idle', 0);
        for (const [gait, speed] of [['walk', 2], ['run', 4], ['sprint', 6.8], ['run', 4], ['walk', 2]]) {
            for (let j = 0; j < 36; j++) tick(i, gait, speed);
            assert.equal(a.direction, DIRECTIONS[i]);
            assert.equal(a.animator.animationName, gait);
            assert.ok(a.atlas.animations[gait].framesByDirection[a.direction].includes(a.animator.currentFrameName()));
            const sample = a.animator.sample();
            const close = nearestHeliaPose(a, { ...sample, progress: .51 });
            assert.equal(close.frameName, sample.nextFrameName);
        }
        const travel = a.animator.worldLocomotion;
        const phase = a.animator.locomotionPhase;
        a.replaceVisualAssets({}, detail);
        assert.equal(a.animator.worldLocomotion, travel);
        assert.equal(a.animator.locomotionPhase, phase);
        for (let j = 1; j <= 4; j++) {
            tick(i + 4, 'walk', 2);
            assert.equal(a.direction, DIRECTIONS[(i + j) % 8]);
        }
        const planted = a.animator.locomotionPhase;
        for (let j = 0; j < 25; j++) tick(i, 'walk', 0);
        assert.equal(a.animator.locomotionPhase, planted);
        assert.equal(a.animator.animationName, 'idle');
    }
});

test('menu music waits for interaction and follows visibility, the music switch and teardown', async () => {
    let starts = 0;
    const track = { paused: true, play() { this.paused = false; starts++; }, pause() { this.paused = true; },
        removeAttribute(name) { delete this[name]; }, load() {} };
    const music = new MenuMusic(() => track);
    music.sync();
    assert.equal(music.track, null);
    music.sync({ gesture: true });
    music.sync({ gesture: true });
    assert.equal(starts, 1);
    assert.equal(track.loop, true);
    music.sync({ hidden: true });
    assert.equal(track.paused, true);
    music.sync({ hidden: false });
    assert.equal(starts, 2);
    music.sync({ inMenu: false });
    assert.equal(track.paused, true);
    music.sync({ inMenu: true, enabled: false });
    assert.equal(starts, 2);
    music.toggle({ update: settings => assert.equal(settings.musicEnabled, true) });
    assert.equal(starts, 3);
    music.dispose();
    await Promise.resolve();
    assert.equal(track.src, undefined);
    assert.equal(track.paused, true);
});
