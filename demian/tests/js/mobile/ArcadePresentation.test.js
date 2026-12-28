import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAME_CATALOG } from '../../../resources/js/game/catalog/GameCatalog.js';
import { gameInsignia } from '../../../resources/js/game/shell/GameInsignia.js';
import GameSelectionScreen from '../../../resources/js/game/shell/screens/GameSelectionScreen.js';
import LoadingScreen from '../../../resources/js/game/shell/screens/LoadingScreen.js';

const games = [...new Set([...GAME_CATALOG.map(game => game.id), 'boss-arena'])];

test('every release and preview game carries its own local insignia, palette and loading hints', async () => {
    const css = readFileSync(new URL('../../../resources/css/lantern.css', import.meta.url), 'utf8');
    const tip = {};
    const mark = { setAttribute(key, value) { this[key] = value; } };
    const screen = new LoadingScreen({ id: 'loading', element: { dataset: {}, querySelector: key =>
        ({ '[data-loading-tip-text]': tip, '[data-loading-insignia]': mark }[key] ?? null) } });
    const paths = new Set(), hints = new Set();
    for (const gameId of games) {
        await screen.beforeOpen({ gameId });
        assert.equal(screen.element.dataset.chapter, gameId);
        assert.ok(css.includes('[data-chapter="' + gameId + '"]'));
        assert.ok(css.includes('[data-active-game="' + gameId + '"]'));
        assert.equal(mark.d, gameInsignia(gameId));
        assert.match(mark.d, /^M[\dA-Za-z ,.-]+$/);
        paths.add(mark.d);
        hints.add(tip.textContent);
        screen.nextTip();
        hints.add(tip.textContent);
    }
    assert.equal(paths.size, games.length);
    assert.equal(hints.size, games.length * 2);
    assert.equal(gameInsignia('__proto__'), gameInsignia(null));
    await screen.beforeOpen({ gameId: 'constructor' });
    assert.equal(mark.d, gameInsignia(null));
    assert.ok(tip.textContent);
    screen.dispose();
});

test('one launch and one native guide per game, including a keyboard-readable name and the three teaching steps', () => {
    const grid = { addEventListener() {}, removeEventListener() {} };
    const screen = new GameSelectionScreen({ id: 'game-selection', catalog: GAME_CATALOG,
        element: { dataset: {}, querySelector: key => key === '[data-game-grid]' ? grid : null } });
    screen.render();
    for (const game of GAME_CATALOG) {
        const card = grid.innerHTML.split('data-game-card="' + game.id + '"')[1].split('</article>')[0];
        assert.equal(card.split('data-game-launch=').length, 2);
        assert.equal(card.split('<summary ').length, 2);
        assert.equal(card.split('<li>').length, 4);
        assert.ok(card.includes(gameInsignia(game.id)));
        assert.ok(card.includes('aria-label="راهنمای ' + game.title + '"'));
    }
    screen.dispose();
});
