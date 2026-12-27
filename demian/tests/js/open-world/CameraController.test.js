import assert from 'node:assert/strict';
import test from 'node:test';
import CameraController from '../../../resources/js/game/core/CameraController.js';
import CameraGestures from '../../../resources/js/game/core/CameraGestures.js';

const bounds = { minX: -80, maxX: 80, minZ: -60, maxZ: 60 };
const origin = { x: 0, z: 0 };
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, actual + ' vs ' + expected);
function scene(width = 390, height = 844, hud = { top: 62, bottom: 182 }) {
    const camera = new CameraController(bounds, bounds, origin);
    camera.configureView({ width, height }, { width, height }, hud);
    camera.setMode('FOLLOW', origin, { immediate: true });
    return camera;
}

test('the body is centered between HUD edges and zoom survives orientation changes', () => {
    const camera = scene();
    const center = () => camera.worldToScreen(origin).y - camera.pixelsPerUnit * 3.75 / 2;
    near(center(), (844 + 62 - 182) / 2);
    camera.setMagnification(.82, true);
    camera.setMagnification(1.25);
    for (let frame = 0; frame < 60; frame++) {
        camera.advance(origin, 1 / 60);
        near(center(), (844 + 62 - 182) / 2);
    }
    camera.setMagnification(1.2, true);
    near(center(), (844 + 62 - 182) / 2);
    camera.configureView({ width: 1688, height: 780 }, { width: 844, height: 390 }, { top: 36, bottom: 52 });
    near(center(), 390 + 36 - 52);
    near(camera.pixelsPerUnit, 2 * 24 * 1.2);
    camera.setMode('FOLLOW', origin, { immediate: true, resetZoom: true });
    near(camera.pixelsPerUnit, 48);
    const small = scene(640, 200, { top: 92, bottom: 96 });
    assert.ok(small.pixelsPerUnit < 24);
    near(small.pixelsPerUnit, (200 - 44 - 36) / 7);
});

test('teleporting to every boundary keeps the full body visible and clears velocity in one frame', () => {
    for (const [w, h] of [[320, 568], [844, 390], [1440, 900]]) {
        const camera = scene(w, h);
        for (const factor of [.82, 1.25]) {
            camera.setMagnification(factor);
            for (const x of [-80, 80]) for (const z of [-60, 60]) {
                camera.advance({ x, z }, 1 / 60);
                const foot = camera.worldToScreen({ x, z });
                assert.ok(foot.x >= w * .239 && foot.x <= w * .761);
                assert.ok(foot.y - 3.75 * camera.pixelsPerUnit >= camera.top - .001);
                assert.ok(foot.y <= h - camera.bottom + .001);
                assert.deepEqual(camera.rig.lead, origin);
                assert.deepEqual(camera.position, camera.target);
            }
        }
    }
});

test('north and south lead builds, reverses and settles without recoil at walk, run and sprint speeds', () => {
    for (const [width, height, top, bottom] of [
        [320, 568, 56, 182], [390, 844, 62, 182], [844, 390, 36, 52], [1440, 900, 60, 32],
    ]) for (const zoom of [.82, 1, 1.25]) for (const speed of [3.55, 6.9, 7.6]) {
        const traces = [30, 60, 120].map(hz => {
            const camera = scene(width, height, { top, bottom });
            camera.setMagnification(zoom, true);
            const scale = camera.pixelsPerUnit;
            const rest = camera.worldToScreen(origin).y;
            const offsets = [];
            let previous = rest;
            for (let frame = 1; frame <= hz * 3; frame++) {
                const time = frame / hz;
                const z = -speed * Math.max(0, Math.min(time, 2 - time));
                const actor = { x: 0, z, jumpHeight: Math.sin(time * 11) ** 2 };
                camera.advance(actor, 1 / hz);
                const foot = camera.worldToScreen(actor);
                near(foot.x, width / 2);
                near(camera.pixelsPerUnit, scale);
                assert.ok(foot.y - 3.75 * scale >= top && foot.y <= height - bottom);
                assert.ok(Math.abs(foot.y - rest) < .6 * scale);
                const reversing = time > 1 && time <= 2;
                assert.ok(reversing ? foot.y <= previous + .001 : foot.y >= previous - .001);
                previous = foot.y;
                if (frame % (hz / 30) === 0) offsets.push(foot.y - rest);
            }
            assert.ok(offsets[29] > 4 && offsets[33] < 0 && offsets[59] < -4);
            assert.ok(Math.abs(offsets[74]) < .35 && Math.abs(offsets.at(-1)) < .01);
            return offsets;
        });
        for (const trace of traces) trace.forEach((value, i) => assert.ok(Math.abs(value - traces[0][i]) < 1));
    }
});

