import test from 'node:test';
import assert from 'node:assert/strict';
import PixelRenderQueue from '../../../resources/js/game/rendering2d/PixelRenderQueue.js';
import { enqueue } from '../../../resources/js/game/games/open-world/render/SalonCanvas.js';

test('adjacent table slices are painted together without crossing player depth or contact masks', () => {
    const log = [];
    const queue = new PixelRenderQueue();
    const ctx = { save() {}, restore() {}, beginPath() {}, clip() {}, translate() {},
        rect(x, y, w, h) { log.push([y, y + h]); } };
    const camera = { viewportWidth: 600, viewportHeight: 800, pixelsPerUnit: 10,
        worldToScreen: ({ x, z }) => ({ x: x * 10, y: z * 10 }) };
    const table = () => enqueue(queue, camera,
        { id: 'foyer-table', x: 0, z: 5, width: 9, height: 20, depth: 25 }, 1, 1, () => log.push('table'));
    table();
    assert.equal(queue.items.length, 4);
    queue.flush(ctx);
    assert.deepEqual(log.splice(0), ['table']);
    table();
    queue.add({ layer: 20, y: 17, draw: () => log.push('character') });
    queue.flush(ctx);
    assert.deepEqual(log.splice(0), [[30,150], 'table', 'character', [150,260], 'table']);
    table();
    const mask = queue.items[1];
    const draw = mask.draw;
    mask.draw = ctx => { log.push('mask'); draw(ctx); };
    queue.flush(ctx);
    assert.deepEqual(log, [[30,100], 'table', 'mask', [100,150], 'table', [150,260], 'table']);
});
