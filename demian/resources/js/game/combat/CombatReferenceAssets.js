export const COMBAT_REFERENCE_ROOT = 'assets/combat/references/v16c-1/';
export const COMBAT_REFERENCE_CHARACTERS = Object.freeze(['darya', 'arsal']);
export const COMBAT_REFERENCE_PROFILES = Object.freeze(['lite', 'compact', 'runtime', 'mobile', 'desktop', 'detail']);
export const COMBAT_REFERENCE_DIRECTIONS = Object.freeze(['right', 'left']);

export function combatReferenceFiles(character, profile) {
    const root = COMBAT_REFERENCE_ROOT + character + '/';
    return {
        manifest: root + 'manifest.json',
        atlas: root + profile + '.json',
        pages: Object.fromEntries(COMBAT_REFERENCE_DIRECTIONS.map(direction => [
            direction, root + profile + '-' + direction + '.webp',
        ])),
    };
}

export function combatReferencePaths(profiles) {
    return [...new Set(COMBAT_REFERENCE_CHARACTERS.flatMap(character => profiles.flatMap(profile => {
        const { manifest, atlas, pages } = combatReferenceFiles(character, profile);
        return [manifest, atlas, ...Object.values(pages)];
    })))];
}
