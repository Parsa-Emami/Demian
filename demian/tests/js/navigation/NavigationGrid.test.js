import test from 'node:test';
import assert from 'node:assert/strict';
import { GroundVector } from '../../../resources/js/game/runtime/d2d/GroundVector.js';
import NpcBrain from '../../../resources/js/game/npc/NpcBrain.js';
import NavigationGrid, { NAVIGATION_CELL_TYPES } from '../../../resources/js/game/shared/navigation/NavigationGrid.js';

test('NavigationGrid finds an A* path around blocked cells', () => {
    const grid = new NavigationGrid({ minX: 0, maxX: 8, minZ: 0, maxZ: 8, cellSize: 1 });
    for (let z = 0; z < 7; z += 1) grid.setCell(3, z, NAVIGATION_CELL_TYPES.BLOCKED);
    const path = grid.findPath({ x: 0.5, z: 0.5 }, { x: 7.5, z: 0.5 }, { smooth: false });
    assert.ok(path.length > 0);
    assert.equal(path.some((point) => grid.worldToCell(point).x === 3 && grid.worldToCell(point).z < 7), false);
});

test('NavigationGrid prevents diagonal corner cutting', () => {
    const grid = new NavigationGrid({ minX: 0, maxX: 3, minZ: 0, maxZ: 3, cellSize: 1 });
    grid.setCell(1, 0, NAVIGATION_CELL_TYPES.BLOCKED);
    grid.setCell(0, 1, NAVIGATION_CELL_TYPES.BLOCKED);
    assert.deepEqual(grid.findPath({ x: 0.5, z: 0.5 }, { x: 1.5, z: 1.5 }), []);
});

test('NavigationGrid weights slow and danger cells instead of always taking shortest geometry', () => {
    const grid = new NavigationGrid({ minX: 0, maxX: 7, minZ: 0, maxZ: 3, cellSize: 1, allowDiagonal: false });
    for (let x = 1; x < 6; x += 1) grid.setCell(x, 1, NAVIGATION_CELL_TYPES.DANGER);
    const path = grid.findPath({ x: 0.5, z: 1.5 }, { x: 6.5, z: 1.5 }, { smooth: false });
    assert.ok(path.some((point) => grid.worldToCell(point).z !== 1));
});

test('NavigationGrid supports dynamic blockers and path smoothing', () => {
    const grid = new NavigationGrid({ minX: 0, maxX: 8, minZ: 0, maxZ: 8, cellSize: 1 });
    grid.setDynamicBlocker('npc', { position: { x: 3.5, z: 3.5 }, radius: 0.4 });
    assert.equal(grid.isWalkable(3, 3), false);
    const raw = grid.findPath({ x: 0.5, z: 0.5 }, { x: 7.5, z: 7.5 }, { smooth: false });
    const smooth = grid.findPath({ x: 0.5, z: 0.5 }, { x: 7.5, z: 7.5 }, { smooth: true });
    assert.ok(smooth.length < raw.length);
    grid.removeDynamicBlocker('npc');
    assert.equal(grid.isWalkable(3, 3), true);
});

test('smoothed routes use ground coordinates and keep the original A* tie order across world zero', () => {
    const grid = new NavigationGrid({ minX: -4, maxX: 4, minZ: -3, maxZ: 3 });
    for (let z = 0; z < 5; z++) grid.setCell(3, z, NAVIGATION_CELL_TYPES.BLOCKED);
    const from = Object.freeze(new GroundVector(-3.8, -2.9));
    const to = Object.freeze({ x: 3.2, y: 150, z: -2.8 });
    const path = grid.findPath(from, to);
    assert.deepEqual(path, [
        { x: -3.8, z: -2.9 }, { x: -1.5, z: 2.5 }, { x: 0.5, z: 2.5 }, { x: 3.2, z: -2.8 },
    ]);
    assert.equal(grid.lineWalkable(from, to), false);
    for (let i = 1; i < path.length; i++) assert.ok(grid.lineWalkable(path[i - 1], path[i]));
    const outside = new GroundVector(-4.1, 3.1);
    assert.deepEqual(grid.worldToCell(outside, { clamp: false }), { x: -1, z: 6 });
    assert.deepEqual(grid.worldToCell(outside), { x: 0, z: 5 });
});

test('dynamic blocker cells stay independent across row boundaries, replacements and overlapping IDs', () => {
    const grid = new NavigationGrid({ minX: 0, maxX: 4, minZ: 0, maxZ: 2 });
    const position = new GroundVector(0.5, 1.5);
    grid.setDynamicBlocker('a', { position, radius: 0.2 });
    grid.setDynamicBlocker('b', { position, radius: 0.2 });
    position.set(3.5, 0.5);
    assert.equal(grid.isDynamicallyBlocked(4, 0), false);
    assert.equal(grid.isWalkable(3, 0), true);
    grid.setDynamicBlocker('b', { position, radius: 0.2 });
    assert.equal(grid.isWalkable(3, 0), false);
    assert.equal(grid.isWalkable(0, 1), false);
    grid.removeDynamicBlocker('a');
    assert.equal(grid.isWalkable(0, 1), true);
    grid.setDynamicBlocker('b', { position, radius: 1e6 });
    for (let x = 0; x < grid.width; x++) {
        for (let z = 0; z < grid.height; z++) assert.equal(grid.isWalkable(x, z), false);
    }
});

test('NPCs steer from immutable ground positions, cache a route and repath around new blockers', () => {
    const worldBounds = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
    const grid = new NavigationGrid(worldBounds);
    const actor = { position: Object.freeze({ x: -8.5, z: 0.5 }) };
    const nearby = { position: Object.freeze(new GroundVector(-8.5, 1.5)) };
    const brain = new NpcBrain(actor, 0, { worldBounds, navigationGrid: grid, random: () => 0.5 });
    const route = brain.path;
    const straight = brain.update(1 / 60, nearby);
    const separated = brain.update(1 / 60, nearby, [actor, nearby]);
    assert.ok(separated.z < straight.z);
    grid.setDynamicBlocker('obstacle', { position: new GroundVector(-4.5, 0.5), radius: 0.3 });
    assert.deepEqual(brain.update(1 / 60, nearby), straight);
    assert.equal(brain.path, route);
    assert.deepEqual(route, [actor.position, { x: 0, z: 0 }]);
    brain.repathTimer = 0;
    const rerouted = brain.update(1 / 60, nearby);
    assert.ok(brain.path.length > 2);
    assert.equal(grid.lineWalkable(actor.position, brain.target), false);
    assert.ok(grid.lineWalkable(actor.position, brain.path[1]));
    assert.ok(rerouted.z > 0 && straight.z < 0);
});
