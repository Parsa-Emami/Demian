import test from 'node:test';
import assert from 'node:assert/strict';
import CircuitPlates from '../../../resources/js/game/games/after-hours/CircuitPlates.js';
import { CIRCUITS } from '../../../resources/js/game/games/after-hours/AfterHoursMap.js';
import { CAFE_BOUNDS } from '../../../resources/js/game/shared/cafe/CafeReferenceLayout.js';
import CafeGarden from '../../../resources/js/game/games/open-world/render/CafeGarden.js';

test('circuit lighting follows fractional pans without rebaking the shaft, floor and pools', () => {
    const plates = new CircuitPlates();
    const draws = [], paints = [];
    const ctx = {
        canvas: { ownerDocument: { createElement: () => ({
            getContext: () => ({}), addEventListener(type, fn) { this[type] = fn; },
        }) } },
        imageSmoothingEnabled: true, imageSmoothingQuality: 'high',
        drawImage: (...args) => draws.push(args),
    };
    const paint = (ink, area) => paints.push([ink, area]);
    const area = { x: -5, y: 27, width: 505.42, height: 290.4 };
    const frame = (key = '24:lit:high:0') => plates.draw(ctx, 'exit', area, key, paint);
    frame();
    area.y += .25;
    frame();
    assert.equal(paints.length, 1);
    assert.equal(paints[0][0].imageSmoothingQuality, 'high');
    assert.deepEqual(paints[0][1], { ...area, x: 0, y: 0 });
    assert.deepEqual(draws[1], [draws[0][0], -5, 27.25]);
    assert.deepEqual(plates.stats(), { builds: 1, hits: 1, bytes: 506 * 291 * 4 });
    draws[0][0].contextlost();
    frame();
    assert.equal(draws[0][0].width, 1);
    frame('24:dark:high:0');
    frame('24:dark:high:1');
    frame('27:dark:high:1');
    area.width *= 2;
    frame('27:dark:high:1');
    assert.equal(plates.stats().builds, 6);
    plates.dispose();
    assert.equal(plates.stats().bytes, 0);
    assert.equal(draws.at(-1)[0].height, 1);
    for (const { id, minZ, maxZ } of CIRCUITS) plates.draw(ctx, id,
        { ...area, width: 2 * CAFE_BOUNDS.maxX * 32, height: (maxZ - minZ) * 32 }, 32, paint);
    assert.equal(plates.plates.size, 3);
    assert.ok(plates.stats().bytes <= 3200000 * 4);
    plates.draw(ctx, 'overflow', { ...area, width: 4000, height: 4000 }, 0, paint);
    assert.equal(paints.at(-1)[0], ctx);
    plates.draw({}, 'unavailable', { ...area, width: 10, height: 10 }, 0, paint);
    assert.deepEqual(paints.at(-1)[0], {});
});

test('room repaint tracks visible floor dependencies and ignores sky and retired stream changes', () => {
    const garden = new CafeGarden(null);
    const camera = { pixelsPerUnit: 18 }, cafe = { revision: 1 };
    const key = () => garden.roomKey(camera, cafe);
    const start = key();
    for (const id of ['canal', 'parquet', 'salon']) garden.images.set(id, {});
    assert.equal(key(), start);
    garden.images.set('loggia', {});
    assert.notEqual(key(), start);
    for (const id of ['runner', 'planter']) {
        const before = key();
        garden.images.set(id, {});
        assert.notEqual(key(), before);
    }
    const foyer = key();
    cafe.revision++;
    assert.notEqual(key(), foyer);
    const before = key();
    garden.salonReady = true;
    assert.notEqual(key(), before);
    const salon = key();
    cafe.revision++;
    assert.equal(key(), salon);
    garden.dispose();
});
