import test from 'node:test';
import assert from 'node:assert/strict';
import RunnerUltimateModel from '../../../resources/js/game/games/dino-run/RunnerUltimateModel.js';
import { ultimateInput } from '../../../resources/js/game/games/dino-run/RunnerUltimatePhysics.js';
import { runnerProgress, runnerRoute, runnerSeed } from '../../../tools/device-lab/runner-benchmark.mjs';

test('Practice runner benchmark plays real seeded hazards with jumps and slides before a natural loss', () => {
    const route = runnerRoute();
    assert.deepEqual(route, runnerRoute());
    assert.ok(route.some(row => row.key === 'jump') && route.some(row => row.key === 'duck'));
    for (const offset of [-2, 0, 2]) {
        const game = new RunnerUltimateModel(runnerSeed);
        let index = 0, pressed = null;
        for (let tick = 1; tick < 60 * 55 && game.status !== 'over'; tick++) {
            const change = route[index]?.tick + offset === tick;
            if (change) pressed = route[index++].key;
            const jump = pressed === 'jump';
            game.step(1 / 60, ultimateInput({
                jump: tick === 1 || change && jump, jumpHeld: jump, duck: pressed === 'duck',
            }, game.grounded));
        }
        assert.equal(index, route.length);
        assert.equal(pressed, null);
        assert.equal(game.status, 'over');
        assert.ok(game.time > 43 && game.time < 55);
        assert.ok(game.passed >= 20);
    }
});

test('Dino Run requires both active QA time and cumulative simulated running time across restarts', () => {
    let previous;
    function advance(tick, state, activeMs) {
        const sample = { tick, state, activeMs };
        previous = { ...sample, ...runnerProgress(sample, previous, 900) };
        return previous.remaining;
    }
    assert.equal(advance(0, 'playing', 5000), 900);
    assert.equal(advance(9000, 'playing', 180000), 750);
    assert.equal(advance(12000, 'results', 230000), 700);
    assert.equal(advance(60, 'playing', 240000), 699);
    assert.equal(advance(6000, 'results', 325000), 600);
    assert.equal(advance(30000, 'playing', 900000), 100);
    assert.throws(() => advance(1, 'playing', 901000), /clock reset/);
    assert.equal(advance(36000, 'playing', 1000000), 0);
    assert.equal(previous.runningTicks, 54000);
    const early = { tick: 54000, activeMs: 899000, state: 'results' };
    assert.equal(runnerProgress(early, null, 900).remaining, 1);
});
