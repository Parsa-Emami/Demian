import { LEAD, RELEASE_CAST } from '../ReleaseCast.js';
import { MOTION_CHARACTERS } from '../motion/MasterMotionLibrary.js';
import playableHumanAnimation from '../../../../game/playable-human-animation-v1.json' with { type: 'json' };
import { practiceCharactersFor } from './PracticeCharacterRoster.js';
/**
 * Character Core V4 — manifest-driven roster registry.
 *
 * This module is the runtime counterpart of
 * `public/assets/characters/character-manifest-v4.json`. Per the Demian
 * Full Game Rebuild Master Pack's non-negotiable directive:
 *
 *   - Every character has a `production_status` of either
 *     `gold_standard_production` for the shipped characters.
 *   - The active/default character resolution, roster ordering, and any
 *     "new character onboarding" flow should read from this registry
 *     rather than from ad hoc hardcoded arrays.
 *
 * The active roster is generated from MOTION_CHARACTERS; never duplicate a
 * manually maintained list here. An installed pack is not a substitute for
 * independent production-art acceptance (see TD-ART-001).
 */

const MANIFEST_URL_PATH = 'assets/characters/character-manifest-v4.json';
const FETCH_TIMEOUT_MS = 5000;
export const HELIA_FINAL_PREVIEW = '16.6-final-rc1';
export const HELIA_RIG_PREVIEW = '16.7';
export const HELIA_RESTORED_PREVIEW = '16.8';
export const HELIA_DIRECTIONAL_PREVIEW = '16.9';
export const HELIA_STRIDE_PREVIEW = '16.10';
export const HELIA_TRAVEL_PREVIEW = '16.11';
export const HELIA_SHEET_PREVIEW = '16.12';
export const HELIA_WEIGHTED_PREVIEW = '16.13';
export const HELIA_ARENA_PREVIEW = '16.14';
export const HELIA_1615_PREVIEW = '16.15';
export const HELIA_1616_PREVIEW = '16.16';
export const HELIA_1617_PREVIEW = '16.17';
export const HELIA_GOLDEN_PREVIEW = '16.18';

