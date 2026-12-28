import assert from 'node:assert/strict';
import test from 'node:test';
import PixelCamera2D from '../../../resources/js/game/rendering2d/PixelCamera2D.js';
import PixelRenderQueue from '../../../resources/js/game/rendering2d/PixelRenderQueue.js';
import { characterRenderPose } from '../../../resources/js/game/characters/CharacterRenderState.js';
import manifest from '../../../resources/js/game/games/open-world/data/DemianReferenceCafeManifest.js';
import OpenWorldPixelRenderer from '../../../resources/js/game/games/open-world/render/OpenWorldPixelRenderer.js';
import { compareContacts, frameBounds, queueBakedCover, SpriteSurface } from '../../../resources/js/game/games/open-world/render/WorldDepth.js';
import { queueFoyer } from '../../../resources/js/game/games/open-world/render/FoyerPresentation.js';
import { queueSalon } from '../../../resources/js/game/games/open-world/render/SalonFurnishings.js';
import { FOYER } from '../../../resources/js/game/games/open-world/render/FoyerLayout.js';

const dimensions = () => ({ width: 800, height: 600 });
const create = () => new OpenWorldPixelRenderer({ renderer: { logicalDimensions: dimensions, dimensions } }, manifest);
const extent = { left: 0, top: 0, right: 800, bottom: 600 };
const empty = () => {};
const cameraAt = (x, z, scale = 20) => {
    const camera = new PixelCamera2D({ viewportWidth: 800, viewportHeight: 600, pixelSnap: false, pixelsPerUnit: scale });
    camera.position = { x, z };
    return camera;
};

test('contact ties are independent of entity insertion order and subpixel drift', () => {
    const rows = [
        ['player', 'hero', 1], ['actor', 'b', 1], ['actor', 'a', 1], ['rabbit', 'rabbit', 1],
        ['pishi', 'pishi', 1], ['scenery', 'bar', 1 + 1e-9], ['find', 'bean', 1],
        ['scenery', 'near', 1.001], ['actor', 'far', .999],
    ];
    for (const entries of [rows, [...rows].reverse()]) {
        const order = [];
        const queue = new PixelRenderQueue(compareContacts);
        for (const [kind, id, y] of entries) queue.add({ kind, id, y, layer: 20, draw: () => order.push(id) });
        queue.flush({});
        assert.deepEqual(order, ['far', 'bar', 'bean', 'rabbit', 'pishi', 'a', 'b', 'hero', 'near']);
    }
});

test('interpolated contacts drive shadows, actor, independent companions, finds and readable labels', () => {
    const renderer = create();
    const owner = { group: { position: { x: 0, z: 1 } }, previousRenderPose: { x: 0, z: -1, jumpHeight: 0 },
        visual: { bob: .1 }, bodyRoot: { position: { y: 2.4 } }, texture: { image: { width: 100, height: 100 } },
        animator: { sample: () => ({ frameName: 'a' }) }, atlas: { frames: { a: { x: 0, y: 0, w: 100, h: 100 } } } };
    renderer.camera = cameraAt(0, 0);
    renderer.queueCharacter(owner, 'helia', 'player', characterRenderPose(owner, .25), .25, true, 'high');
    renderer.queueCharacter(owner, 'npc', 'actor', characterRenderPose(owner, .75), .75, true);
    renderer.queueCharacter(owner, 'pishi', 'pishi', { x: 0, z: -.3, jumpHeight: 1 }, 1, true);
    renderer.queueRabbit({ moving: false, position: { x: 0, z: .9 },
        previousRenderPose: { x: 0, z: -.9, jumpHeight: 0 } }, owner, .5, true);
    const find = id => ({ tier: 'active', handle: { find: { id, position: { x: 0, z: .25 } } } });
    renderer.queueWorldFinds([find('new'), find('taken'), { ...find('inactive'), tier: 'preload' }], new Set(['taken']));
    const order = renderer.queue.items.sort(renderer.queue.compare);
    assert.deepEqual(order.map(it => it.kind), ['ground', 'ground', 'ground', 'ground', 'player', 'pishi', 'rabbit', 'find', 'actor', 'label']);
    assert.deepEqual(order.slice(4, 9).map(it => it.y), [-.5, -.3, 0, .25, .5]);
    assert.equal(order[7].id, 'new');
    assert.ok(order[4].bounds.bottom < 300);
    renderer.dispose();
});

