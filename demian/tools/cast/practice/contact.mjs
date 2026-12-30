import { actor } from './session.mjs';
import { runnerContact as original } from '../../../resources/js/game/games/dino-run/RunnerContact.js';

export * from '../../../resources/js/game/games/dino-run/RunnerContact.js';
export const runnerContact=(name,grounded)=>actor?0:original(name,grounded);
