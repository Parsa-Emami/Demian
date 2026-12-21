import test from 'node:test';
import assert from 'node:assert/strict';
import { GroundVector, point2, finiteNumber } from '../../../resources/js/game/runtime/d2d/GroundVector.js';
import * as collisionMath from '../../../resources/js/game/shared/collision/CollisionMath.js';
import CollisionWorld from '../../../resources/js/game/shared/collision/CollisionWorld.js';
import NavigationService from '../../../resources/js/game/shared/navigation/NavigationService.js';
import { createCafeSpatialModel } from '../../../resources/js/game/games/open-world/world/CafeSpatialModel.js';
import { CAFE_STATIC_COLLIDERS } from '../../../resources/js/game/shared/cafe/CafeReferenceLayout.js';
import { CAFE_WALKTHROUGH_ROUTE, CAFE_BOUNDS } from '../../../resources/js/game/shared/cafe/CafeWalkthroughScene.js';

test('collider sync reuses its own finite ground point and updates negative hash cells', () => {
    assert.equal(collisionMath.point2, point2);
    assert.equal(collisionMath.finiteNumber, finiteNumber);
    const scope = new CollisionWorld({ cellSize: 1 }).createScope();
    const input = Object.freeze(new GroundVector(2, 4));
    const actor = scope.addDynamicCircle('actor', input, .5);
    const anchor = actor.position;
    assert.notEqual(anchor, input);
    scope.sync('actor', { x: '-3.25', y: 100, z: NaN });
    assert.equal(actor.position, anchor);
    assert.deepEqual(anchor, { x: -3.25, z: 0 });
    assert.deepEqual(scope.queryCircle(input, .5), []);
    assert.deepEqual(scope.queryCircle(new GroundVector(-3.25, 0), .25), [actor]);
    assert.deepEqual(actor.aabb, { minX: -3.75, maxX: -2.75, minZ: -.5, maxZ: .5 });
    const hit = scope.raycast({ x: -6, y: 9, z: 0 }, { x: -2, y: -9, z: 0 });
    assert.deepEqual(hit.point, { x: -3.75, z: 0 });
    assert.deepEqual(hit.normal, { x: -1, z: 0 });
});

test('a northbound move slides east past the same off-axis NPC as in 3.7.0', () => {
    const scope = new CollisionWorld().createScope();
    scope.addDynamicCircle('player', new GroundVector(-1.84, -5.46), .72);
    const npc = scope.addDynamicCircle('npc', new GroundVector(-2.24, -7.15), .72);
    const target = Object.freeze(new GroundVector(-1.84, -6.71));
    const hit = scope.moveCircle('player', target, { collideWithDynamic: true, maxSubstep: .324 });
    assert.deepEqual(hit.start, { x: -1.84, z: -5.46 });
    assert.deepEqual(hit.requested, { x: -1.84, z: -6.71 });
    assert.equal(hit.collisions.length, 1);
    assert.equal(hit.collisions[0].collider, npc);
    assert.ok(Math.abs(hit.position.x + 1.4604462665081857) < 1e-12);
    assert.ok(Math.abs(hit.position.z + 5.939139154733719) < 1e-12);
    assert.ok(hit.delta.x > 0 && hit.delta.z < 0);
    assert.ok(hit.blockedX && hit.blockedZ);
    assert.ok(new GroundVector().copy(hit.position).distanceTo(npc.position) >= 1.44);
});

test('nested collision callbacks cannot overwrite an earlier move result', () => {
    let nested;
    const world = new CollisionWorld({ eventBus: {
        emit(name, event) {
            if (name === 'collision:resolved') nested = world.moveCircle(event.actor.id, new GroundVector(-2, 0));
        },
    } });
    const scope = world.createScope();
    const actor = scope.addDynamicCircle('actor', new GroundVector(), .5);
    scope.addStaticAabb('wall', new GroundVector(2, 0), { x: .5, z: 1 });
    const first = scope.moveCircle('actor', new GroundVector(4, 0));
    assert.deepEqual(first.position, { x: .9999, z: 0 });
    assert.deepEqual(first.delta, first.position);
    assert.deepEqual(nested.start, first.position);
    assert.notEqual(nested.start, first.position);
    assert.deepEqual(nested.position, actor.position);
    assert.ok(Math.abs(nested.position.x + 2) < 1e-12);
    scope.sync('actor', new GroundVector(8, 8));
    assert.equal(first.position.x, .9999);
    assert.ok(Math.abs(nested.position.x + 2) < 1e-12);
});

test('actual cafe navigation legs clear the FBX collision world at the player radius', () => {
    const collision = new CollisionWorld();
    const navigation = new NavigationService();
    const scope = collision.createScope('cafe');
    const nav = navigation.createScope('cafe');
    const { navigationGrid: grid, staticColliders } = createCafeSpatialModel(CAFE_BOUNDS, scope, nav);
    assert.equal(staticColliders.length, CAFE_STATIC_COLLIDERS.length + 4);
    assert.equal(nav.get('demian-reference-cafe'), grid);
    for (const side of ['north', 'south', 'east', 'west']) {
        assert.equal(scope.get('cafe-' + side).userData.kind, 'world-boundary');
    }
    const actor = scope.addDynamicCircle('player', CAFE_WALKTHROUGH_ROUTE[0], .72);
    for (const goal of CAFE_WALKTHROUGH_ROUTE.slice(1)) {
        const route = grid.findPath(actor.position, goal);
        assert.ok(route.length, goal.id);
        for (const waypoint of route.slice(1)) {
            const move = scope.moveCircle('player', new GroundVector().copy(waypoint), { maxSubstep: .324 });
            assert.equal(move.collisions.length, 0, goal.id);
        }
        assert.ok(Math.hypot(actor.position.x - goal.x, actor.position.z - goal.z) < 1e-9, goal.id);
    }
    scope.dispose();
    nav.dispose();
    assert.equal(collision.stats().total, 0);
    assert.equal(navigation.grids.size, 0);
});
