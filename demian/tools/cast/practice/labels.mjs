import { label } from './session.mjs';
import { BUILTIN_CHARACTER_LABELS as names, characterManifestEntry as original } from '../../../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
export * from '../../../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
export const BUILTIN_CHARACTER_LABELS=label?{...names,helia:label}:names;
export function characterManifestEntry(slug,roster) {
    const entry=original(slug,roster);
    return label && slug==='helia' && entry ? {...entry,displayName:label}:entry;
}
