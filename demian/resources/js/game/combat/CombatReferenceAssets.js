export const COMBAT_REFERENCE_ROOT = 'assets/combat/references/v16c-1/';
export const COMBAT_DIRECTIONAL_JUMP_ROOT = 'assets/combat/directional-jump-v1/';
export const COMBAT_REFERENCE_CHARACTERS = Object.freeze(['darya', 'arsal', 'helia']);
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
    manifest: 'assets/combat/roster-v2/rigs.json',
    page: 'assets/combat/roster-v2/layers.webp',
    digest: 'edc311ad816dcf8351dddb945c7c7990b1d3a938eec1c980be631003dc88ebf2',
});

export const runtimeCombatManifest = character => 'assets/combat/roster-v2/'+character+'.json';

export function combatReferencePaths(profiles) {
    return [ROSTER_FILES.manifest, ROSTER_FILES.page, ...new Set(COMBAT_REFERENCE_CHARACTERS.flatMap(character => profiles.flatMap(profile => {
        const { atlas, pages } = combatReferenceFiles(character, profile);
        const jump = directionalJumpFiles(character, profile);
        return [runtimeCombatManifest(character), atlas, ...Object.values(pages), jump.manifest, jump.atlas, ...Object.values(jump.pages)];
    })))];
}
