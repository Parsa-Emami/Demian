import assert from 'node:assert/strict';
import test from 'node:test';
import CharacterFollowRig from '../../../resources/js/game/rendering2d/CharacterFollowRig.js';
import PixelCamera2D from '../../../resources/js/game/rendering2d/PixelCamera2D.js';

function viewport(width, height, density = 1) {
    return { viewportWidth: width * density, viewportHeight: height * density, pixelsPerUnit: 24 * density };
}

function trace(hz, view) {
    const rig = new CharacterFollowRig();
    const camera = new PixelCamera2D({
        ...view, smoothing: 10, pixelSnap: false,
        bounds: { minX: -100, maxX: 100, minZ: -100, maxZ: 100 },
    });
    rig.reset({ x: 0, z: 0 });
    const samples = [];
    for (let i = 1; i <= hz * 3; i++) {
        const time = i / hz;
        const travel = Math.max(0, Math.min(time, 2 - time)) * 7.6;
        const actor = { x: travel * .6, z: -travel * .8 };
        const target = rig.sample(actor, 1 / hz, view);
        assert.equal(target.immediate, false);
        camera.follow(target).update(1 / hz);
        const error = Math.hypot(camera.position.x - actor.x, camera.position.z - actor.z);
        assert.ok(error * 24 < 20, 'sprinting and reversing keep the actor near the anchor');
        if (i % (hz / 30) === 0) samples.push({ ...camera.position });
    }
    return samples;
}

test('sprint, reversal and brake stay within four CSS pixels across 30, 60 and 120 Hz', () => {
    for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1440, 900]]) {
        const runs = [30, 60, 120].map(hz => trace(hz, viewport(width, height, hz === 60 ? 1 : 1.75)));
        for (const [index, samples] of runs.entries()) {
            const reference = runs[(index + 1) % runs.length];
            for (const [i, sample] of samples.entries()) {
                assert.ok(Math.hypot(sample.x - reference[i].x, sample.z - reference[i].z) * 24 < 4);
            }
            const end = samples.at(-1), prior = samples.at(-5);
            assert.ok(Math.hypot(end.x - prior.x, end.z - prior.z) * 24 < .05);
        }
    }
});

test('idle noise and changing jump height leave the ground anchor fixed', () => {
    const rig = new CharacterFollowRig();
    const view = viewport(320, 568);
    const origin = Object.freeze({ x: -2, z: 3 });
    rig.reset(origin);
    for (let i = 1; i <= 120; i++) {
        const next = { x: origin.x + .02 * Math.sin(i), z: origin.z - .02 * Math.cos(i), jumpHeight: i / 30 };
        assert.deepEqual(rig.sample(next, 1 / 120, view), { ...origin, immediate: false });
    }
});

test('lead is bounded radially and adapts to a smaller viewport on the next frame', () => {
    const rig = new CharacterFollowRig();
    rig.reset({ x: 0, z: 0 });
    for (let i = 1; i <= 30; i++) rig.sample({ x: i, z: -i }, 1 / 30, viewport(1440, 900));
    const length = () => Math.hypot(rig.lead.x, rig.lead.z);
    assert.ok(length() > 1 && length() <= 1.1);
    rig.sample({ x: 31, z: -31 }, 1 / 30, viewport(320, 568, 2));
    assert.ok(length() * 24 <= 320 * .065 + 1e-9);
    assert.equal(rig.lead.x, -rig.lead.z);
});

test('a missed render, interruption, teleport and reduced motion never reuse stale velocity', () => {
    const rig = new CharacterFollowRig();
    const first = rig.sample({ x: 0, z: 0 }, 0);
    const active = rig.sample({ x: 1, z: 0 }, .05);
    assert.ok(rig.lead.x > 0);
    for (const invalid of [0, -1, NaN, Infinity]) {
        assert.deepEqual(rig.sample({ x: 2, z: 1 }, invalid), active);
    }
    rig.sample({ x: 2, z: 1 }, .5);
    assert.deepEqual(rig.lead, { x: 0, z: 0 });
    rig.sample({ x: 2, z: 2 }, .05);
    assert.ok(rig.lead.z > 0);
    rig.sample({ x: 2, z: 2 }, 0, { reducedMotion: true });
    assert.deepEqual(rig.lead, { x: 0, z: 0 });
    const destination = { x: -1, z: 5 };
    assert.deepEqual(rig.sample(destination, 0), { ...destination, immediate: true });
    assert.deepEqual(rig.sample(destination, 1 / 60), { ...destination, immediate: false });
    assert.deepEqual(first, { x: 0, z: 0, immediate: true });
});
