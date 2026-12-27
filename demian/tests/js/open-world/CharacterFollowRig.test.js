import assert from 'node:assert/strict';
import test from 'node:test';
import CharacterFollowRig from '../../../resources/js/game/rendering2d/CharacterFollowRig.js';
import PixelCamera2D from '../../../resources/js/game/rendering2d/PixelCamera2D.js';
import CafeGameRenderer2D from '../../../resources/js/game/rendering2d/CafeGameRenderer2D.js';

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

test('the vertical dead zone also rejects idle drift while braking after a sprint', () => {
    for (const hz of [30, 60, 120]) {
        const rig = new CharacterFollowRig();
        const view = viewport(390, 844);
        rig.reset({ x: 0, z: 0 });
        for (let i = 1; i <= hz; i++) rig.sample({ x: 0, z: 7.6 * i / hz }, 1 / hz, view);
        const stop = rig.groundZ;
        for (let i = 1; i <= hz; i++) {
            const target = rig.sample({ x: 0, z: stop + .02 * (-1) ** i }, 1 / hz, view);
            assert.equal(rig.travelZ, 0);
            if (i > hz / 2) assert.equal(target.z, stop);
        }
        for (let i = 1; i <= hz; i++) rig.sample({ x: 0, z: stop - .6 * i / hz }, 1 / hz, view);
        assert.ok(Math.abs(rig.groundZ - (stop - .6)) < .023);
    }
});

test('extra renders between fixed ground ticks do not repeatedly brake the camera', () => {
    const view = viewport(390, 600);
    const at = hz => {
        const camera = new PixelCamera2D({ ...view, pixelSnap: false });
        const positions = [];
        for (let frame = 0; frame <= hz * 2; frame++) {
            const tick = Math.min(60, Math.floor(frame * 60 / hz));
            const actor = { x: 0, z: -7.6 * tick / 60 };
            camera.followCharacter(actor, 1 / hz);
            if (frame % (hz / 60) === 0) positions.push(camera.position.z);
        }
        return positions;
    };
    const baseline = at(60);
    at(120).forEach((z, i) => assert.ok(Math.abs(z - baseline[i]) * view.pixelsPerUnit < 1));
});

test('ground travel stops at both map edges and resumes only as the target comes back into view', () => {
    const bounds = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
    const view = viewport(390, 300);
    const edge = bounds.maxZ - view.viewportHeight / (2 * view.pixelsPerUnit);
    for (const sign of [-1, 1]) {
        const camera = new PixelCamera2D({ ...view, bounds });
        for (let frame = 0; frame <= 180; frame++) {
            const z = sign * (16.09 - 7.6 * Math.min(frame, 180 - frame) / 60);
            camera.followCharacter({ x: 0, z }, 1 / 60);
            assert.ok(Math.abs(camera.position.z) <= edge);
            if (sign * camera.target.z > edge - .2) {
                assert.ok(Math.abs(camera.position.z - camera.target.z) * view.pixelsPerUnit < .25);
            }
        }
    }
});

test('a short position correction is eased while a teleport immediately resets tracking', () => {
    const camera = new PixelCamera2D(viewport(390, 300));
    camera.followCharacter({ x: 0, z: 0 }, 1 / 60);
    camera.followCharacter({ x: 0, z: 3 }, 1 / 60);
    assert.ok(camera.position.z > 0 && camera.position.z < 1);
    camera.followCharacter({ x: 0, z: -3 }, 1 / 60);
    assert.equal(camera.position.z, -3);
    assert.equal(camera.rig.travelZ, 0);
});

test('café follow views reset at spawn and respect reduced motion without moving fixed boards', () => {
    let reducedMotion = false;
    const context = {
        renderer: { logicalDimensions: () => ({ width: 390, height: 844 }), beginFrame: () => ({}), presentationMode: 'smooth' },
        settings: { snapshot: () => ({ quality: 'performance' }), resolvedReducedMotion: () => reducedMotion },
    };
    const bounds = { minX: -80, maxX: 80, minZ: -60, maxZ: 60 };
    for (const follow of [true, false]) {
        const scene = new CafeGameRenderer2D(context, { bounds }, { follow, zoom: 24 });
        scene.cafe.draw = () => {};
        const { camera } = scene;
        const start = { ...camera.position };
        reducedMotion = false;
        for (let i = 0; i <= 60; i++) scene.begin({ target: { x: 0, z: i * 7.6 / 60 }, deltaTime: 1 / 60 });
        if (follow) {
            assert.ok(camera.position.z > 7.6);
            reducedMotion = true;
            scene.begin({ target: { x: 0, z: 7 }, deltaTime: 1 / 60 });
            assert.deepEqual(camera.rig.lead, { x: 0, z: 0 });
            assert.deepEqual(camera.position, camera.target);
            camera.jumpTo({ x: 1, z: 6 });
            reducedMotion = false;
            const spawn = { x: 1, z: 5 };
            scene.begin({ target: spawn, deltaTime: 1 / 60 });
            assert.deepEqual(camera.position, spawn);
        } else {
            assert.deepEqual(camera.position, start);
        }
        scene.dispose();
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
