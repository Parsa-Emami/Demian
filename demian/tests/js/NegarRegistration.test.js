import test from 'node:test';
import assert from 'node:assert/strict';
import {
    characterAssetRelativePath, characterPackVersion, dinoRunCharacterFiles,
} from '../../resources/js/game/characters/CharacterVisualContract.js';
import {
    characterManifestEntry, characterRosterSlugs,
} from '../../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { motionCharacter } from '../../resources/js/game/characters/motion/MasterMotionLibrary.js';
import { assetDecision, retainedCharacterAssets } from '../../tools/release_asset_policy.mjs';

const slug = 'negar';

test('Negar resolves V16 in standalone, Practice, and Ranked without changing the saved slug', t => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');
    const tags = { 'demian-static-release': 'false', 'demian-arcade-api': '' };
    Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: { querySelector: selector => ({ content: tags[selector.match(/"(.+)"\]/)?.[1]] }) },
    });
    t.after(() => descriptor ? Object.defineProperty(globalThis, 'document', descriptor) : delete globalThis.document);

    for (const [isStatic, arcadeApi] of [['false', ''], ['true', ''], ['true', 'https://example.test/api/v1/arcade']]) {
        tags['demian-static-release'] = isStatic;
        tags['demian-arcade-api'] = arcadeApi;
        const roster = characterRosterSlugs();
        assert.equal(roster.filter(value => value === slug).length, 1);
        assert.equal(roster[roster.indexOf(slug) - 1], 'mobina');
        assert.equal(characterPackVersion(slug), 16);
        assert.equal(characterManifestEntry(slug).minimumGameplayVariant, 'runtime');
        assert.equal(characterManifestEntry(slug).artRevision, '16.0');
        assert.equal(motionCharacter(slug).packVersion, 16);
        assert.equal(characterAssetRelativePath(slug, 'runtime'), 'assets/characters/negar/negar-spritesheet-v16-runtime.webp');
        assert.equal(dinoRunCharacterFiles(slug).atlas, 'assets/characters/negar/dino-run-v16/atlas.json');
    }
});

test('all releases ship Negar V16 and retain the compatible V14 bytes for prior bundles', () => {
    const entry = characterManifestEntry(slug);
    const files = [entry.assetManifest, entry.selectionPortrait, ...Object.values(dinoRunCharacterFiles(slug)),
        'assets/characters/negar/negar-spritesheet-v16-desktop.webp'];
    for (const asset of files) {
        const path = asset.slice('assets/'.length);
        assert.equal(assetDecision(path).keep, true, path);
    }
    const legacy = 'characters/negar/negar-spritesheet-v14-runtime.webp';
    assert.equal(assetDecision(legacy).keep, false);
    assert.match(retainedCharacterAssets()[legacy], /^[a-f0-9]{64}$/);
    assert.equal(assetDecision(legacy, { retained: true }).keep, true);
});
