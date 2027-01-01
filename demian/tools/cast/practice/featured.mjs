import { subjects } from '../released-subjects.mjs';
export { paintContour } from './contours.mjs';
export { drawClassicRunner, drawActorFrame, clearHeliaMaterials } from './runner.mjs';
export { bindClassicCombatArt, drawClassicCombatFrame } from './combat.mjs';
export { runnerPatch } from './ground.mjs';
export { runnerContact } from './contact.mjs';
export { drawHeliaRabbit } from './companion.mjs';

export const character = subjects.find(row => row.slug === 'arsal');

import { bindPlayerPortrait as bind } from '../../../resources/js/ui/PlayerPortrait.js';
import { mark } from '../../../resources/js/game/characters/FeaturedLook.js';

export function bindPlayerPortrait(hud, slug) {
    if (slug !== 'helia') return bind(hud, slug);
    bind(hud, character.slug);
    hud.querySelector('[data-player-portrait]').alt = character.name;
    mark('portrait', character.slug, 's');
    return character.name;
}
