import test from 'node:test';
import assert from 'node:assert/strict';
import PracticeVisits, { roundActive } from '../../resources/js/game/performance/PracticeVisits.js';

test('practice QA counts active rounds once and excludes ready screens, playback and tutorials', () => {
    const qa = new PracticeVisits(() => { throw Error('private browsing'); });
    qa.start('a');
    const game = { running: false, model: { status: 'playing' } };
    qa.observe('boss-arena', game);
    game.replay = {};
    game.running = true;
    qa.observe('boss-arena', game);
    assert.deepEqual(qa.report().rounds, {});
    game.replay = null;
    qa.observe('boss-arena', { ...game, objectives: { mode: 'tutorial' } });
    assert.deepEqual(qa.report().rounds, {});
    qa.observe('boss-arena', game);
    qa.observe('boss-arena', game);
    assert.deepEqual(qa.report().secondRound, []);
    qa.observe('boss-arena', { running: true, model: { status: 'playing' } });
    assert.deepEqual(qa.report().secondRound, ['boss-arena']);
    assert.equal(qa.report().locallySaved, false);
    for (const id of ['dino-run', 'cafe-rush', 'after-hours']) {
        assert.ok(!roundActive(id, { model: { status: 'ready' } }));
        assert.ok(roundActive(id, { model: { status: 'running' } }));
    }
    assert.ok(!roundActive('dino-run', { model: { status: 'running' }, lessonStep: 2 }));
    assert.ok(!roundActive('coffee-crash', { model: { status: 'playing' }, ui: { blocked: true } }));
    assert.ok(roundActive('cafe-critters', { model: { status: 'visiting' } }));
    assert.ok(roundActive('cafe-drift', { model: { tick: 2 } }));
});

test('return dates are searchable locally only for the same build and unknown without visits', () => {
    let saved = 'invalid';
    const qa = new PracticeVisits(() => ({ getItem: () => saved, setItem: (_, v) => { saved = v; } }));
    const play = (version, day) => {
        qa.start(version);
        qa.observe('dino-run', { model: { status: 'running' } }, day * 86400000);
        const { dayOne, daySeven } = qa.report();
        return [dayOne, daySeven];
    };
    assert.deepEqual(play('a', 100), [null, null]);
    assert.deepEqual(play('a', 101), [true, null]);
    assert.deepEqual(play('a', 107), [true, true]);
    assert.deepEqual(play('b', 108), [null, null]);
    assert.deepEqual(Object.keys(JSON.parse(saved)), ['version', 'firstDay', 'dayOne', 'daySeven']);
});
