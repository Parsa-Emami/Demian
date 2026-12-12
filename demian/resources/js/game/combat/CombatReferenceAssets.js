export const COMBAT_REFERENCE_ROOT = 'assets/combat/references/v16c-1/';
export const COMBAT_DIRECTIONAL_JUMP_ROOT = 'assets/combat/directional-jump-v1/';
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

export function directionalJumpFiles(character, profile) {
    const root = COMBAT_DIRECTIONAL_JUMP_ROOT + character + '/';
    return {
        manifest: root + 'manifest.json',
        atlas: root + profile + '.json',
        pages: Object.fromEntries(COMBAT_REFERENCE_DIRECTIONS.map(direction => [
            direction, root + profile + '-' + direction + '.webp',
        ])),
    };
}

export const ROSTER_FILES = Object.freeze({
    manifest: 'assets/combat/roster-v1/rigs.json',
    page: 'assets/combat/roster-v1/layers.webp',
    digest: 'b063f33f887a550e55981753176a7b2303cfe0c2217956a79c79798e7afe6b50',
});

export function combatReferencePaths(profiles) {
    return [ROSTER_FILES.manifest, ROSTER_FILES.page, ...new Set(COMBAT_REFERENCE_CHARACTERS.flatMap(character => profiles.flatMap(profile => {
        const { manifest, atlas, pages } = combatReferenceFiles(character, profile);
        const jump = directionalJumpFiles(character, profile);
        return [manifest, atlas, ...Object.values(pages), jump.manifest, jump.atlas, ...Object.values(jump.pages)];
    })))];
}
