import test from 'node:test';
import assert from 'node:assert/strict';
import OpenWorldGame from '../../resources/js/game/games/open-world/OpenWorldGame.js';
import CharacterVisualService from '../../resources/js/game/characters/runtime/CharacterVisualService.js';
import { HELIA_RUNNER_IMAGE_REVISION } from '../../resources/js/game/characters/runtime/HeliaReference.js';

test('opening scenery is submitted exactly once when the camera is ready', () => {
    const frames = [];
    const game = Object.assign(Object.create(OpenWorldGame.prototype), {
        renderScene: frame => frames.push(frame),
    });
    game.presentOpeningFrame();
    assert.deepEqual(frames, []);
    game.openingPending = true;
    game.presentOpeningFrame();
    game.presentOpeningFrame();
    assert.deepEqual(frames, [{ phase: 'ready', strict: false }]);
    assert.ok(game.backgroundHydrationPending);
});

test('a pinned runner starts beside the motion request and cancels with the menu', async t => {
    const doc = globalThis.document;
    const service = new CharacterVisualService();
    t.after(() => {
        service.dispose();
        if (doc) globalThis.document = doc;
        else delete globalThis.document;
    });
    globalThis.document = { baseURI: 'https://demian.invalid/', querySelector: selector => {
        if (selector.includes('demian-helia-preview')) return { content: '16.18' };
        if (selector.includes('demian-gzip-helia-runner')) return { content: 'sha256-' + 'A'.repeat(43) + '=' };
    } };
    let sheet;
    let pending = false;
    t.mock.method(globalThis, 'fetch', (_, { signal }) => new Promise((resolve, reject) => {
        pending = true;
        signal.addEventListener('abort', () => reject(signal.reason));
    }));
    service.loadImage = (url, signal, opts) => {
        sheet = { url, signal, opts };
        return Promise.resolve({});
    };
    const controller = new AbortController();
    const load = service.loadPair('helia', 'runner', { signal: controller.signal, background: true });
    const inParallel = pending && sheet;
    controller.abort();
    await assert.rejects(load);
    assert.ok(inParallel);
    assert.ok(sheet.url.endsWith('sprite_rev=' + HELIA_RUNNER_IMAGE_REVISION));
    assert.equal(sheet.opts.background, true);
    assert.ok(sheet.signal.aborted);
});