test('opaque covers clip without a readback and only crossing bodies reuse the shared patch', () => {
    const queue = new PixelRenderQueue(compareContacts);
    const camera = cameraAt(6, -22);
    const order = [];
    const buffer = { width: 800, height: 600, ownerDocument: { createElement: () => ({
        getContext: () => ({ canvas: { width: 300, height: 150 }, drawImage() { order.push('sample'); } }),
    }) } };
    const shared = new SpriteSurface();
    for (const [id, y] of [['front', -20], ['back', -25], ['middle', -22], ['crossing', -20.95], ['crossing2', -20.68]]) {
        queue.add({ id, kind: 'actor', y, layer: 20,
            bounds: { left: 388, right: 413, top: 221, bottom: 293 }, draw: () => order.push(id) });
    }
    queueBakedCover(queue, camera, shared, true, true);
    queue.flush({ canvas: buffer, save: empty, restore: empty, beginPath: empty, rect: empty,
        clip(rule) { if (rule) order.push(rule); },
        drawImage() { order.push('restore'); } });
    assert.deepEqual(order, ['evenodd', 'back', 'evenodd', 'middle',
        'sample', 'crossing', 'restore', 'sample', 'crossing2', 'restore', 'front']);
    const surface = shared.ink.canvas;
    shared.dispose();
    assert.equal(surface.width * surface.height, 1);
    assert.equal(shared.ink, null);
});

test('the four seating rows accept different depths without introducing full-width gaps', () => {
    const queue = new PixelRenderQueue(compareContacts);
    const camera = cameraAt(-7, -15);
    const { table } = FOYER;
    for (let i = 1; i < 4; i++) {
        queue.add({ id: i, kind: 'actor', bounds: extent, y: table.z + i * table.height / 4 + .01, layer: 20, draw: empty });
    }
    queueFoyer(queue, camera, new Map(), { time: 0, reducedMotion: true });
    const sorted = queue.items.sort(queue.compare).filter(i => i.id === table.id || i.kind === 'actor');
    assert.deepEqual(sorted.map(i => i.id), [table.id, 1, table.id, 2, table.id, 3, table.id]);
    for (let n = 2; n < sorted.length; n += 2) {
        assert.equal(sorted[n - 2].bounds.bottom, sorted[n].bounds.top);
        assert.ok(Number.isInteger(sorted[n].bounds.top));
    }
});

test('every furnishing has an independent depth in overview and follow, with overhead garlands above actors', () => {
    for (const scale of [2, 15, 24, 48]) {
        const queue = new PixelRenderQueue(compareContacts);
        const camera = cameraAt(0, -75, scale);
        camera.viewportHeight = 200 * scale;
        camera.viewportWidth = 42 * scale;
        const options = { reducedMotion: true, time: 0 };
        queueFoyer(queue, camera, new Map(), options);
        queueSalon(queue, camera, new Map(), options);
        const shelves = queue.items.filter(item => item.id.startsWith('shelving-bar-'));
        assert.equal(shelves.length, 7);
        assert.equal(new Set(shelves.map(i => i.y)).size, shelves.length);
        for (const item of queue.items) {
            assert.ok(item.id && Number.isFinite(item.y));
            const overhead = item.id.startsWith('foyer-canopy-') || item.id.startsWith('garland-');
            assert.equal(item.layer, overhead ? 22 : 20);
            assert.ok(item.bounds.top < item.bounds.bottom && item.bounds.left < item.bounds.right);
        }
    }
});

test('sprite bounds follow trim pivots and tilt, preserve lift and include both frame edges', () => {
    const frame = { anchorX: 50, anchorY: 70, pivotX: .5, pivotY: 1, frameWidth: 40, frameHeight: 60, rotation: 0 };
    assert.deepEqual(frameBounds(frame), { left: 30, right: 70, top: 10, bottom: 70 });
    const tilted = frameBounds({ ...frame, rotation: Math.PI / 2 });
    assert.ok(tilted.left <= 50 && tilted.right >= 110 && tilted.top <= 50 && tilted.bottom >= 90);
});

test('missing or oversized scratch surfaces skip the effect and a failed draw never leaks into the next frame', () => {
    const surface = new SpriteSurface();
    assert.equal(surface.acquire({}, 20, 20), null);
    assert.equal(surface.acquire({ canvas: { ownerDocument: { createElement: assert.fail } } }, 513, 200), null);
    const queue = new PixelRenderQueue(compareContacts);
    queue.add({ kind: 'player', draw: () => { throw Error('failed frame'); } });
    assert.throws(() => queue.flush({}), /failed frame/);
    assert.equal(queue.items.length, 0);
    assert.equal(queue.serial, 0);
});

test('pilaster gaps do not obscure the player or trigger a reveal and clips survive exceptions', () => {
    const queue = new PixelRenderQueue(compareContacts);
    const camera = cameraAt(15, -5);
    const shared = new SpriteSurface();
    for (const [left, expected] of [[398, false], [402, true]]) {
        const bounds = { left, right: left + 2, top: 300, bottom: 302 };
        queue.add({ id: 'hero', kind: 'player', y: -5, layer: 20, bounds, draw() { throw Error('abort'); } });
        queueBakedCover(queue, camera, shared, true, true);
        assert.equal(queue.items.some(item => item.behind), expected);
        let saves = 0;
        assert.throws(() => queue.flush({ canvas: { width: 800, height: 600 }, save() { saves++; },
            restore() { saves--; }, beginPath: empty, rect: empty, clip: empty }), /abort/);
        assert.equal(saves, 0);
        assert.equal(shared.ink, null);
    }
});
