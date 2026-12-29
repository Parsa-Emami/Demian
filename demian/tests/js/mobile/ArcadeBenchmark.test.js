import test from 'node:test';
import assert from 'node:assert/strict';
import CafeDriftModel, { DRIFT } from '../../../resources/js/game/games/cafe-drift/CafeDriftModel.js';
import { arcadeGames, arcadeProgress, steerDrift } from '../../../tools/device-lab/arcade-benchmark.mjs';

test('Practice arcade routes complement Open World and Dino Run exactly once', () => {
    assert.deepEqual([...arcadeGames].sort(), ['after-hours', 'boss-arena', 'cafe-critters', 'cafe-drift', 'cafe-rush', 'coffee-crash']);
});

test('Arcade time omits each entry dialog and accumulates active play across rounds', () => {
    let previous;
    function advance(round, activeMs, roundStartMs) {
        const sample = { round, activeMs };
        sample.playingMs = arcadeProgress(sample, previous, roundStartMs);
        previous = sample;
        return sample.playingMs;
    }
    assert.equal(advance(1, 3500, 3500), 0);
    assert.equal(advance(1, 58500, 3500), 55000);
    assert.equal(advance(2, 62000, 62000), 55000);
    assert.equal(advance(2, 900000, 62000), 893000);
    assert.equal(advance(2, 907000, 62000), 900000);
    assert.throws(() => advance(2, 906000, 62000), /clock reset/);
    assert.throws(() => advance(3, 908000, 906000), /clock reset/);
    assert.throws(() => advance(3, NaN, 908000), /clock reset/);
});

test('Café Drift steers into open lanes over complete weekly courses', () => {
    for (const seed of [4096, 4103, 4118, 4145]) {
        const model = new CafeDriftModel(seed);
        let steering = 0;
        while (!model.done) {
            if (model.tick % 16 === 0) {
                const gate = model.gates[model.index];
                const lane = steerDrift({ x: model.x, gate });
                assert.ok(DRIFT.lanes.includes(lane));
                assert.ok(!gate?.obstacles.some(obstacle => obstacle.x === lane));
                steering = lane / DRIFT.targetUnit;
            }
            model.step(steering);
        }
        assert.equal(model.tick, DRIFT.ticks);
        assert.ok(model.passed > 0);
    }
});
