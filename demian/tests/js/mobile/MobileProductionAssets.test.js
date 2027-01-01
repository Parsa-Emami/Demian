import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolve } from 'node:path';
import {
    assetDecision, shouldExportAsset, RELEASE_SPRITE_VARIANTS, RETAINED_HELIA_ASSETS,
} from '../../../tools/release_asset_policy.mjs';
import {
    BUILTIN_CHARACTER_SLUGS, characterPackVersion, dinoRunCharacterFiles,
} from '../../../resources/js/game/characters/CharacterVisualContract.js';
import { orderedSpriteVariants, characterRuntimeVariants } from '../../../resources/js/game/characters/runtime/CharacterRuntimePolicy.js';

describe('Mobile-02 production asset selection', () => {
    it('preserves every real preferred and fallback sprite variant for all installed characters', () => {
        const requested = new Set([
            ...orderedSpriteVariants('detail'), ...orderedSpriteVariants('runtime'), ...orderedSpriteVariants('lite'),
            ...Object.values(characterRuntimeVariants({ tier: 'high' })),
            ...Object.values(characterRuntimeVariants({ tier: 'balanced' })),
            ...Object.values(characterRuntimeVariants({ tier: 'performance' })),
            'mobile',
        ]);
        for (const variant of requested) {
            assert.ok(RELEASE_SPRITE_VARIANTS.includes(variant), 'missing runtime fallback ' + variant);
        }
        assert.equal(RELEASE_SPRITE_VARIANTS.includes('desktop'), false);
        for (const slug of BUILTIN_CHARACTER_SLUGS) {
            const version = characterPackVersion(slug);
            for (const variant of RELEASE_SPRITE_VARIANTS) {
                const path = 'characters/' + slug + '/';
                assert.equal(assetDecision(path + slug + '-atlas-v' + version + '-' + variant + '.json').keep, true);
                assert.equal(assetDecision(path + slug + '-spritesheet-v' + version + '-' + variant + '.png').keep, true);
            }
            assert.equal(assetDecision('characters/' + slug + '/' + slug + '-preview-v' + version + '.png').keep, true);
        }
    });

    it('ships only the selected classic lobby and active gameplay art', () => {
        const root = 'classic/helia/17.0/';
        const options = { starlight: true };
        for (const asset of ['portrait', 'nocturne']) assert.ok(assetDecision(root + asset + '.webp').keep);
        assert.ok(!assetDecision(root + 'turnaround.webp').keep);
        assert.ok(assetDecision(root + 'turnaround.webp', options).keep);
        for (const path of [root + 'unpublished.webp', 'classic/other/17.0/portrait.webp', 'classic/helia/16.9/portrait.webp']) {
            assert.ok(!assetDecision(path, options).keep);
        }
    });

    it('excludes historical, unused desktop and authoring sources without deleting live manifests', () => {
        const excluded = [
            'characters/helia/source-v14/master.png',
            'characters/helia/source-v12/master.png',
            'characters/helia/helia-spritesheet-v12-desktop.png',
            'characters/helia/helia-atlas-v13-mobile.json',
            'characters/helia/helia-spritesheet-v14-desktop.png',
            'characters/retired/retired-spritesheet-v14-runtime.png',
            'characters/_legacy_archive/retired/data.json',
            'environments/demian-fbx/cafe.glb',
            'characters/hannaneh/.private.png',
            'characters/hannaneh/file.tmp',
        ];
        for (const path of excluded) assert.equal(assetDecision(path).keep, false, 'must prune ' + path);
        assert.equal(assetDecision('characters/helia/manifests/character_manifest_v4.json').keep, true);
        assert.equal(assetDecision('characters/helia/helia-character.json').keep, true);
        assert.equal(assetDecision('characters/character-manifest-v4.json').keep, true);
        assert.equal(assetDecision('characters/master-motion-v1.json').keep, true);
        assert.equal(assetDecision('environments/demian-fbx/polished-v1/lod-1536/0-0.webp').keep, true);
        assert.equal(assetDecision('reference/cafe/reference.png').keep, true);
    });

    it('only ships registered Practice assets, including on upgrades', () => {
        for (const retained of [false, true]) {
            for (const asset of ['retired-atlas-v16-lite.json', 'manifests/character_manifest_v4.json', 'dino-run-v16/sprites.webp']) {
                assert.equal(assetDecision('characters/retired/' + asset, { practiceRoster: true, retained }).keep, false);
            }
            for (const file of Object.values(dinoRunCharacterFiles('hannaneh', false, true))) {
                const path = file.slice('assets/'.length);
                assert.equal(assetDecision(path, { retained }).keep, false);
                assert.equal(assetDecision(path, { practiceRoster: true, retained }).keep, true);
            }
        }
        assert.ok(Object.keys(RETAINED_HELIA_ASSETS).length > 0);
    });

    it('rejects path traversal and never exports outside the source root', () => {
        assert.equal(assetDecision('characters/../secrets.txt').keep, false);
        assert.equal(assetDecision('characters/./secrets.txt').keep, false);
        const source = resolve('/tmp/demian/assets');
        assert.throws(() => shouldExportAsset(source, resolve('/tmp/private.txt')), /escaped source root/);
        assert.equal(shouldExportAsset(source, source), true);
    });

    it('keeps the runner texture and atlas from the same active version as the character pack', () => {
        const version = characterPackVersion('helia');
        const other = version === 15 ? 16 : 15;
        const active = dinoRunCharacterFiles('helia');
        assert.deepEqual(active, {
            atlas: `assets/characters/helia/dino-run-v${version}/atlas.json`,
            sprite: `assets/characters/helia/dino-run-v${version}/sprites.webp`,
        });
        for (const file of Object.values(active)) {
            assert.equal(assetDecision(file.slice('assets/'.length)).keep, true);
        }
        const legacyPath = `characters/helia/dino-run-v${other}/atlas.json`;
        assert.equal(assetDecision(legacyPath).keep, false);
        assert.equal(assetDecision(legacyPath, { retained: true }).keep, version === 16);
        assert.equal(Object.keys(RETAINED_HELIA_ASSETS).length, version === 16 ? 14 : 0);
        assert.equal(assetDecision('characters/helia/manifests/character_manifest_v4-v16.json').keep, version === 16);
    });
});
