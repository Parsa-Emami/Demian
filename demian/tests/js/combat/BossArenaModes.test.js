import test from 'node:test';
import assert from 'node:assert/strict';
import { BossArenaObjectives } from '../../../resources/js/game/games/boss-arena/BossArenaModes.js';

test('the tutorial credits successful events in order and resets for each round', () => {
    const tutorial = new BossArenaObjectives('tutorial');
    const hit = { events: [{ type: 'boss-hit' }] };
    const defend = { events: [{ type: 'perfect-parry' }] };
    tutorial.observe(hit);
    assert.equal(tutorial.lesson, 0);
    tutorial.observe({ moved: true, events: hit.events });
    assert.equal(tutorial.lesson, 1);
    tutorial.observe(hit);
    tutorial.observe({ events: [{ type: 'dodge' }, { type: 'player-hit' }] });
    assert.equal(tutorial.lesson, 2);
    tutorial.observe(defend);
    tutorial.observe(hit);
    assert.equal(tutorial.tutorialComplete, true);
    assert.equal(tutorial.outcome({ status: 'playing' }), true);
    assert.equal(new BossArenaObjectives('tutorial').outcome({ status: 'win' }), false);
});

test('challenges require winning within the exact time or damage budget', () => {
    const speed = new BossArenaObjectives('speed');
    assert.equal(speed.outcome({ status: 'win', tick: 5400 }), true);
    assert.equal(speed.outcome({ status: 'win', tick: 5401 }), false);
    assert.equal(speed.outcome({ status: 'loss', tick: 500 }), false);
    const flawless = new BossArenaObjectives('flawless');
    assert.equal(flawless.outcome({ status: 'win', damageTaken: 0 }), true);
    assert.equal(flawless.outcome({ status: 'win', damageTaken: 1 }), false);
    assert.equal(flawless.outcome({ status: 'timeout', damageTaken: 0 }), false);
    assert.equal(new BossArenaObjectives('ranked').mode, 'practice');
});
