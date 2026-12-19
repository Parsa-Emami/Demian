import test from 'node:test';
import assert from 'node:assert/strict';
import { cafeRouteGoals, CAFE_ROUTE_LIMITS, CAFE_ROUTE_VERSIONS }
    from '../../../resources/js/game/leaderboard/CafeRouteGoalCatalog.js';

const KNOWN = ['after-hours', 'cafe-rush'];

test('route trial goals are stable, distinct, seeded and bounded for both route games', () => {
    assert.deepEqual(Object.keys(CAFE_ROUTE_VERSIONS), KNOWN);
    assert.deepEqual(KNOWN.map(game => CAFE_ROUTE_LIMITS[game]), [18000, 7200]);
    for (const game of KNOWN) {
        const a = cafeRouteGoals(game, 7);
        const b = cafeRouteGoals(game, 7);
        assert.deepEqual(a, b);
        assert.equal(new Set(a.map(x => x.id)).size, a.length);
        assert.ok(a.every(x => Number.isFinite(x.x) && Number.isFinite(x.z)));
    }
    assert.equal(cafeRouteGoals('after-hours', 7)[0].id, 'card-1');
    assert.equal(cafeRouteGoals('cafe-rush', 7)[0].id, 'order1-0-tickets');
    assert.throws(() => cafeRouteGoals('not-a-game', 1));
    assert.throws(() => cafeRouteGoals('open-world', 7));
});
