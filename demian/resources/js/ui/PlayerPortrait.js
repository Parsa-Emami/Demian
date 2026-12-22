import { BUILTIN_CHARACTER_LABELS } from '../game/characters/manifests/CharacterManifestRegistry.js';
import { selectionPortrait } from './HeliaSelectionPortrait.js';

export function bindPlayerPortrait(hud, slug) {
    const image = hud.querySelector('[data-player-portrait]');
    const name = BUILTIN_CHARACTER_LABELS[slug]?.split('/').at(-1)?.trim() ?? 'کاوشگر';
    if (image.dataset.playerPortrait === slug && !image.hidden) return name;
    image.dataset.playerPortrait = slug;
    image.alt = name;
    image.hidden = true;
    image.decoding = 'async';
    selectionPortrait(slug).then(url => {
        if (!url || !image.isConnected || image.dataset.playerPortrait !== slug) return;
        image.onerror = () => { image.hidden = true; };
        image.src = url;
        image.hidden = false;
    });
    return name;
}
