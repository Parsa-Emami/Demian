import { BUILTIN_CHARACTER_SLUGS } from '../game/characters/CharacterVisualContract.js';

export function syncLook(slug) {
    if (!BUILTIN_CHARACTER_SLUGS.includes(slug) || typeof document === 'undefined') return;
    const root = document.documentElement;
    if (root?.dataset) root.dataset.look = root.dataset.lookReady = slug;
    if (!globalThis.location?.href) return;
    const url = new URL(location.href);
    if (url.searchParams.has('look') && url.searchParams.get('look') !== slug) {
        url.searchParams.set('look', slug);
        history.replaceState(history.state, '', url);
    }
}

export function restoreLook(visuals) {
    try {
        localStorage.removeItem('demian.practice.lobby.look');
        localStorage.removeItem('demian.practice.classic.look');
    } catch {}
    const requested = new URLSearchParams(globalThis.location?.search).get('look');
    if (BUILTIN_CHARACTER_SLUGS.includes(requested)) visuals.setActiveSlug(requested);
    syncLook(visuals.activeSlug);
}
