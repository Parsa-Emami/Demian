import {
    PRODUCTION_STATUS,
    PRODUCTION_CHARACTER_SLUGS,
    LEGACY_CHARACTER_SLUGS,
    DEFAULT_ACTIVE_SLUG,
    characterProductionStatus,
    isProductionReady,
    ALL_MANIFEST_SLUGS,
    characterManifestEntry,
} from './manifests/CharacterManifestRegistry.js';
import visualStandard from '../../../game/character-visual-standard-v2.json' with { type: 'json' };
import playableHumanAnimation from '../../../game/playable-human-animation-v1.json' with { type: 'json' };

// Character Core V4 re-exports. See manifests/CharacterManifestRegistry.js
// for the single source of truth this data comes from. Re-exported here so
// existing call sites can `import { ... } from './CharacterVisualContract.js'`
// without needing to know the manifest registry exists.
export {
    PRODUCTION_STATUS,
    PRODUCTION_CHARACTER_SLUGS,
    LEGACY_CHARACTER_SLUGS,
    DEFAULT_ACTIVE_SLUG,
    characterProductionStatus,
    isProductionReady,
};

export const CHARACTER_PACK_VERSION = 16;

export function characterPackVersion(slug, _preview = false, practiceRoster) {
    const normalizedSlug = String(slug ?? '').trim().toLowerCase();
    return characterManifestEntry(normalizedSlug, practiceRoster)?.packVersion ?? CHARACTER_PACK_VERSION;
}

// Only installed, validated packs are playable. Future slots are not roster entries.
export const BUILTIN_CHARACTER_SLUGS = ALL_MANIFEST_SLUGS;
// Retired save/API entries must never re-enter the playable roster.
export function isRetiredCharacter(slug) {
    return !BUILTIN_CHARACTER_SLUGS.includes(String(slug ?? '').trim().toLowerCase());
}
export const CHARACTER_SPRITE_VARIANTS = Object.freeze([
    'detail',
    'runtime',
    'lite',
    'desktop',
    'mobile',
    'compact',
]);

export const CHARACTER_CANONICAL_BODY = Object.freeze({
    worldWidth: visualStandard.atlas.worldSize,
    worldHeight: visualStandard.atlas.worldSize,
    minReferenceWidthRatio: 0.42,
    maxReferenceWidthRatio: 0.98,
    minReferenceHeightRatio: 0.62,
    maxReferenceHeightRatio: 0.98,
});

export const REMOVED_COMBAT_ANIMATIONS = Object.freeze([
    'attack',
    'combo',
    'uppercut',
    'cast',
    'charge',
    'hurt',
    'punch',
    'kick',
    'hit',
]);

const REMOVED_COMBAT_SET = new Set(REMOVED_COMBAT_ANIMATIONS);

export function isRemovedCombatAnimation(name) {
    return REMOVED_COMBAT_SET.has(String(name ?? '').toLowerCase());
}

export function sanitizeCharacterAnimation(name, fallback = 'idle') {
    const normalized = String(name ?? '').trim();
    return !normalized || isRemovedCombatAnimation(normalized) ? fallback : normalized;
}

export function normalizeSpriteVariant(variant = 'mobile') {
    return CHARACTER_SPRITE_VARIANTS.includes(variant) ? variant : 'mobile';
}

export function characterAssetDirectory(slug, practiceRoster) {
    const entry = characterManifestEntry(slug, practiceRoster);
    if (!entry) throw new RangeError('Unknown character pack');
    const pack = entry.packDirectory;
    return `assets/characters/${entry.slug}/${pack ? pack + '/' : ''}`;
}

