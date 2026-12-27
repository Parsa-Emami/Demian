import test from 'node:test';
import assert from 'node:assert/strict';
import { FootfallSpray, blurPassingFloor } from '../../../resources/js/game/games/open-world/render/SalonMotion.js';
import { setRallyEffect } from '../../../resources/js/game/rendering2d/RallySettings.js';

const camera = {
    viewportWidth: 390, viewportHeight: 844, pixelsPerUnit: 34, position: { x: 0, z: -5 },
    worldToScreen({ x, z }) { return { x: x * 34 + 195, y: (z + 5) * 34 + 422 }; },
};

function actorAt(z) {
    return {
        presentationTime: 3, previousRenderPose: { x: .4, z: z + .1 }, position: { x: .4, z },
        animator: { worldLocomotion: { contact: { x: .51, z } } },
    };
}

test('footfall spray stays at world contacts, follows travel and expires without a render tick', () => {
    const pool = new FootfallSpray();
    const points = [];
    const ctx = { save() {}, restore() {}, fillRect(...p) { points.push(p); } };
    const actor = actorAt(-4.36);
    pool.spawn(actor, 'launch');
    assert.equal(pool.draw(ctx, camera, 3.1, 'high', false), 0);
    pool.spawn(actor, 'sprint');
    actor.position.z = -7;
    const wet = pool.steps[0];
    assert.deepEqual([wet.x, wet.z, wet.wet, wet.dx, wet.dz], [.51, -4.36, true, 0, -1]);
    const n = pool.draw(ctx, camera, 3.12, 'high', false);
    assert.ok(n > 0 && n <= 12);
    pool.draw(ctx, camera, 3.12, 'high', false);
    assert.deepEqual(points.slice(0, n), points.slice(n));
    const slots = pool.steps.slice();
    for (let i = 0; i < 80; i++) pool.spawn(actor, 'land');
    assert.equal(pool.draw(ctx, camera, 3.12, 'high', false), 36);
    assert.equal(pool.steps.length, 3);
    assert.ok(pool.steps.every((slot, i) => slot === slots[i] && !slot.wet));
    assert.equal(pool.draw(ctx, camera, 4, 'high', false), 0);
});

test('motion preferences, performance tier and particle switches clear old grains', () => {
    const pool = new FootfallSpray();
    const actor = actorAt(-7);
    for (const [quality, reduced, enabled] of [['balanced', true, true], ['performance', false, true], ['high', false, false]]) {
        pool.spawn(actor, 'run');
        setRallyEffect('particles', enabled);
        assert.equal(pool.draw({}, camera, 3.12, quality, reduced), 0);
        setRallyEffect('particles', true);
        assert.equal(pool.draw({}, camera, 3.12, 'high', false), 0);
    }
});

test('movement samples only the cached margins and avoids pause, jumps, reduced motion and budget devices', () => {
    const draws = [];
    const cache = { canvas: { width: 580, height: 1034 }, pose: { x: 0, z: -5, ppu: 34 } };
    const ctx = { save() {}, restore() {}, drawImage(...args) { draws.push(args); } };
    const sample = (dz, dt = 1 / 60, quality = 'high', reduced = false) =>
        blurPassingFloor(ctx, cache, camera, 0, dz, dt, quality, reduced);
    sample(-.1);
    assert.equal(draws.length, 4);
    for (const [source, sx, sy, sw, sh, x, y, w, h] of draws) {
        assert.equal(source, cache.canvas);
        assert.equal(sw, 390);
        assert.ok(y + h < 115 || y > 729);
        assert.ok(sx >= 0 && sy >= 0 && sx + sw <= cache.canvas.width && sy + sh <= cache.canvas.height);
    }
    sample(.01);
    sample(-1);
    sample(.1, 0);
    sample(.1, 1 / 60, 'performance');
    sample(.1, 1 / 60, 'high', true);
    setRallyEffect('motion', false);
    sample(.1);
    setRallyEffect('motion', true);
    assert.equal(draws.length, 4);
    draws.length = 0;
    const dense = { ...camera, viewportWidth:780, viewportHeight:1688, pixelsPerUnit:68 };
    blurPassingFloor(ctx, { canvas:{width:972,height:1880}, pose:{...dense.position,ppu:68} },
        dense,0,-.1,1/60,'high',false);
    assert.equal(draws.length,2);
    assert.ok(draws.every(([, , , , , , y, w, h])=> w===780 && h<=82 && (y===0 || y+h===1688)));
});
