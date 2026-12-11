import test from 'node:test';
import assert from 'node:assert/strict';
import DinoRunGame from '../../resources/js/game/games/dino-run/DinoRunGame.js';
import ResultsScreen from '../../resources/js/game/shell/screens/ResultsScreen.js';

test('Dino Run offers the guided drill only after a classic practice result', () => {
    for (const [mode, playback, ultimate, eligible] of [
        ['practice', null, false, true],
        ['ranked', null, false, false],
        ['ultimate', null, true, false],
        ['ultimate', {}, true, false],
    ]) {
        const game = new DinoRunGame();
        game.run = { mode };
        game.playback = playback;
        game.model.status = 'over';
        if (ultimate) game.model.scoring = {};
        game.avatar = { slug: 'darya' };
        game.updateHud = () => {};
        let result;
        game.context = { app: { nativeRunner: true, completeGame: value => { result = value; } } };
        game.finish();
        assert.equal(result.guidedPractice, eligible, mode);
        assert.equal(result.won, false);
    }
});

test('the shared results card resets drill visibility on each result', async () => {
    const button = { hidden: true };
    const restart = {};
    let parent;
    const practiceActions = { hidden: true, prepend: node => { assert.equal(node, restart); parent = practiceActions; } };
    const resultActions = {
        querySelector: () => restart,
        prepend: node => { assert.equal(node, restart); parent = resultActions; },
    };
    const nodes = {
        '[data-results-guided-practice]': button,
        '[data-results-practice-actions]': practiceActions,
        '[data-results-actions]': resultActions,
    };
    const screen = new ResultsScreen({
        id: 'results',
        element: { dataset: {}, querySelector: selector => nodes[selector] ?? null },
    });
    await screen.beforeOpen({ gameId: 'dino-run', guidedPractice: true });
    assert.equal(button.hidden, false);
    assert.equal(practiceActions.hidden, false);
    assert.equal(parent, practiceActions);
    await screen.beforeOpen({ gameId: 'dino-run', guidedPractice: false });
    assert.equal(button.hidden, true);
    assert.equal(practiceActions.hidden, true);
    assert.equal(parent, resultActions);
    await screen.beforeOpen({ gameId: 'dino-run', guidedPractice: true });
    assert.equal(button.hidden, false);
    await screen.beforeOpen({ gameId: 'cafe-rush', guidedPractice: true });
    assert.equal(button.hidden, true);
    await screen.beforeOpen({ gameId: 'dino-run' });
    assert.equal(button.hidden, true);
});
