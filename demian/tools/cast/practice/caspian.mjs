import { actor } from './session.mjs';
import CaspianRenderer from '../../../resources/js/game/games/dino-run/CaspianRenderer.js';

export * from '../../../resources/js/game/games/dino-run/CaspianRenderer.js';
export default class PracticeScene extends CaspianRenderer {
    async select(avatar) {
        await super.select(avatar);
        if (this.active?.avatar===avatar && (actor || avatar.slug==='hannaneh')) this.active.indices.clear();
    }
}
