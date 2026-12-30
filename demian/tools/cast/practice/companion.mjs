import { actor } from './session.mjs';
import { drawHeliaRabbit as original } from '../../../resources/js/game/characters/HeliaRabbit.js';

export * from '../../../resources/js/game/characters/HeliaRabbit.js';
export function drawHeliaRabbit(...args) {
    if (!actor) return original(...args);
}
