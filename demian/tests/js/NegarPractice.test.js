import test from 'node:test';
import assert from 'node:assert/strict';
import {
    characterAssetRelativePath, characterPackVersion, dinoRunCharacterFiles,
} from '../../resources/js/game/characters/CharacterVisualContract.js';
import {
    characterManifestEntry, characterRosterSlugs,
} from '../../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { NEGAR_PRACTICE, isNegarPractice } from '../../resources/js/game/characters/manifests/NegarPractice.js';
import { motionCharacter } from '../../resources/js/game/characters/motion/MasterMotionLibrary.js';
import { assetDecision, retainedCharacterAssets } from '../../tools/release_asset_policy.mjs';

const { slug, packVersion, artRevision } = NEGAR_PRACTICE;

test('Negar keeps the same roster position and resolves RC1 art only in unranked static Practice', t => {
    const tags = { 'demian-static-release': 'true', 'demian-arcade-api': '' };
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');
    Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: { querySelector: selector => ({ content: tags[selector.match(/"(.+)"\]/)?.[1]] }) },
    });
    t.after(() => descriptor ? Object.defineProperty(globalThis, 'document', descriptor) : delete globalThis.document);

    const legacyRoster = characterRosterSlugs(false);
    assert.equal(characterPackVersion(slug), 14);
    assert.equal(dinoRunCharacterFiles(slug), null);
    tags['demian-negar-practice'] = artRevision;
    assert.equal(isNegarPractice(), true);
    assert.equal(characterRosterSlugs(false), legacyRoster);
    assert.equal(characterManifestEntry(slug).minimumGameplayVariant, 'runtime');
    assert.equal(motionCharacter(slug).packVersion, packVersion);
    assert.equal(characterAssetRelativePath(slug, 'runtime'), 'assets/characters/negar/negar-spritesheet-v16-runtime.webp');
    assert.equal(dinoRunCharacterFiles(slug).atlas, 'assets/characters/negar/dino-run-v16/atlas.json');

    tags['demian-arcade-api'] = 'https://example.test/api/v1/arcade';
    assert.equal(isNegarPractice(), false);
    assert.equal(characterPackVersion(slug), 14);
    assert.equal(dinoRunCharacterFiles(slug), null);
});

test('static export restricts Negar V16 profile and Runner assets to Practice', () => {
    const files = [
        NEGAR_PRACTICE.assetManifest, NEGAR_PRACTICE.selectionPortrait,
        ...Object.values(dinoRunCharacterFiles(slug, false, false, true)),
        'assets/characters/negar/negar-spritesheet-v16-desktop.webp',
    ];
    for (const asset of files) {
        const path = asset.slice('assets/'.length);
        assert.equal(assetDecision(path).keep, false, path);
        assert.equal(assetDecision(path, { negarPractice: true }).keep, true, path);
    }
    const legacy = 'characters/negar/negar-spritesheet-v14-runtime.webp';
    assert.match(retainedCharacterAssets(false, true)[legacy], /^[a-f0-9]{64}$/);
    assert.equal(assetDecision(legacy, { negarPractice: true, retained: true }).keep, true);
});