test('overview blends out, ignores wheel zoom and reduced motion completes both transitions', () => {
    const camera = scene();
    camera.setMagnification(1.2, true);
    camera.setMode('OVERVIEW');
    camera.advance(origin, 1 / 60);
    assert.ok(camera.pixelsPerUnit < 40.8 && camera.pixelsPerUnit > camera.targetPixelsPerUnit);
    camera.setMagnification(.9);
    camera.advance(origin, 1 / 60, { reducedMotion: true });
    near(camera.pixelsPerUnit, camera.targetPixelsPerUnit);
    assert.deepEqual(camera.position, origin);
    camera.setMode('FOLLOW');
    camera.advance(origin, 1 / 60, { reducedMotion: true });
    near(camera.pixelsPerUnit, 40.8);
    camera.advance({ x: 1, z: 0 }, 1 / 60, { changedActor: true });
    near(camera.position.x, 1);
    assert.deepEqual(camera.rig.lead, origin);
    assert.deepEqual(camera.movementBasis(), { right: { x: 1, z: 0 }, forward: { x: 0, z: -1 } });
});

test('switching from overview mid-run preserves the gradual screen-space transition', () => {
    const camera = scene();
    const actor = { x: 0, z: 49 };
    camera.setMode('OVERVIEW', actor, { immediate: true });
    const start = camera.worldToScreen(actor).y;
    camera.setMode('FOLLOW', actor);
    const center = 844 / 2 + camera.offset * camera.targetPixelsPerUnit;
    actor.z -= 7.6 / 60;
    camera.advance(actor, 1 / 60);
    const first = camera.worldToScreen(actor).y;
    assert.ok(first < start && first > (start + center) / 2);
});

test('gesture capture respects pause, browser zoom, pointer cancellation, range and teardown', () => {
    const camera = scene();
    const canvas = new EventTarget();
    const captured = new Set();
    canvas.setPointerCapture = id => captured.add(id);
    canvas.hasPointerCapture = id => captured.has(id);
    canvas.releasePointerCapture = id => captured.delete(id);
    let playing = false;
    const gestures = new CameraGestures(canvas, camera, () => playing, () => true);
    const send = (type, props) => !canvas.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), props));
    const touch = (type, pointerId, clientX) => send(type, { pointerId, clientX, clientY: 0, pointerType: 'touch' });
    assert.equal(send('wheel', { deltaY: -10 }), false);
    playing = true;
    assert.equal(send('wheel', { deltaY: -10, ctrlKey: true }), false);
    assert.equal(send('wheel', { deltaY: -1, deltaMode: 2 }), true);
    near(camera.zoomFactor, 1.25);
    near(camera.pixelsPerUnit, 42.5);
    touch('pointerdown', 1, 20);
    touch('pointerdown', 2, 100);
    assert.equal(touch('pointermove', 2, 40), true);
    near(camera.zoomFactor, .82);
    touch('pointercancel', 2, 40);
    assert.equal(touch('pointermove', 1, 8), false);
    touch('pointerdown', 3, 80);
    playing = false;
    assert.equal(touch('pointermove', 3, 220), false);
    assert.equal(gestures.touches.size, 0);
    playing = true;
    touch('pointerdown', 4, 50);
    gestures.dispose();
    assert.ok(!captured.has(4));
    assert.equal(send('wheel', { deltaY: -120 }), false);
    near(camera.zoomFactor, .82);
});

test('large screens frame the full jump and hold one projection through the stride', () => {
    for (const [width, height, scale] of [[1440,900,45],[450,920,38],[390,844,34],[844,390,24]]) {
        const hud = { top:44, bottom:56 };
        const camera = scene(width,height,hud);
        const start = { x:0, z:bounds.minZ };
        camera.setMode('FOLLOW',start,{immediate:true});
        for (let i=0;i<60;i++) {
            const position = { ...start, x:i/15, jumpHeight:1.45*Math.sin(Math.PI*i/60) };
            camera.advance(position,1/60);
            near(camera.pixelsPerUnit,scale);
            const foot = camera.worldToScreen(position);
            assert.ok(foot.y - (3.75 + position.jumpHeight)*scale >= camera.top);
            assert.ok(foot.y <= height-camera.bottom);
        }
    }
});
