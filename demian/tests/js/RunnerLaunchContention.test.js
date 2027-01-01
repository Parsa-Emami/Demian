import test from 'node:test';
import assert from 'node:assert/strict';
import CharacterManagerUI from '../../resources/js/ui/CharacterManagerUI.js';
import DinoRunGame from '../../resources/js/game/games/dino-run/DinoRunGame.js';
import DinoRunEnvironment from '../../resources/js/game/games/dino-run/DinoRunEnvironment.js';
import MenuMusic from '../../resources/js/game/services/MenuMusic.js';

test('closed picker queues portraits and reopening observes only unrendered entries', () => {
    const seen = [], painted = [];
    const cards = [{}, {}];
    const ui = Object.assign(Object.create(CharacterManagerUI.prototype), {
        previewRows: new WeakMap([[cards[0], 'helia'], [cards[1], 'hannaneh']]),
        listElement: { querySelectorAll: () => cards },
        root: { dataset: { sidebarState: 'collapsed' } },
        previewObserver: { observe: canvas => seen.push(canvas), disconnect: () => { seen.length = 0; } },
        previewRenderer: { render: (canvas, name) => painted.push(name) },
    });
    ui.syncPreviewVisibility();
    assert.equal(seen.length, 0);
    ui.root.dataset.sidebarState = 'expanded';
    ui.syncPreviewVisibility();
    assert.deepEqual(seen, cards);
    ui.previewRows.delete(cards[0]);
    ui.root.dataset.sidebarState = 'collapsed';
    ui.syncPreviewVisibility();
    assert.equal(seen.length, 0);
    ui.root.dataset.sidebarState = 'expanded';
    ui.syncPreviewVisibility();
    assert.deepEqual(seen, [cards[1]]);
    ui.previewObserver = null;
    ui.root.dataset.sidebarState = 'collapsed';
    ui.syncPreviewVisibility();
    assert.deepEqual(painted, []);
    ui.root.dataset.sidebarState = 'expanded';
    ui.syncPreviewVisibility();
    ui.syncPreviewVisibility();
    assert.deepEqual(painted, ['hannaneh']);
});

test('Dino Run overlaps the background for a single-sheet runner and never waits on the optional layer', async t => {
    const player = Promise.withResolvers();
    const art = Promise.withResolvers();
    const load = t.mock.method(DinoRunEnvironment.prototype, 'load', () => art.promise);
    const game = new DinoRunGame();
    const preload = game.preload({ services: {
        performanceProfile: { tier: 'high' },
        characterVisuals: { activeSlug: 'hannaneh', createCanvasAvatar: () => player.promise },
    } });
    assert.equal(load.mock.callCount(), 1);
    assert.equal(game.environment.tier, 'high');
    player.resolve({ slug: 'hannaneh' });
    await preload;
    assert.equal(game.avatar.slug, 'hannaneh');
    const scene = game.environment;
    game.dispose();
    assert.equal(scene.disposed, true);
    art.resolve();
});

test('Helia gets the first transfer, remains playable during interior decode and cannot revive an exited scene', async t => {
    const interior = Promise.withResolvers();
    const load = t.mock.method(DinoRunEnvironment.prototype, 'load', () => interior.promise);
    for (const leaveEarly of [true, false]) {
        const player = Promise.withResolvers();
        const game = new DinoRunGame();
        const preload = game.preload({ services: {
            characterVisuals: { activeSlug: 'helia', createCanvasAvatar: () => player.promise },
        } });
        assert.equal(load.mock.callCount(), 0);
        if (leaveEarly) game.dispose();
        player.resolve({ slug: 'helia' });
        await preload;
        assert.equal(load.mock.callCount(), Number(!leaveEarly));
        if (!leaveEarly) {
            assert.equal(game.avatar.slug, 'helia');
            game.dispose();
        }
        assert.equal(game.avatar, null);
    }
    interior.resolve();
});

test('game launch stops a still-loading score at zero without losing a playing or buffered track', () => {
    const audio = () => ({
        paused: true, networkState: 2, currentTime: 0,
        play() { this.paused = false; }, pause() { this.paused = true; },
        removeAttribute(name) { delete this[name]; }, load() { this.cancelled = true; },
    });
    const music = new MenuMusic(audio);
    music.sync({ gesture: true });
    const first = music.track;
    music.sync({ inMenu: false });
    assert.equal(first.cancelled, true);
    assert.equal(music.track, null);
    music.sync({ inMenu: true });
    const next = music.track;
    assert.equal(next.paused, false);
    next.currentTime = 3;
    music.sync({ inMenu: false });
    assert.equal(next.paused, true);
    assert.equal(music.track, next);
    music.sync({ inMenu: true });
    next.currentTime = 0;
    next.networkState = 1;
    music.sync({ inMenu: false });
    assert.equal(music.track, next);
    music.dispose();
});
