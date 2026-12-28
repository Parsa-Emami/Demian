import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { portraitPose } from '../../resources/js/ui/PlayerPortrait.js';
import { paintHairLight } from '../../resources/js/game/rendering2d/ClassicHairLight.js';
import { clearHeliaMaterials, drawClassicRunner } from '../../resources/js/game/rendering2d/HeliaNocturne.js';

const data = JSON.parse(readFileSync(new URL('../../public/assets/starlight/helia/16.19/world/contours.json', import.meta.url)));
const fresh = () => ({ clock: 0, cue: 0, turn: 0 });

test('centred steering rests and blinks, and every steering and clue frame resolves to a real directional exposure', () => {
    for (const fps of [15, 24, 60, 120]) {
        const state = fresh();
        const tick = steering => {
            const pose = portraitPose(state, 1 / fps, steering);
            if (!pose) return;
            assert.ok(pose.amount >= 0 && pose.amount <= 1);
            for (const key of [pose.name, pose.side]) assert.ok(data.joints[data.world[key]], key);
            return pose.name;
        };
        const hold = value => Array.from({ length: 5 * fps }, () => tick(value)).filter(Boolean);
        const idle = hold(0);
        assert.ok(idle.length <= 121);
        assert.ok(idle.every(name => /^world_s_(idle|blink)-/.test(name)));
        assert.ok(idle.some(name => name.includes('blink')));
        assert.match(hold(30).at(-1), /world_se_run-/);
        const reversal = hold(-30);
        assert.ok(reversal.findIndex(name => name.startsWith('world_s_')) >= 0);
        assert.match(reversal.at(-1), /world_sw_run-/);
        for (const direction of [1, -1]) {
            Object.assign(state, { cue: .62, direction });
            const cue = hold(null);
            assert.ok(cue.some(name => name.startsWith(direction === 1 ? 'world_se_walk-' : 'world_sw_walk-')));
            assert.match(cue.at(-1), /^world_s_(idle|blink)-/);
            assert.equal(state.turn, 0);
        }
    }
});

test('portrait turns use elapsed time, remain bounded after suspension and do not update a frozen frame', () => {
    const state = fresh();
    portraitPose(state, .04, 25);
    assert.equal(portraitPose(state, 0, -30), null);
    assert.equal(state.turn, .32);
    assert.equal(portraitPose(state, NaN, 30), null);
    assert.equal(portraitPose(state, 12, 30).amount, 1);
    assert.equal(state.clock, .14);
});

test('the ten master views use distinct cached painted shapes and reverse the key light with the facing', t => {
    const old = globalThis.Path2D;
    globalThis.Path2D = class { constructor(path) { this.path = path; } };
    t.after(() => old ? globalThis.Path2D = old : delete globalThis.Path2D);
    const paths = new Set(), calls = [];
    const ctx = { save() {}, restore() {}, globalAlpha: 1, fill(path) { calls.push(path); } };
    for (const slug of ['helia', 'hannaneh']) for (const view of ['s','se','e','ne','n']) {
        paintHairLight(ctx, slug, view, false);
        const [left, right] = calls.splice(0);
        paintHairLight(ctx, slug, view, true);
        assert.equal(calls.shift(), right);
        assert.equal(calls.shift(), left);
        paths.add(left.path);
        paths.add(right.path);
    }
    assert.equal(paths.size, 20);
    paintHairLight(ctx, 'unknown', 's', false);
    assert.deepEqual(calls, []);
});

test('the Classic runner win reaction registers both eyes on its three-quarter head crop', t => {
    const old = globalThis.OffscreenCanvas, path = globalThis.Path2D;
    const eyes = [], patches = [];
    class Surface {
        constructor(width, height) { Object.assign(this, { width, height }); }
        getContext() { return this; }
        clearRect() {}
        save() {}
        restore() {}
        drawImage(...args) { patches.push(args); }
        getImageData(x, y, w, h) {
            const data = new Uint8ClampedArray(w * h * 4);
            for (let i = 9; i < 41; ++i) data[4 * (10 * w + i) + 3] = 255;
            return { data };
        }
        createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; }
        putImageData() {}
        translate(x, y) { if (y === 91) eyes.push(x); }
        scale() {}
        beginPath() {}
        clip() {}
        fill() {}
        ellipse() {}
        stroke() {}
    }
    globalThis.Path2D = class {};
    globalThis.OffscreenCanvas = Surface;
    t.after(() => {
        clearHeliaMaterials();
        if (old) globalThis.OffscreenCanvas = old; else delete globalThis.OffscreenCanvas;
        if (path) globalThis.Path2D = path; else delete globalThis.Path2D;
    });
    const art = {}, avatar = { slug: 'helia', atlas: { classicRunner: art }, texture: { image: {} } };
    drawClassicRunner(new Surface(), avatar, { x: 0, y: 0, w: 54, h: 72 }, 'side_win_e_000', 0, 0, 192, 192, 'victory');
    assert.deepEqual(patches.find(patch => patch[0] === art)?.slice(1, 5), [384, 10, 384, 276]);
    assert.deepEqual(eyes, [63, 96]);
});
