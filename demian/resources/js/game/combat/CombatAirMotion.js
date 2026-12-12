import { INPUT, PLAYER } from './CombatRules.js';

export const JUMP_VARIANTS = Object.freeze(['vertical', 'forward', 'backward']);
export const JUMP_PHASE_FRAMES = Object.freeze([5, 2, 5]);
export const JUMP_PHASE_TICKS = Object.freeze([13, 6, 13]);
export const JUMP_FRAME_DURATIONS = Object.freeze(JUMP_PHASE_FRAMES.flatMap((count, phase) =>
    Array.from({ length: count }, (_, index) => (
        Math.floor((index + 1) * JUMP_PHASE_TICKS[phase] / count) -
        Math.floor(index * JUMP_PHASE_TICKS[phase] / count)
    ))));
export const JUMP_AIR_TICKS = JUMP_PHASE_TICKS.reduce((a, b) => a + b, 0);
const directionOf = value => value < 0 ? -1 : 1;
const horizontal = mask => Number(Boolean(mask & INPUT.right)) - Number(Boolean(mask & INPUT.left));
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

export default class CombatAirMotion {
    constructor() { this.reset(); }

    reset() {
        this.facing = null;
        this.flight = null;
    }

    sync(model, events = [], command = 0) {
        const { player } = model;
        const travel = horizontal(command);
        const airborne = player.y > 0 || player.vy > 0;
        const takeoff = events.some(event => event.type === 'jump');
        if (!airborne) this.flight = null;
        else if (takeoff || !this.flight) {
            const facing = this.facing ?? directionOf(player.facing);
            this.flight = { facing, variant: travel === 0 ? 'vertical' : travel === facing ? 'forward' : 'backward' };
        } else if (travel) {
            this.flight.variant = travel === this.flight.facing ? 'forward' : 'backward';
        }
        this.facing = directionOf(player.facing);
        if (!this.flight) return null;
        const age = clamp(PLAYER.jumpSpeed - PLAYER.gravity - player.vy, 0, JUMP_AIR_TICKS - 1);
        const phase = age < JUMP_PHASE_TICKS[0] ? 'ascent'
            : age < JUMP_PHASE_TICKS[0] + JUMP_PHASE_TICKS[1] ? 'apex' : 'descent';
        return { ...this.flight, age, phase };
    }
}
