import test from 'node:test';
import assert from 'node:assert/strict';
import AfterHoursShadow from '../../../resources/js/game/games/after-hours/AfterHoursShadow.js';
import AfterHoursRenderer from '../../../resources/js/game/games/after-hours/AfterHoursRenderer.js';
import { SHIFT_RULES } from '../../../resources/js/game/games/after-hours/AfterHoursMap.js';
import PixelCamera2D from '../../../resources/js/game/rendering2d/PixelCamera2D.js';

test('shadow only checks walls when they can change hearing, preserving both inclusive thresholds', () => {
    for (const clear of [false, true]) for (const range of [0, 12, 12.01, 25, 25.01]) {
        let rays = 0;
        const shadow = new AfterHoursShadow({ reset() {}, soundClear() { rays++; return clear; } }, 'standard', SHIFT_RULES.standard);
        shadow.position = { x: 0, z: 0 };
        shadow.wait = 1;
        const noise = { x: range, z: 0, radius: 25 };
        const state = { player: { x: 50, z: 0 }, active: true, noise, lit: true };
        shadow.tick(1 / 60, state);
        shadow.tick(1 / 60, state);
        assert.equal(rays, range > 12 && range <= 25 ? 1 : 0);
        assert.equal(shadow.mode, range <= (clear ? 25 : 12) ? 'investigate' : 'patrol');
        assert.equal(shadow.lastHeard, noise);
    }
});

test('offscreen shadow skips drawing only after its interpolated halo and alert leave the viewport', () => {
    const camera = new PixelCamera2D({ viewportWidth: 280, viewportHeight: 320, pixelsPerUnit: 10 });
    const shadow = { previous: { x: 0, z: 19 }, position: { x: 0, z: 25 }, mode: 'chase', forward: { x: 0 } };
    const labels = [];
    const ctx = {
        canvas: { width: 280, height: 320 },
        save() {}, restore() {}, translate() {}, scale() {}, fillRect() {}, beginPath() {}, ellipse() {}, fill() {},
        moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, createRadialGradient: () => ({ addColorStop() {} }),
        fillText(text) { labels.push(text); },
    };
    const draw = alpha => AfterHoursRenderer.prototype.drawShadow(ctx, camera, shadow, alpha);
    draw(.03);
    assert.deepEqual(labels, ['!']);
    draw(1);
    assert.deepEqual(labels, ['!']);
    ctx.canvas.height = 480;
    draw(1);
    assert.deepEqual(labels, ['!', '!']);
});

test('circuit clipping is kept at room edges and during resize, skipped inside a covered viewport', () => {
    const camera = new PixelCamera2D({ viewportWidth: 140, viewportHeight: 220, pixelsPerUnit: 6 });
    const renderer = {
        scene: { cafe: { stream: { profile: { quality: 'high' } } } },
        context: { renderer: { container: { dataset: { stageFinish: 'cinema' } } }, settings: { resolvedReducedMotion: () => false } },
        plates: { draw() {} },
    };
    let clips = 0;
    const ctx = {
        canvas: { width: 140, height: 220 }, save() {}, restore() {}, beginPath() {}, rect() {}, fill() {},
        createLinearGradient: () => ({ addColorStop() {} }), clip() { clips++; },
    };
    const draw = z => {
        camera.position.z = z;
        AfterHoursRenderer.prototype.drawLighting.call(renderer, ctx, camera, { player: { position: { x: 0, z } }, elapsed: 1 });
    };
    draw(-40);
    assert.equal(clips, 0);
    draw(-10);
    assert.equal(clips, 1);
    ctx.canvas.height = 440;
    draw(-40);
    assert.equal(clips, 2);
});
