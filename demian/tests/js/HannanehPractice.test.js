import assert from 'node:assert/strict';
import test from 'node:test';
import { assetDecision } from '../../tools/release_asset_policy.mjs';
import { characterAssetRelativePath, characterPackVersion, dinoRunCharacterFiles } from '../../resources/js/game/characters/CharacterVisualContract.js';
import {
    characterManifestEntry, characterRosterSlugs, PRODUCTION_CHARACTER_SLUGS,
} from '../../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { PRACTICE_CHARACTERS, enabledPracticeCharacters } from '../../resources/js/game/characters/manifests/PracticeCharacterRoster.js';

const [hannaneh] = PRACTICE_CHARACTERS;
const { slug, packVersion, artRevision } = hannaneh;

test('Practice has exactly one additional slot and ignores injected or duplicate identities', () => {
    assert.deepEqual(PRODUCTION_CHARACTER_SLUGS, ['helia']);
    assert.deepEqual(PRACTICE_CHARACTERS.map(row => row.slug), ['hannaneh']);
    assert.deepEqual(characterRosterSlugs(true), ['helia', 'hannaneh']);
    const injected = [{ slug: 'unknown', after: 'helia' }, hannaneh, hannaneh];
    assert.deepEqual(characterRosterSlugs(injected), ['helia', 'hannaneh']);
    assert.equal(characterManifestEntry('unknown', injected), null);
    assert.ok(!PRODUCTION_CHARACTER_SLUGS.includes(slug));
    assert.equal(characterManifestEntry(slug, false), null);
    assert.equal(characterManifestEntry(slug, true).artRevision, artRevision);
    assert.equal(characterManifestEntry(slug, true).minimumGameplayVariant, undefined);
    assert.equal(characterPackVersion(slug, false, true), packVersion);
});

test('Only unranked static pages activate the matching Practice character revision', t => {
    const tags = { 'demian-hannaneh-practice': artRevision, 'demian-static-release': 'true', 'demian-arcade-api': '' };
    const previous = globalThis.document;
    globalThis.document = { querySelector: selector => ({ content: tags[selector.split('"')[1]] }) };
    t.after(() => {
        if (previous === undefined) delete globalThis.document;
        else globalThis.document = previous;
    });
    assert.deepEqual(enabledPracticeCharacters(), [hannaneh]);
    assert.equal(characterAssetRelativePath(slug, 'runtime'),
        'assets/characters/hannaneh/hannaneh-spritesheet-v16-runtime.webp');
    tags['demian-arcade-api'] = 'https://example.test/api/v1/arcade';
    assert.deepEqual(enabledPracticeCharacters(), []);
    tags['demian-arcade-api'] = '';
    tags['demian-hannaneh-practice'] = 'old-revision';
    assert.deepEqual(enabledPracticeCharacters(), []);
    tags['demian-hannaneh-practice'] = artRevision;
    tags['demian-static-release'] = 'false';
    assert.deepEqual(enabledPracticeCharacters(), []);
});

test('Practice uses the dedicated runner and excludes its whole pack from other releases', () => {
    assert.equal(dinoRunCharacterFiles(slug, false, false), null);
    const files = Object.values(dinoRunCharacterFiles(slug, false, true));
    assert.deepEqual(files, [
        'assets/characters/hannaneh/dino-run-v16/atlas.json',
        'assets/characters/hannaneh/dino-run-v16/sprites.webp',
    ]);
    for (const asset of [...files,
        'assets/characters/hannaneh/hannaneh-spritesheet-v16-mobile.webp',
        hannaneh.selectionPortrait, hannaneh.assetManifest]) {
        const path = asset.slice('assets/'.length);
        assert.equal(assetDecision(path).keep, false);
        assert.equal(assetDecision(path, { practiceRoster: true }).keep, true);
    }
});
