import test from 'node:test';
import assert from 'node:assert/strict';
import { FOYER, projectFoyerPiece } from '../../../resources/js/game/games/open-world/render/FoyerLayout.js';
import PixelCamera2D from '../../../resources/js/game/rendering2d/PixelCamera2D.js';
import { CAFE_STATIC_COLLIDERS } from '../../../resources/js/game/shared/cafe/CafeReferenceLayout.js';

const pieces = [FOYER.table, FOYER.counter, FOYER.returnCounter, FOYER.cabinet, FOYER.railing, ...FOYER.planters];

test('foyer furniture retains its surveyed footprint and the open central aisle', () => {
    assert.deepEqual(pieces.map(({ x, z, width, depth }) =>
        [x, z, x + width, depth].map(value => Number(value.toFixed(2)))), [
        [-11.52, -23.4, -3.24, -8.64],
        [4.32, -20.52, 15.12, -16.92],
        [4.68, -26.64, 7.56, -20.52],
        [12.24, -27.72, 15.12, -20.52],
        [-13.32, -1.08, 13.32, .36],
        [-9, 0, -5.4, 3.6],
        [5.4, 0, 8.64, 3.6],
        [-9, 5.76, -5.4, 9.36],
        [5.4, 5.76, 8.64, 9.36],
    ]);
    for (const piece of pieces) {
        assert.ok(Object.isFrozen(piece) && Object.isFrozen(piece.ids));
        if (piece === FOYER.railing) {
            assert.deepEqual(piece.ids, [283, 284]);
            continue;
        }
        const occupied = CAFE_STATIC_COLLIDERS.filter(({ position: { x, z } }) =>
            x > piece.x && x < piece.x + piece.width && z > piece.z && z < piece.depth);
        assert.deepEqual(piece.ids.map(id => 'fbx-solid-' + id), occupied.map(cell => cell.id));
    }
});

test('elevating art preserves its ground contact across zoom and camera snapping', () => {
    for (const pixelsPerUnit of [14.25, 24, 39.5]) for (const pixelSnap of [false, true]) {
        const camera = new PixelCamera2D({ pixelsPerUnit, pixelSnap });
        for (const piece of pieces) {
            camera.position = { x: piece.x + .43, z: piece.depth - .78 };
            const ground = projectFoyerPiece(camera, piece);
            const raised = projectFoyerPiece(camera, piece, 2.4);
            const foot = camera.worldToScreen({ x: piece.x, z: piece.depth });
            assert.equal(raised.x, ground.x);
            assert.equal(raised.width, ground.width);
            assert.ok(raised.y < ground.y);
            assert.ok(Math.abs(raised.y + raised.height - foot.y) < 1e-9);
        }
    }
});

test('culling accounts for elevated silhouettes and glow without expanding the art', () => {
    const camera = new PixelCamera2D({ viewportWidth: 240, viewportHeight: 240, pixelsPerUnit: 24 });
    const piece = FOYER.railing;
    camera.position = { x: 0, z: piece.z - 6 };
    assert.equal(projectFoyerPiece(camera, piece), null);
    const top = projectFoyerPiece(camera, piece, 2);
    assert.equal(top.y, 216);
    assert.deepEqual(projectFoyerPiece(camera, piece, 2, 3), top);
    camera.position = { x: piece.x - 6, z: 0 };
    assert.equal(projectFoyerPiece(camera, piece, 2), null);
    assert.equal(projectFoyerPiece(camera, piece, 2, 1.5).x, 264);
    camera.position = { x: 0, z: -68.76 };
    for (const prop of pieces) assert.equal(projectFoyerPiece(camera, prop, 4, 2), null);
});
