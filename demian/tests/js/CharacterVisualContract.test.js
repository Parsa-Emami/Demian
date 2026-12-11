import assert from 'node:assert/strict';
import test from 'node:test';
import {
    BUILTIN_CHARACTER_SLUGS,
    CHARACTER_PACK_VERSION,
    builtinCharacterAssetPair,
    characterFrameWorldSize,
    characterPackVersion,
    characterReferenceBodyHeightRatio,
    isRemovedCombatAnimation,
    sanitizeCharacterAnimation,
} from '../../resources/js/game/characters/CharacterVisualContract.js';

test('canonical packs resolve the active version for every Demian roster member', () => {
    assert.equal(CHARACTER_PACK_VERSION, 6);
    ['attack', 'combo', 'uppercut', 'cast', 'charge', 'hurt', 'hit'].forEach((name) => {
        assert.equal(isRemovedCombatAnimation(name), true);
        assert.equal(sanitizeCharacterAnimation(name), 'idle');
    });

    assert.deepEqual(BUILTIN_CHARACTER_SLUGS, ['darya', 'tiam', 'helia', 'setayesh', 'uzudi', 'elaheh', 'marjan', 'mohana', 'zohre', 'kiana', 'amirreza', 'hanna', 'ainaz', 'arsal', 'sadro', 'mojtaba', 'mobina', 'negar', 'dandelox', 'iman', 'amin', 'hossein', 'yalda', 'mori']);
    const versions = { arsal: 15, darya: 15, uzudi: 15, helia: 16, zohre: 16, negar: 16 };
    for (const slug of BUILTIN_CHARACTER_SLUGS) {
        const version = versions[slug] ?? 14;
        assert.equal(characterPackVersion(slug), version);
        const pair = builtinCharacterAssetPair(slug, 'mobile', 'https://example.test/game/');
        assert.ok(pair.spriteUrl.endsWith(`${slug}-spritesheet-v${version}-mobile.${slug === 'negar' ? 'webp' : 'png'}`));
        assert.ok(pair.atlasUrl.endsWith(`${slug}-atlas-v${version}-mobile.json`));
    }
});

test('canonical body footprint compensates source-art occupancy instead of scaling characters arbitrarily', () => {
    const metrics = characterFrameWorldSize({
        render: {
            referenceBodyWidthRatio: 0.5,
            referenceBodyHeightRatio: 0.75,
        },
    });

    assert.equal(metrics.bodyWidth, 2.5);
    assert.equal(metrics.bodyHeight, 3.75);
    assert.equal(metrics.frameWidth, 5);
    assert.equal(metrics.frameHeight, 5);
});

test('active roster art uses measured standing height for both world and side view', () => {
    for (const slug of BUILTIN_CHARACTER_SLUGS) {
        const atlas = { meta: { slug, version: characterPackVersion(slug) } };
        const ratio = characterReferenceBodyHeightRatio(atlas);
        const sideRatio = characterReferenceBodyHeightRatio(atlas, { sideView: true });
        assert.ok(ratio > .65 && ratio < .78, slug);
        assert.ok(sideRatio > .65 && sideRatio < .78, slug);
        assert.ok(Math.abs(characterFrameWorldSize(atlas).frameHeight * ratio - 3.75) < 1e-9, slug);
    }
    assert.equal(characterReferenceBodyHeightRatio({
        meta: { slug: 'darya', version: 14 }, render: { referenceBodyHeightRatio: .73 },
    }), .73);
});

test('contracted human art has exactly one renderer scale across quality and view changes', async () => {
    const { default: contract } = await import('../../resources/game/playable-human-animation-v1.json', { with: { type: 'json' } });
    const { assertPlayableHumanAtlas } = await import('../../resources/js/game/characters/CharacterVisualContract.js');
    const { geometry } = contract;
    const { profileCells, sharedLocomotion, ...fields } = geometry;
    const artRevision = '16.6-final';
    const registration = { animationContract: contract.id, artRevision };
    for (const [variant, cell] of Object.entries(profileCells)) {
        const atlas = {
            ...structuredClone(fields),
            motion: structuredClone({ ...fields.motion, ...sharedLocomotion }),
            meta: { slug: 'helia', version: 16, variant, artRevision, animationContract: contract.id,
                imageRevision: 'a'.repeat(64), frameSize: { w: cell, h: cell } },
        };
        assert.doesNotThrow(() => assertPlayableHumanAtlas(atlas, 'helia', variant, registration));
        const metrics = characterFrameWorldSize(atlas, { worldWidth: 4, worldHeight: 7 });
        assert.equal(metrics.frameWidth, geometry.display.worldHeight / geometry.render.referenceBodyHeightRatio);
        assert.equal(metrics.frameHeight, metrics.frameWidth);
        assert.equal(metrics.bodyWidth, metrics.frameWidth * geometry.render.referenceBodyWidthRatio);
        assert.equal(characterReferenceBodyHeightRatio(atlas, { sideView: variant === 'runner' }), .7);

        for (const [section, key, invalid] of [
            ['pivot', 'y', .9], ['display', 'worldWidth', 4], ['motion', 'diagonalScale', 1.05],
            ['motion', 'locomotionProfile', { ...sharedLocomotion.locomotionProfile, maxStrideHz: 1.7 }],
            ['render', 'referenceBodyHeightRatio', .74], ['render', 'lockBodyScale', false],
            ['meta', 'artRevision', '16.6'], ['meta', 'animationContract', undefined],
        ]) {
            const bad = { ...atlas, [section]: { ...atlas[section], [key]: invalid } };
            assert.throws(() => assertPlayableHumanAtlas(bad, 'helia', variant, registration), { code: 'ASSET_INTEGRITY' });
        }
    }
});