export function heliaProfileRevision(revision, variant) {
    return variant === 'runner' && [HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(revision) ? HELIA_DIRECTIONAL_PREVIEW : revision;
}

export function isHeliaFinalPreview() {
    return globalThis.document?.querySelector?.('meta[name="demian-helia-preview"]')?.content === HELIA_FINAL_PREVIEW;
}

/**
 * Embedded snapshot of character-manifest-v4.json, kept in sync manually.
 * This exists so every synchronous call site in the current codebase
 * (built before this registry existed) keeps working without needing an
 * async refactor. Call `loadRosterManifest()` when you want the live,
 * server-fetched copy instead (e.g. in an admin/studio tool).
 */
const EMBEDDED_ROSTER_SNAPSHOT = Object.freeze({
    manifestVersion: 'v4',
    productionCharacter: LEAD,
    characters: Object.freeze(MOTION_CHARACTERS.filter(entry => RELEASE_CAST.includes(entry.slug)).map(entry => Object.freeze({
        slug: entry.slug, displayName: entry.displayName,
        productionStatus: 'gold_standard_production', isDefaultActive: entry.defaultActive,
        packVersion: entry.packVersion, motionFamily: entry.family,
        ...(entry.assetManifest ? { assetManifest: entry.assetManifest } : {}),
        ...(entry.spriteFormat ? { spriteFormat: entry.spriteFormat } : {}),
        ...(entry.minimumGameplayVariant ? { minimumGameplayVariant: entry.minimumGameplayVariant } : {}),
        ...(entry.selectionPortrait ? { selectionPortrait: entry.selectionPortrait } : {}),
        ...(entry.animationContract ? { animationContract: entry.animationContract, artRevision: entry.artRevision } : {}),
        locomotionStyle: entry.accessories.some(item => item.kind === 'wings') ? 'wing-assisted' : 'ground-runner',
    }))),
});

export const PRODUCTION_STATUS = Object.freeze({
    GOLD_STANDARD: 'gold_standard_production',
    LEGACY_PENDING: 'legacy_pending_reference_rebuild',
});

function slugsWithStatus(status) {
    return Object.freeze(
        EMBEDDED_ROSTER_SNAPSHOT.characters
            .filter((entry) => entry.productionStatus === status)
            .map((entry) => entry.slug)
    );
}

/** Reference-driven characters with installed production assets. */
export const PRODUCTION_CHARACTER_SLUGS = slugsWithStatus(PRODUCTION_STATUS.GOLD_STANDARD);

/** Reserved for future manifests; no legacy characters are playable. */
export const LEGACY_CHARACTER_SLUGS = slugsWithStatus(PRODUCTION_STATUS.LEGACY_PENDING);

/** All builtin character slugs known to the manifest, production first. */
const PRODUCTION_ROSTER = Object.freeze([
    ...PRODUCTION_CHARACTER_SLUGS,
    ...LEGACY_CHARACTER_SLUGS,
]);

export function characterRosterSlugs(practiceRoster) {
    const candidates = practiceCharactersFor(practiceRoster);
    if (!candidates.length) return PRODUCTION_ROSTER;
    const roster = [...PRODUCTION_ROSTER];
    for (const { slug, after, releaseAfter } of candidates) {
        if (!after && roster.includes(slug)) continue;
        const position = roster.indexOf(roster.includes(after) ? after : releaseAfter);
        if (position < 0 || roster.includes(slug)) throw new Error(`Invalid Practice roster position: ${slug}`);
        roster.splice(position + 1, 0, slug);
    }
    return Object.freeze(roster);
}

export const ALL_MANIFEST_SLUGS = characterRosterSlugs();
export const BUILTIN_CHARACTER_LABELS = Object.freeze(Object.fromEntries(
    ALL_MANIFEST_SLUGS.map(slug => [slug, characterManifestEntry(slug).displayName])
));

/** The slug that should be treated as the default/active character absent any other signal. */
export const DEFAULT_ACTIVE_SLUG = EMBEDDED_ROSTER_SNAPSHOT.characters.find((c) => c.isDefaultActive)?.slug
    ?? PRODUCTION_CHARACTER_SLUGS[0]
    ?? LEAD;

export function characterManifestEntry(slug, practiceRoster) {
    const normalized = String(slug ?? '').trim().toLowerCase();
    const candidate = practiceCharactersFor(practiceRoster).find(character => character.slug === normalized);
    if (candidate) return candidate;
    const entry = EMBEDDED_ROSTER_SNAPSHOT.characters.find((character) => character.slug === normalized);
    if (normalized === 'helia') {
        const artRevision = globalThis.document?.querySelector?.('meta[name="demian-helia-preview"]')?.content;
        if ([HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(artRevision)) {
            return { ...entry, animationContract: playableHumanAnimation.id, artRevision };
        }
    }
    return entry ?? null;
}

export function characterProductionStatus(slug) {
    return characterManifestEntry(slug)?.productionStatus ?? PRODUCTION_STATUS.LEGACY_PENDING;
}

export function isProductionReady(slug) {
    return characterProductionStatus(slug) === PRODUCTION_STATUS.GOLD_STANDARD;
}

/**
 * Fetches the live `character-manifest-v4.json` from the server. Falls back
 * to the embedded snapshot (normalized into the same shape) on any error or
 * timeout, so callers never have to special-case failure.
 */
export async function loadRosterManifest(baseUrl = globalThis.document?.baseURI) {
    const url = baseUrl
        ? new URL(MANIFEST_URL_PATH, baseUrl).toString()
        : `/${MANIFEST_URL_PATH}`;

    const controller = new AbortController();
    const timeout = globalThis.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
        const response = await fetch(url, {
            credentials: 'same-origin',
            headers: { Accept: 'application/json' },
            signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Character manifest request failed (${response.status}).`);
        const json = await response.json();
        if (!Array.isArray(json?.characters)) throw new Error('Character manifest is missing "characters".');
        return { ...json, productionCharacter: LEAD, characters: json.characters.filter(entry => ALL_MANIFEST_SLUGS.includes(entry?.slug)) };
    } catch {
        if (!practiceCharactersFor().length) return EMBEDDED_ROSTER_SNAPSHOT;
        return { ...EMBEDDED_ROSTER_SNAPSHOT, characters: ALL_MANIFEST_SLUGS.map(slug => characterManifestEntry(slug)) };
    } finally {
        globalThis.clearTimeout(timeout);
    }
}
