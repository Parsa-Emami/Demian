import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
    assetDecision, shouldExportAsset, RELEASE_SPRITE_VARIANTS, RETAINED_HELIA_ASSETS, RETAINED_ZOHRE_ASSETS,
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
            'characters/darya/source-v14/master.png',
            'characters/darya/source-v12/master.png',
            'characters/darya/darya-spritesheet-v12-desktop.png',
            'characters/darya/darya-atlas-v13-mobile.json',
            'characters/darya/darya-spritesheet-v14-desktop.png',
            'characters/ronak/ronak-spritesheet-v14-runtime.png',
            'characters/_legacy_archive/parsa/data.json',
            'environments/demian-fbx/cafe.glb',
            'characters/negar/.private.png',
            'characters/negar/file.tmp',
        ];
        for (const path of excluded) assert.equal(assetDecision(path).keep, false, 'must prune ' + path);
        assert.equal(assetDecision('characters/darya/manifests/character_manifest_v4.json').keep, true);
        assert.equal(assetDecision('characters/darya/darya-character.json').keep, true);
        assert.equal(assetDecision('characters/character-manifest-v4.json').keep, true);
        assert.equal(assetDecision('characters/master-motion-v1.json').keep, true);
        assert.equal(assetDecision('environments/demian-fbx/polished-v1/lod-1536/0-0.webp').keep, true);
        assert.equal(assetDecision('reference/cafe/reference.png').keep, true);
    });

    it('keeps the canonical Zohre V16 pack active and retains the published V14 assets', () => {
        assert.equal(characterPackVersion('zohre'), 16);
        assert.equal(Object.keys(RETAINED_ZOHRE_ASSETS).length, 12);
        const oldAtlas = 'characters/zohre/zohre-atlas-v14-lite.json';
        assert.equal(assetDecision(oldAtlas).keep, false);
        assert.equal(assetDecision(oldAtlas, { retained: true }).keep, true);
        assert.deepEqual(dinoRunCharacterFiles('zohre'), {
            atlas: 'assets/characters/zohre/dino-run-v16/atlas.json',
            sprite: 'assets/characters/zohre/dino-run-v16/sprites.webp',
        });
        assert.equal(assetDecision('characters/zohre/manifests/character_manifest_v4-v16.json').keep, true);
        for (const name of ['candidate.json', 'runner/atlas.json', 'zohre-preview-v16.png']) {
            assert.equal(assetDecision('characters/zohre/candidate-v16/' + name).keep, false);
        }
        assert.equal(assetDecision('characters/zohre/source-v16/turn-and-profile.webp').keep, false);
        const validator = resolve(import.meta.dirname, '../../../tools/validate_zohre_v16.py');
        const checked = spawnSync(process.env.DEMIAN_PYTHON_BIN || 'python3', [validator], { encoding: 'utf8' });
        assert.equal(checked.status, 0, checked.stderr || checked.error?.message);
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
