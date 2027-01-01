import { BUILTIN_CHARACTER_SLUGS } from '../../characters/CharacterVisualContract.js';
import { BUILTIN_CHARACTER_LABELS } from '../../characters/manifests/CharacterManifestRegistry.js';

export const ARCADE_CHARACTER_LABELS = BUILTIN_CHARACTER_LABELS;

export const ARCADE_CHARACTER_ROSTER = Object.freeze(
    BUILTIN_CHARACTER_SLUGS.map((slug) => Object.freeze({
        slug,
        label: ARCADE_CHARACTER_LABELS[slug] ?? slug.toUpperCase(),
        referenceCard: null,
    }))
);

export function arcadeCharacterLabel(slug) {
    return ARCADE_CHARACTER_LABELS[slug] ?? String(slug ?? '').toUpperCase();
}
