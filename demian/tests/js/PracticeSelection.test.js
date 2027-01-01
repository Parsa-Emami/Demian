import test from 'node:test';
import assert from 'node:assert/strict';

function installPage(t, look, stored) {
    const data = new Map([
        ['demian.practice.classic.look', 'expired'],
        ['demian.practice.lobby.look', 'expired'],
        ['demian.character.slug.v1', stored],
        ['demian.settings', 'saved'],
    ]);
    const tags = {
        'demian-static-release': 'true',
        'demian-arcade-api': '',
        'demian-hannaneh-practice': '16.18',
    };
    const mocks = {
        document: {
            documentElement: { dataset: {} },
            querySelector: selector => ({ content: tags[selector.split('"')[1]] }),
        },
        localStorage: {
            getItem: key => data.get(key) ?? null,
            setItem: (key, value) => data.set(key, value),
            removeItem: key => data.delete(key),
        },
        location: new URL('https://example.test/Demian/play.html?look=' + look + '&mode=practice#menu'),
        history: { replaceState: (_state, _unused, url) => { globalThis.location = url; } },
    };
    for (const [key, value] of Object.entries(mocks)) {
        const previous = Object.getOwnPropertyDescriptor(globalThis, key);
        Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
        t.after(() => {
            if (previous) Object.defineProperty(globalThis, key, previous);
            else delete globalThis[key];
        });
    }
    return data;
}

test('the classic menu accepts only the two bundled identities, with no foreign sprite requests', async t => {
    const data = installPage(t, 'expired', 'expired');
    const { restoreLook, syncLook } = await import('../../resources/js/ui/LobbyLooks.js');
    const { default: Visuals } = await import('../../resources/js/game/characters/runtime/CharacterVisualService.js');
    const { default: Menu } = await import('../../resources/js/game/characters/MenuCharacterRoster.js');
    const { default: AssetLoader } = await import('../../resources/js/game/characters/runtime/CharacterAssetLoader.js');
    const { default: Manager } = await import('../../resources/js/game/managers/CharacterManager.js');
    const { classicArt } = await import('../../resources/js/ui/HeliaSelectionPortrait.js');
    const visuals = new Visuals({});
    t.after(() => visuals.dispose());
    restoreLook(visuals);
    assert.equal(visuals.activeSlug, 'helia');
    assert.equal(document.documentElement.dataset.lookReady, 'helia');
    assert.equal(location.href, 'https://example.test/Demian/play.html?look=helia&mode=practice#menu');
    assert.equal(data.get('demian.settings'), 'saved');
    assert.ok(!data.has('demian.practice.lobby.look'));
    assert.ok(!data.has('demian.practice.classic.look'));
    assert.ok(!data.has('demian.character.slug.v1'));
    const menu = new Menu({ visualService: visuals, eventBus: { emit() {} } });
    assert.deepEqual(menu.characters.map(c => c.slug), ['helia', 'hannaneh']);
    await assert.rejects(menu.select('builtin-expired'));
    assert.equal(classicArt('expired'), undefined);
    assert.deepEqual(new AssetLoader().characterAssetPairs({
        slug: 'expired', sprite_url: 'stale.png', atlas_url: 'stale.json',
    }), []);
    for (const slug of ['hannaneh', 'helia']) {
        const record = await menu.select('builtin-' + slug);
        syncLook(record.slug);
        assert.equal(location.searchParams.get('look'), slug);
        assert.equal(data.get('demian.character.slug.v1'), slug);
        assert.equal(document.documentElement.dataset.lookReady, slug);
        assert.equal(menu.activeRecord.slug, slug);
        assert.equal(menu.characters.filter(row => row.is_active).length, 1);
        assert.equal(classicArt(slug).portrait, 'assets/classic/' + slug + '/17.0/portrait.webp');
    }
    const world = { characters: [
        { slug: 'unknown', is_builtin: true }, { slug: 'upload', is_builtin: false },
        { slug: 'helia', sprite_url: '/stale.png', name: 'untrusted' },
    ] };
    Manager.prototype.ensureBuiltinCharacters.call(world);
    assert.deepEqual(world.characters.map(row => row.slug), ['helia', 'hannaneh']);
    assert.ok(world.characters.every(row => row.is_builtin && row.sprite_url.includes('/characters/' + row.slug + '/')));
});

test('a current deep link overrides a saved selection and an obsolete link preserves it', async t => {
    const data = installPage(t, 'hannaneh', 'helia');
    const { restoreLook } = await import('../../resources/js/ui/LobbyLooks.js');
    const { default: Visuals } = await import('../../resources/js/game/characters/runtime/CharacterVisualService.js');
    const visuals = new Visuals({});
    t.after(() => visuals.dispose());
    restoreLook(visuals);
    assert.equal(visuals.activeSlug, 'hannaneh');
    assert.equal(data.get('demian.character.slug.v1'), 'hannaneh');
    location.searchParams.set('look', 'expired');
    restoreLook(visuals);
    assert.equal(location.searchParams.get('look'), 'hannaneh');
    assert.equal(document.documentElement.dataset.lookReady, 'hannaneh');
});
