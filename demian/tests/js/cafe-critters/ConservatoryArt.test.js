import test from 'node:test';
import assert from 'node:assert/strict';
import { TABLE_SCENE } from '../../../resources/js/game/games/cafe-critters/CafeCrittersArt.js';

function verifyScene(scene) {
    const ids = [...scene.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
    assert.equal(ids.length, new Set(ids).size);
    for (const [, id] of scene.matchAll(/(?:url\(#|href="#)([\w-]+)/g)) {
        assert.ok(ids.includes(id), 'Unresolved local drawing reference ' + id);
    }
    for (const slot of ['food', 'decor', 'guest', 'shelf']) {
        assert.equal(scene.split('data-critters-table-' + slot).length, 2);
    }
    assert.equal(scene.match(/href="#critters-saucer"/g)?.length, 2);
    assert.equal(scene.match(/href="#critters-panel"/g)?.length, 2);
    assert.doesNotMatch(scene, /<animate|<filter|<script|<foreignObject/);
}

test('the conservatory keeps local ornament references and a single target for each interaction', () => {
    verifyScene(TABLE_SCENE);
    assert.match(TABLE_SCENE, /conservatory\.webp/);
});

test('Save Data can assemble the board and light controls without the conservatory image', async () => {
    const previous = Object.getOwnPropertyDescriptor(navigator, 'connection');
    try {
        Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true });
        const moduleUrl = new URL('../../../resources/js/game/games/cafe-critters/CafeCrittersArt.js', import.meta.url);
        moduleUrl.searchParams.set('scenario', 'save-data');
        const { TABLE_SCENE: scene } = await import(moduleUrl);
        verifyScene(scene);
        assert.doesNotMatch(scene, /conservatory\.webp/);
        assert.match(scene, /class="critters-moon"/);
        assert.match(scene, /class="critters-sun"/);
    } finally {
        if (previous) Object.defineProperty(navigator, 'connection', previous);
        else delete navigator.connection;
    }
});
