import assert from 'node:assert/strict';
import test from 'node:test';
import { assetDecision } from '../../tools/release_asset_policy.mjs';
import { characterAssetRelativePath, characterPackVersion, dinoRunCharacterFiles } from '../../resources/js/game/characters/CharacterVisualContract.js';
import {
    characterManifestEntry, characterRosterSlugs, PRODUCTION_CHARACTER_SLUGS,
} from '../../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { HANNANEH_PRACTICE, isHannanehPractice } from '../../resources/js/game/characters/manifests/HannanehPractice.js';

const { slug, after, packVersion, artRevision } = HANNANEH_PRACTICE;

test('Practice extends the roster directly beside Kiana and retains the production order', () => {
    const roster = characterRosterSlugs(true);
    assert.equal(roster[roster.indexOf(after) + 1], slug);
    assert.deepEqual(roster.filter(key => key !== slug), characterRosterSlugs(false));
    assert.ok(!PRODUCTION_CHARACTER_SLUGS.includes(slug));
    assert.equal(characterManifestEntry(slug, false), null);
    assert.equal(characterManifestEntry(slug, true).artRevision, artRevision);
    assert.equal(characterManifestEntry(slug, true).minimumGameplayVariant, 'runtime');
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
    assert.equal(isHannanehPractice(), true);
    assert.equal(characterAssetRelativePath(slug, 'runtime'),
        'assets/characters/hannaneh/hannaneh-spritesheet-v16-runtime.webp');
    tags['demian-arcade-api'] = 'https://example.test/api/v1/arcade';
    assert.equal(isHannanehPractice(), false);
    tags['demian-arcade-api'] = '';
    tags['demian-hannaneh-practice'] = 'old-revision';
    assert.equal(isHannanehPractice(), false);
    tags['demian-hannaneh-practice'] = artRevision;
    tags['demian-static-release'] = 'false';
    assert.equal(isHannanehPractice(), false);
});

test('Practice uses the dedicated runner and excludes its whole pack from other releases', () => {
    assert.equal(dinoRunCharacterFiles(slug, false, false), null);
    const files = Object.values(dinoRunCharacterFiles(slug, false, true));
    assert.deepEqual(files, [
        'assets/characters/hannaneh/dino-run-v16/atlas.json',
        'assets/characters/hannaneh/dino-run-v16/sprites.webp',
    ]);
    for (const asset of [...files, 'assets/characters/hannaneh/hannaneh-spritesheet-v16-mobile.webp',
        HANNANEH_PRACTICE.selectionPortrait, HANNANEH_PRACTICE.assetManifest]) {
        const path = asset.slice('assets/'.length);
        assert.equal(assetDecision(path).keep, false);
        assert.equal(assetDecision(path, { hannanehPractice: true }).keep, true);
    }
});
