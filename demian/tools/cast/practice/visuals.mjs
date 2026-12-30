import CharacterVisualService from '../../../resources/js/game/characters/runtime/CharacterVisualService.js';
import { rig, ready } from './session.mjs';

export default class PracticeVisuals extends CharacterVisualService {
    async createCanvasAvatar(...args) {
        await ready;
        return super.createCanvasAvatar(...args);
    }

    constructor(options) {
        super({...options,storage:null,initialSlug:rig});
    }
}
