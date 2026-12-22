import { classicSubjectArt, classicSubjectEnabled } from '../characters/ClassicSubject.js';
import { BOSS_ARENA_ID } from '../combat/CombatPreview.js';
import { optionalAssetPolicy } from '../characters/runtime/MobileNetworkPolicy.js';

/**
 * Only preload a sprite that is required before a game's first playable frame.
 * The same CharacterVisualService single-flight cache is used by real launches.
 * No NPCs, score APIs, save-state or world tiles are prefetched.
 */
export function criticalSpriteSlug(gameId, visuals) {
    if (!visuals) return null;
    return ['open-world', 'dino-run', 'after-hours', 'cafe-rush'].includes(gameId)
        ? visuals.activeSlug ?? null : null;
}

export function criticalSpriteVariant(gameId, visuals) {
    if (gameId === 'dino-run') return 'lite';
    return visuals?.openingVariant?.() ?? 'lite';
}

export function prewarmCriticalGameSprite(gameId, visuals, { networkPolicy = optionalAssetPolicy } = {}) {
    if (!visuals?.loadPack || networkPolicy()?.reason !== 'normal') return Promise.resolve(false);
    const slug = criticalSpriteSlug(gameId, visuals);
    if (!slug) return Promise.resolve(false);
    const variant = criticalSpriteVariant(gameId, visuals);
    // A failed background warmup must never change normal game startup.
    return Promise.resolve()
        .then(() => visuals.loadPack(slug, variant, {
            background: true, speculative: true, sideView: gameId === 'dino-run',
        }))
        .then(() => true, () => false);
}

export function openingArenaArt(gameId, slug, signal) {
    if (gameId !== BOSS_ARENA_ID || !classicSubjectEnabled(slug)) return null;
    return classicSubjectArt(slug, { signal }).catch(() => null);
}