export function characterAssetRelativePath(slug, variant = 'mobile', type = 'sprite',
    _preview = false, practiceRoster) {
    const normalizedSlug = String(slug ?? '').trim().toLowerCase();
    const normalizedVariant = normalizeSpriteVariant(variant);
    const packVersion = characterPackVersion(normalizedSlug, _preview, practiceRoster);
    const format = characterManifestEntry(normalizedSlug, practiceRoster)?.spriteFormat ?? 'png';
    const filename = type === 'atlas'
        ? `${normalizedSlug}-atlas-v${packVersion}-${normalizedVariant}.json`
        : `${normalizedSlug}-spritesheet-v${packVersion}-${normalizedVariant}.${format}`;

    return characterAssetDirectory(normalizedSlug, practiceRoster) + filename;
}

export function resolveCharacterAssetUrl(relativePath, baseUrl = globalThis.document?.baseURI) {
    if (!baseUrl) {
        return `/${String(relativePath).replace(/^\/+/, '')}`;
    }

    return new URL(String(relativePath).replace(/^\/+/, ''), baseUrl).toString();
}

export function builtinCharacterAssetPair(slug, variant = 'mobile', baseUrl = globalThis.document?.baseURI) {
    const normalizedVariant = normalizeSpriteVariant(variant);

    return Object.freeze({
        spriteUrl: resolveCharacterAssetUrl(
            characterAssetRelativePath(slug, normalizedVariant, 'sprite'),
            baseUrl
        ),
        atlasUrl: resolveCharacterAssetUrl(
            characterAssetRelativePath(slug, normalizedVariant, 'atlas'),
            baseUrl
        ),
        variant: normalizedVariant,
    });
}

export const DINO_RUN_CHARACTER_SLUGS = BUILTIN_CHARACTER_SLUGS;

export function dinoRunCharacterFiles(slug, _preview = false, practiceRoster) {
    if (!characterManifestEntry(slug, practiceRoster)) return null;
    const directory = characterAssetDirectory(slug, practiceRoster)
        + `dino-run-v${characterPackVersion(slug, _preview, practiceRoster)}`;
    return { atlas: directory + '/atlas.json', sprite: directory + '/sprites.webp' };
}

export function builtinCharacterPreviewUrl(slug, baseUrl = globalThis.document?.baseURI) {
    return resolveCharacterAssetUrl(characterAssetDirectory(slug)
        + `${slug}-preview-v${characterPackVersion(slug)}.png`, baseUrl);
}

/** Match a newly packed atlas to its exact image even when the PNG URL is cached. */
export function characterSpriteRevisionUrl(url, atlas) {
    const revision = atlas?.meta?.imageRevision;
    if (!/^[a-f0-9]{64}$/i.test(revision ?? '')) return url;
    const source = String(url), fragmentAt = source.indexOf('#');
    const fragment = fragmentAt < 0 ? '' : source.slice(fragmentAt);
    const resource = fragmentAt < 0 ? source : source.slice(0, fragmentAt);
    const queryAt = resource.indexOf('?');
    const path = queryAt < 0 ? resource : resource.slice(0, queryAt);
    const query = new URLSearchParams(queryAt < 0 ? '' : resource.slice(queryAt + 1));
    query.set('sprite_rev', revision);
    return `${path}?${query.toString()}${fragment}`;
}

function matchesContract(actual, expected) {
    if (expected === null || typeof expected !== 'object') return actual === expected;
    return actual != null && Object.keys(actual).length === Object.keys(expected).length
        && Object.entries(expected).every(([key, value]) => matchesContract(actual[key], value));
}

function clamp(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, number));
}

