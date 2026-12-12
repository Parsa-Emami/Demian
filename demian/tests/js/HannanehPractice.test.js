import assert from 'node:assert/strict';
import test from 'node:test';
import { assetDecision } from '../../tools/release_asset_policy.mjs';
import { characterAssetRelativePath, characterPackVersion, dinoRunCharacterFiles } from '../../resources/js/game/characters/CharacterVisualContract.js';
import {
    characterManifestEntry, characterRosterSlugs, PRODUCTION_CHARACTER_SLUGS,
} from '../../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { PRACTICE_CHARACTERS, enabledPracticeCharacters } from '../../resources/js/game/characters/manifests/PracticeCharacterRoster.js';

const [hannaneh, rez, zohre] = PRACTICE_CHARACTERS;
const { slug, after, packVersion, artRevision } = hannaneh;

test('Practice inserts Hannaneh after Kiana and Rez after Mojtaba', () => {
    const roster = characterRosterSlugs(true);
    assert.equal(roster[roster.indexOf(after) + 1], slug);
    assert.equal(roster[roster.indexOf('mojtaba') + 1], rez.slug);
    assert.deepEqual(roster.filter(key => key !== slug && key !== rez.slug), characterRosterSlugs(false));
    assert.equal(characterManifestEntry(rez.slug, false), null);
    assert.equal(characterManifestEntry(rez.slug, true).minimumGameplayVariant, 'runtime');
    assert.equal(characterPackVersion(rez.slug, false, true), 16);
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
    assert.deepEqual(enabledPracticeCharacters(), [hannaneh]);
    tags['demian-rez-practice'] = rez.artRevision;
    assert.deepEqual(enabledPracticeCharacters(), [hannaneh, rez]);
    assert.equal(characterAssetRelativePath(slug, 'runtime'),
        'assets/characters/hannaneh/hannaneh-spritesheet-v16-runtime.webp');
    tags['demian-arcade-api'] = 'https://example.test/api/v1/arcade';
    assert.deepEqual(enabledPracticeCharacters(), []);
    tags['demian-arcade-api'] = '';
    delete tags['demian-rez-practice'];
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
    assert.equal(dinoRunCharacterFiles(rez.slug, false, false), null);
    const rezRunner = Object.values(dinoRunCharacterFiles(rez.slug, false, true));
    assert.deepEqual(rezRunner, ['assets/characters/rez/dino-run-v16/atlas.json', 'assets/characters/rez/dino-run-v16/sprites.webp']);
    for (const asset of [...files, ...rezRunner, rez.selectionPortrait, rez.assetManifest,
        'assets/characters/hannaneh/hannaneh-spritesheet-v16-mobile.webp',
        hannaneh.selectionPortrait, hannaneh.assetManifest]) {
        const path = asset.slice('assets/'.length);
        assert.equal(assetDecision(path).keep, false);
        assert.equal(assetDecision(path, { practiceRoster: true }).keep, true);
    }
});

test('Zohre keeps one roster slot and isolated Practice and ranked art URLs', () => {
    const practice = characterRosterSlugs(true);
    const ranked = characterRosterSlugs(false);
    assert.equal(practice.filter(slug => slug === zohre.slug).length, 1);
    assert.deepEqual(practice.filter(slug => ![hannaneh.slug, rez.slug].includes(slug)), ranked);
    assert.equal(characterManifestEntry(zohre.slug, true).minimumGameplayVariant, 'runtime');
    assert.equal(characterManifestEntry(zohre.slug, false).artRevision, undefined);
    assert.equal(characterAssetRelativePath(zohre.slug, 'runtime', 'sprite', false, true),
        'assets/characters/zohre/practice-v16/zohre-spritesheet-v16-runtime.webp');
    assert.equal(characterAssetRelativePath(zohre.slug, 'runtime', 'atlas', false, false),
        'assets/characters/zohre/zohre-atlas-v16-runtime.json');
    assert.equal(dinoRunCharacterFiles(zohre.slug, false, false).atlas,
        'assets/characters/zohre/dino-run-v16/atlas.json');
    for (const asset of [...Object.values(dinoRunCharacterFiles(zohre.slug, false, true)),
        zohre.selectionPortrait, zohre.assetManifest]) {
        const path = asset.slice('assets/'.length);
        assert.equal(assetDecision(path).keep, false);
        assert.equal(assetDecision(path, { practiceRoster: true }).keep, true);
    }
    assert.equal(assetDecision('characters/zohre/zohre-atlas-v16-runtime.json').keep, true);
    assert.equal(assetDecision('characters/zohre/zohre-spritesheet-v16-runtime.png').keep, true);
    assert.equal(assetDecision('characters/zohre/zohre-spritesheet-v16-runtime.png', { practiceRoster: true }).keep, false);
    assert.equal(assetDecision('characters/zohre/zohre-spritesheet-v16-runtime.webp',
        { practiceRoster: true, retained: true }).reason, 'compatible-character-assets');
});
