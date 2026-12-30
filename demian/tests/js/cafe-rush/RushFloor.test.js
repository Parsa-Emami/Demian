import test from 'node:test';
import assert from 'node:assert/strict';
import RushFloor from '../../../resources/js/game/games/cafe-rush/RushFloor.js';
import { rallyOn, setRallyEffect } from '../../../resources/js/game/rendering2d/RallySettings.js';

function setup() {
    const floor = new RushFloor();
    const camera = { viewportWidth: 780, viewportHeight: 1688, pixelsPerUnit: 32.113 };
    const board = { x: 18.75, y: 72.5, width: 742.5, height: 1543 };
    const paints = [], stamps = [], surfaces = [];
    const ownerDocument = {
        createElement(tag) {
            assert.equal(tag, 'canvas');
            const ink = { clearRect() {}, isContextLost: () => false };
            const canvas = {
                getContext: () => ink,
                addEventListener(event, listener) { this[event] = listener; },
            };
            surfaces.push(canvas);
            return canvas;
        },
    };
    const scene = {
        canvas: { ownerDocument }, imageSmoothingEnabled: true, imageSmoothingQuality: 'high',
        globalAlpha: 1, globalCompositeOperation: 'source-over',
        drawImage: (...args) => stamps.push(args),
    };
    floor.paint = ctx => paints.push(ctx);
    const draw = (quality = 'high', cinematic = true) => floor.draw(scene, camera, board, quality, cinematic);
    return { floor, camera, board, paints, stamps, surfaces, scene, draw };
}

test('Rush paints the moving floor directly and reuses one native raster only at the exact same pose', () => {
    const { floor, board, paints, stamps, surfaces, scene, draw } = setup();
    for (let i = 0; i < 10; i++) {
        board.x += .001;
        draw();
    }
    assert.equal(surfaces.length, 0);
    assert.deepEqual(paints, Array(10).fill(scene));
    draw();
    draw();
    assert.equal(surfaces.length, 1);
    const [canvas] = surfaces;
    assert.deepEqual([canvas.width, canvas.height], [780, 1688]);
    assert.equal(paints[10], canvas.getContext());
    assert.equal(paints.length, 11);
    assert.deepEqual(stamps, [[canvas, 0, 0], [canvas, 0, 0]]);
    assert.deepEqual(floor.stats(), { builds: 1, hits: 1, bytes: 780 * 1688 * 4 });
    board.y -= .001;
    draw();
    assert.equal(paints.at(-1), scene);
    assert.equal(stamps.length, 2);
    board.y += .001;
    draw();
    assert.equal(floor.stats().hits, 2);
    floor.dispose();
    assert.equal(floor.stats().bytes, 0);
    assert.deepEqual([canvas.width, canvas.height], [1, 1]);
});

test('Rush invalidates lighting, material, viewport and geometry independently', t => {
    const { floor, camera, board, paints, surfaces, scene, draw } = setup();
    const sky = rallyOn('sky');
    t.after(() => setRallyEffect('sky', sky));
    let quality = 'high', cinematic = true, builds = 0;
    for (const change of [
        () => {}, () => camera.viewportWidth++, () => camera.viewportHeight++, () => camera.pixelsPerUnit += .0001,
        () => board.x++, () => board.y++, () => board.width++, () => board.height++,
        () => quality = 'balanced', () => cinematic = false, () => setRallyEffect('sky', !sky),
        () => scene.imageSmoothingEnabled = false, () => scene.imageSmoothingQuality = 'medium',
    ]) {
        change();
        draw(quality, cinematic);
        assert.equal(paints.at(-1), scene);
        draw(quality, cinematic);
        draw(quality, cinematic);
        builds++;
        assert.equal(surfaces.length, 1);
        assert.equal(floor.stats().builds, builds);
        assert.equal(floor.stats().hits, builds);
    }
    assert.equal(floor.stats().bytes, 781 * 1689 * 4);
    assert.equal(surfaces[0].getContext().imageSmoothingEnabled, false);
    assert.equal(surfaces[0].getContext().imageSmoothingQuality, 'medium');
});

test('Rush falls back to full direct painting for an oversized or unavailable surface and unsupported blending', () => {
    for (const change of [
        ({ camera }) => camera.viewportWidth = 1600,
        ({ camera }) => camera.viewportHeight += .5,
        ({ scene }) => scene.canvas.ownerDocument = null,
        ({ scene }) => scene.canvas.ownerDocument.createElement = () => ({ getContext: () => null }),
        ({ scene }) => scene.globalAlpha = .5,
        ({ scene }) => scene.globalCompositeOperation = 'screen',
    ]) {
        const state = setup();
        change(state);
        state.draw();
        state.draw();
        state.draw();
        assert.deepEqual(state.paints, Array(3).fill(state.scene));
        assert.equal(state.stamps.length, 0);
        assert.equal(state.surfaces.length, 0);
    }
});

test('Rush never replays a lost surface or invalidates a replacement on a late event', () => {
    const { floor, paints, stamps, surfaces, scene, draw } = setup();
    draw();
    draw();
    surfaces[0].getContext().isContextLost = () => true;
    draw();
    assert.equal(paints.at(-1), scene);
    assert.equal(stamps.length, 1);
    draw();
    surfaces[0].contextlost();
    draw();
    assert.equal(stamps.at(-1)[0], surfaces[1]);
    assert.equal(floor.stats().hits, 1);
    surfaces[1].contextlost();
    draw();
    assert.equal(paints.at(-1), scene);
    assert.equal(floor.stats().bytes, 0);
});
