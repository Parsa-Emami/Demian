import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { PRACTICE_CHARACTERS } from '../../resources/js/game/characters/manifests/PracticeCharacterRoster.js';
import { practiceReleaseManifest, RELEASE_SPRITE_VARIANTS } from '../../tools/release_asset_policy.mjs';

for (const candidate of PRACTICE_CHARACTERS) {
    const source = JSON.parse(readFileSync(new URL('../../public/' + candidate.assetManifest, import.meta.url)));
    test('CQA-02 exports exactly the shipped atlas targets for ' + candidate.slug, () => {
        const original = structuredClone(source);
        const manifest = practiceReleaseManifest(source);
        assert.deepEqual(source, original);
        assert.ok(source.runtime.atlas_targets.desktop);
        assert.equal(manifest.runtime.atlas_targets.desktop, undefined);
        assert.deepEqual(Object.keys(manifest.runtime.atlas_targets).sort(), [...RELEASE_SPRITE_VARIANTS].sort());
        assert.deepEqual(manifest.runtime.runner, source.runtime.runner);
        assert.deepEqual(manifest.activation, { enabled: false, scope: 'unranked-static-practice' });
        assert.ok(manifest.runtime.atlas_targets.detail);
    });

    test('CQA-02 rejects a missing, cross-wired or stale target for ' + candidate.slug, () => {
        const broken = structuredClone(source);
        delete broken.runtime.atlas_targets.detail;
        assert.throws(() => practiceReleaseManifest(broken), /detail/);
        const crossed = structuredClone(source);
        crossed.runtime.atlas_targets.runtime.image = crossed.runtime.atlas_targets.mobile.image;
        assert.throws(() => practiceReleaseManifest(crossed), /runtime/);
        const stale = structuredClone(source);
        stale.runtime.runner.atlas = '../dino-run-v15/atlas.json';
        assert.throws(() => practiceReleaseManifest(stale), /runner/);
    });
}