export function assertPlayableHumanAtlas(atlas, slug, variant, registration) {
    const expectedContract = registration?.animationContract;
    const declared = atlas?.meta?.animationContract;
    if (expectedContract === undefined && declared === undefined) return;
    const { id, geometry } = playableHumanAnimation;
    const cell = geometry.profileCells[variant];
    const required = { slug, variant, animationContract: id };
    const valid = (expectedContract === undefined
        || (expectedContract === id && atlas?.meta?.artRevision === registration.artRevision))
        && Number.isInteger(cell)
        && typeof atlas?.meta?.artRevision === 'string'
        && /^[a-f0-9]{64}$/.test(atlas?.meta?.imageRevision ?? '')
        && atlas.meta.frameSize?.w === cell && atlas.meta.frameSize?.h === cell
        && Object.entries(required).every(([key, value]) => atlas.meta[key] === value)
        && ['pivot', 'display', 'render', 'motion'].every(section =>
            Object.entries(geometry[section]).every(([key, value]) => matchesContract(atlas[section]?.[key], value)))
        && Object.entries(geometry.sharedLocomotion).every(([key, value]) => matchesContract(atlas.motion?.[key], value));
    if (valid) return;
    const error = new Error(`Invalid playable human atlas contract for ${slug}/${variant}.`);
    error.code = 'ASSET_INTEGRITY';
    throw error;
}

export function characterReferenceBodyHeightRatio(atlas, { sideView = false, fallback = 0.86 } = {}) {
    if (atlas?.meta?.animationContract === playableHumanAnimation.id) {
        return playableHumanAnimation.geometry.render.referenceBodyHeightRatio;
    }
    const { slug, version, variant } = atlas?.meta ?? {};
    const standing = Object.hasOwn(visualStandard.characters, slug)
        && version === characterPackVersion(slug)
        ? visualStandard.characters[slug] : undefined;
    const view = sideView ? 'sideView' : 'world';
    const render = atlas?.render ?? {};
    return clamp(
        standing?.standingHeightRatiosByVariant?.[variant]?.[view] ?? standing?.standingHeightRatios?.[view]
            ?? render.referenceBodyHeightRatio ?? render.normalizedBodyHeightRatio,
        CHARACTER_CANONICAL_BODY.minReferenceHeightRatio,
        CHARACTER_CANONICAL_BODY.maxReferenceHeightRatio,
        fallback
    );
}

export function characterFrameWorldSize(atlas, display = CHARACTER_CANONICAL_BODY) {
    if (atlas?.meta?.animationContract === playableHumanAnimation.id) {
        const { display: canonical, render } = playableHumanAnimation.geometry;
        const frameSize = canonical.worldHeight / render.referenceBodyHeightRatio;
        return Object.freeze({
            bodyWidth: frameSize * render.referenceBodyWidthRatio,
            bodyHeight: canonical.worldHeight,
            canonicalBodyWidth: canonical.worldWidth,
            referenceWidthRatio: render.referenceBodyWidthRatio,
            referenceHeightRatio: render.referenceBodyHeightRatio,
            frameWidth: frameSize,
            frameHeight: frameSize,
        });
    }
    const canonicalBodyWidth = Math.max(0.1, Number(display?.worldWidth) || CHARACTER_CANONICAL_BODY.worldWidth);
    const canonicalBodyHeight = Math.max(0.1, Number(display?.worldHeight) || CHARACTER_CANONICAL_BODY.worldHeight);

    const render = atlas?.render ?? {};
    const referenceWidthRatio = clamp(
        render.referenceBodyWidthRatio,
        CHARACTER_CANONICAL_BODY.minReferenceWidthRatio,
        CHARACTER_CANONICAL_BODY.maxReferenceWidthRatio,
        0.72
    );
    const referenceHeightRatio = characterReferenceBodyHeightRatio(atlas);

    // Sprite cells are square. Use one uniform world scale for X/Y so body and
    // facial proportions never get stretched merely to equalize character size.
    // V6 source art is pre-normalized and each atlas stores the measured visible
    // body-height ratio. Applying that ratio gives every character the exact same
    // perceived height while natural body width and facial proportions stay intact.
    const frameSize = canonicalBodyHeight / referenceHeightRatio;
    const bodyWidth = frameSize * referenceWidthRatio;

    return Object.freeze({
        bodyWidth,
        bodyHeight: canonicalBodyHeight,
        canonicalBodyWidth,
        referenceWidthRatio,
        referenceHeightRatio,
        frameWidth: frameSize,
        frameHeight: frameSize,
    });
}
