import assert from 'node:assert/strict';
import test from 'node:test';
import { architectureDepthPieces, legacyDepthPieces } from '../../../resources/js/game/games/open-world/render/LegacyDepth.js';
import { FOYER } from '../../../resources/js/game/games/open-world/render/FoyerLayout.js';
import { SALON_PIECES, SALON_WALLS } from '../../../resources/js/game/games/open-world/render/SalonLayout.js';
import { CAFE_CHARACTER_SPAWNS, CAFE_WALKTHROUGH_ROUTE } from '../../../resources/js/game/shared/cafe/CafeWalkthroughScene.js';

const overview = legacyDepthPieces(false, 3);
const relief = legacyDepthPieces(false, 24);
const partial = legacyDepthPieces(true, 24);
const entrance = architectureDepthPieces(true, false);
const interior = architectureDepthPieces(true, true);

function covered(list, x, z) {
    return list.some(group => (group.parts ?? [group]).some(part =>
        x >= part.x && x <= part.x + part.width && z >= part.z && z <= part.z + part.height));
}

test('fallback and architectural masks share precomputed geometry across frames and zoom', () => {
    assert.equal(overview, legacyDepthPieces(false, 7.99));
    assert.equal(relief, legacyDepthPieces(false, 8));
    assert.equal(partial, legacyDepthPieces(true, 42));
    assert.equal(interior, architectureDepthPieces(false, true));
    assert.equal(architectureDepthPieces(false, false).length, 0);
    for (const list of [overview, relief, partial, entrance, interior]) {
        assert.ok(Object.isFrozen(list));
        assert.equal(new Set(list.map(g => g.id)).size, list.length);
        for (const g of list) {
            assert.ok(Object.isFrozen(g) && Object.isFrozen(g.parts));
            assert.ok(Math.abs(g.depth - g.z - g.height) < 1e-9);
            for (const p of g.parts ?? [g]) {
                assert.ok(Object.isFrozen(p) && p.width > 0 && p.height > 0);
                assert.ok(p.x >= g.x && p.z >= g.z && p.z + p.height <= g.depth + 1e-9);
                assert.ok(p.x + p.width <= g.x + g.width + 1e-9);
            }
        }
    }
});

test('fallback masks track preview strips, raised furniture and the handoff to the foyer', () => {
    for (const p of [...SALON_PIECES, ...SALON_WALLS]) {
        assert.ok(overview.some(mask => mask.id === p.id), p.id);
        assert.ok(partial.some(mask => mask.id === p.id), p.id);
    }
    for (const p of partial) assert.ok(p.depth <= FOYER.returnCounter.z + 1e-9, p.id);
    assert.ok(covered(overview, -7.2, -19));
    assert.ok(!covered(overview, -7.2, -23.7));
    assert.ok(covered(relief, -7.2, -23.7));
    assert.ok(!covered(partial, -7.2, -19));
    assert.ok(!covered(overview, 0, -.5));
    assert.ok(covered(relief, 0, -.5));
    assert.ok(!covered(partial, 0, -.5));
    assert.ok(covered(relief, -2.16, -88.9));
    assert.ok(!covered(relief, .64, -86.2));
});

test('the active architecture restores only opaque trim, partitions and the back bar', () => {
    assert.ok(covered(entrance, 6, -25));
    assert.ok(covered(entrance, 13, -25));
    assert.ok(!covered(entrance, 13, -27));
    assert.ok(!covered(entrance, 8, -18));
    assert.ok(covered(interior, .5, -103));
    assert.ok(!covered(entrance, .5, -103));
    assert.ok(!covered(interior, 1.4, -103));
    assert.ok(!covered(interior, -7.2, -19));
    for (const sign of [-1, 1]) {
        assert.ok(covered(interior, sign * 14.6, -84));
        assert.ok(!covered(interior, sign * 13, -84));
        assert.ok(covered(entrance, sign * 15.4, -8));
        assert.ok(covered(entrance, sign * 12.75, 6));
        assert.ok(!covered(entrance, sign * 11.9, 6));
    }
});

test('masks leave the surveyed path, actor spawns and narrow doors unobstructed', () => {
    const doors = [{ x: 4.32, z: -142.56 }, { x: 5.76, z: -126.72 }, { x: 9.72, z: -126.72 }, { x: 13, z: -121.68 }];
    for (const { x, z } of [...CAFE_WALKTHROUGH_ROUTE, ...CAFE_CHARACTER_SPAWNS, ...doors]) {
        for (const list of [overview, relief, partial, entrance, interior]) {
            assert.ok(!covered(list, x, z), [x, z].join(','));
        }
    }
});
