import assert from 'node:assert/strict';
import test from 'node:test';
import { SALON_PIECES, SALON_WALLS } from '../../../resources/js/game/games/open-world/render/SalonLayout.js';
import { FOYER } from '../../../resources/js/game/games/open-world/render/FoyerLayout.js';
import { CAFE_STATIC_COLLIDERS } from '../../../resources/js/game/shared/cafe/CafeReferenceLayout.js';
import { CAFE_WALKTHROUGH_ROUTE } from '../../../resources/js/game/shared/cafe/CafeWalkthroughScene.js';

const groups = [...SALON_PIECES, ...SALON_WALLS];
const indoor = new Map();
for (const { id, position, halfExtents } of CAFE_STATIC_COLLIDERS) {
    const left = Math.max(-15.12, position.x - halfExtents.x);
    const right = Math.min(15.12, position.x + halfExtents.x);
    const top = Math.max(-171, position.z - halfExtents.z);
    const bottom = Math.min(FOYER.returnCounter.z, position.z + halfExtents.z);
    if (right - left > .001 && bottom - top > .001) indoor.set(id, { left, right, top, bottom });
}

function adjacent(a, b) {
    const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return Math.min(width, height) >= -.001 && Math.max(width, height) > .001;
}

test('the salon accounts for every interior FBX strip exactly once, excluding exterior voids', () => {
    assert.ok(Object.isFrozen(SALON_PIECES) && Object.isFrozen(SALON_WALLS));
    assert.equal(new Set(groups.map(g => g.id)).size, groups.length);
    const ids = groups.flatMap(group => group.ids.map(n => 'fbx-solid-' + n));
    assert.equal(ids.length, 222);
    assert.deepEqual(ids.sort(), [...indoor.keys()].sort());
    assert.equal(SALON_PIECES.find(g => g.id === 'shelving-bar').depth, FOYER.returnCounter.z);
    assert.ok(Math.abs(SALON_PIECES.find(g => g.kind === 'espresso').depth - FOYER.returnCounter.z) < 1e-9);
});

test('each frozen group bounds a connected cluster and sorts at the foremost FBX contact', () => {
    for (const group of groups) {
        assert.ok(Object.isFrozen(group) && Object.isFrozen(group.ids));
        const cells = group.ids.map(n => indoor.get('fbx-solid-' + n));
        const connected = new Set([cells[0]]);
        for (const cell of connected) {
            for (const candidate of cells) if (adjacent(cell, candidate)) connected.add(candidate);
        }
        assert.equal(connected.size, cells.length, group.id);
        assert.equal(group.x, Math.min(...cells.map(c => c.left)));
        assert.equal(group.z, Math.min(...cells.map(c => c.top)));
        assert.equal(group.width, Math.max(...cells.map(c => c.right)) - group.x);
        assert.equal(group.depth, Math.max(...cells.map(c => c.bottom)));
        assert.equal(group.height, group.depth - group.z);
    }
});

test('the central aisle, washroom doors and gallery entry stay clear of the drawn footprints', () => {
    for (const point of CAFE_WALKTHROUGH_ROUTE) {
        for (const g of groups) {
            assert.ok(point.x < g.x || point.x > g.x + g.width || point.z < g.z || point.z > g.depth,
                point.id + ' intersects ' + g.id);
        }
    }
    for (const [x, z] of [[4.32, -142.56], [5.76, -126.72], [9.72, -126.72], [13, -121.68], [4.32, -96.48]]) {
        for (const g of groups) {
            const dx = Math.max(g.x - x, x - g.x - g.width, 0);
            const dz = Math.max(g.z - z, z - g.depth, 0);
            assert.ok(Math.hypot(dx, dz) > .72, g.id);
        }
    }
    for (const [index, a] of SALON_WALLS.entries()) {
        for (const b of SALON_WALLS.slice(index + 1)) {
            assert.ok(Math.min(a.depth, b.depth) - Math.max(a.z, b.z) < .001
                || Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) < .001, a.id + ' overlaps ' + b.id);
        }
    }
});
