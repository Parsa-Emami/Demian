import { runnerInputFromMask, runnerInputMask } from './RunnerReplay.js';
import { ULTIMATE_RULES as rules } from './RunnerUltimateRules.js';

const SCHEMA_VERSION = 2;
const FAST_FALL = 8;

export function ultimateInput(input, grounded, downGesture = false) {
    const down = Boolean(input.duck || input.slide || downGesture);
    return { jump: Boolean(input.jump), jumpHeld: Boolean(input.jumpHeld),
        duck: down && grounded, fastFall: down && !grounded };
}

export function validUltimateReplay(replay) {
    if (replay?.schemaVersion !== SCHEMA_VERSION || replay.rulesVersion !== rules.version
        || replay.tickRate !== rules.tickRate || !Number.isSafeInteger(replay.seed)
        || replay.seed < 0 || replay.seed > 0xffffffff || typeof replay.character !== 'string'
        || !Number.isInteger(replay.ticks) || replay.ticks < 1 || replay.ticks > rules.maxTicks
        || !Array.isArray(replay.transitions) || replay.transitions.length < 1
        || replay.transitions.length > rules.maxTransitions) return false;
    let tick = -1;
    let mask = -1;
    for (const entry of replay.transitions) {
        if (!entry || !Number.isInteger(entry.tick) || entry.tick <= tick || entry.tick >= replay.ticks
            || !Number.isInteger(entry.mask) || entry.mask < 0 || entry.mask > 15 || entry.mask === mask
            || (entry.mask & 12) === 12) return false;
        tick = entry.tick;
        mask = entry.mask;
    }
    return replay.transitions[0].tick === 0 && Boolean(replay.transitions[0].mask & 1);
}

export default class RunnerUltimateReplay {
    constructor(seed, character) {
        this.data = { schemaVersion: SCHEMA_VERSION, rulesVersion: rules.version, seed, character,
            tickRate: rules.tickRate, ticks: 0, transitions: [] };
        this.mask = -1;
        this.valid = true;
    }

    record(input) {
        const mask = runnerInputMask(input) | (input.fastFall ? FAST_FALL : 0);
        const { transitions, ticks } = this.data;
        if (!this.valid || ticks >= rules.maxTicks || (mask !== this.mask && transitions.length >= rules.maxTransitions)) {
            this.valid = false;
            return;
        }
        if (mask !== this.mask) transitions.push({ tick: ticks, mask });
        this.mask = mask;
        this.data.ticks++;
    }

    payload() {
        if (!this.valid || !validUltimateReplay(this.data)) return null;
        return { ...this.data, transitions: this.data.transitions.map(entry => ({ ...entry })) };
    }
}

export function playUltimateReplay(replay) {
    if (!validUltimateReplay(replay)) return null;
    const transitions = replay.transitions.map(({ tick, mask }) => ({ tick, mask }));
    let index = 0;
    let mask = 0;
    return {
        ticks: replay.ticks,
        inputAt(tick) {
            while (index < transitions.length && transitions[index].tick <= tick) mask = transitions[index++].mask;
            return { ...runnerInputFromMask(mask), fastFall: Boolean(mask & FAST_FALL) };
        },
    };
}
