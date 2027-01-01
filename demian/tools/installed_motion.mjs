import { MOTION_CHARACTERS } from '../resources/js/game/characters/motion/MasterMotionLibrary.js';
import { PRACTICE_CHARACTERS } from '../resources/js/game/characters/manifests/PracticeCharacterRoster.js';

export const installedMotion = [
    ...MOTION_CHARACTERS,
    ...PRACTICE_CHARACTERS.map(({ slug, displayName, family, packVersion, accessories, assetManifest,
        artRevision, spriteFormat, animationContract }) => ({
        slug, displayName, family, packVersion, accessories, assetManifest, artRevision, spriteFormat,
        animationContract, defaultActive: false, skin: slug,
        identityContract: assetManifest.replace(/[^/]+$/, `${slug}_identity_contract_v${packVersion}.json`),
    })),
];
