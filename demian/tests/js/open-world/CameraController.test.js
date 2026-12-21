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
