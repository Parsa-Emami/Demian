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
    digest: 'ea11fe57f97de7e65991945c031368f9d2af98075e2e2f715b6de84510dd0dd3',
});

export function combatReferencePaths(profiles) {
    return [ROSTER_FILES.manifest, ROSTER_FILES.page, ...new Set(COMBAT_REFERENCE_CHARACTERS.flatMap(character => profiles.flatMap(profile => {
        const { manifest, atlas, pages } = combatReferenceFiles(character, profile);
        const jump = directionalJumpFiles(character, profile);
        return [manifest, atlas, ...Object.values(pages), jump.manifest, jump.atlas, ...Object.values(jump.pages)];
    })))];
}
