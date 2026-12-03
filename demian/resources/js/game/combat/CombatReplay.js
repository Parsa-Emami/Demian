import CombatSimulation from './CombatSimulation.js';
import { COMBAT_RULES_VERSION, DIFFICULTIES, isCombatInput, MAX_COMBAT_TICKS } from './CombatRules.js';

export function recordCombatInput(runs, mask) {
    const previous = runs.at(-1);
    if (previous?.[1] === mask) previous[0]++;
    else runs.push([1, mask]);
}

export function parseCombatReplay(value) {
    if (!value || value.version !== COMBAT_RULES_VERSION) throw new Error('Unsupported combat rules');
    const { seed, difficulty, ticks, runs } = value;
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || !Object.hasOwn(DIFFICULTIES, difficulty)
        || !Number.isInteger(ticks) || ticks < 1 || ticks > MAX_COMBAT_TICKS
        || !Array.isArray(runs) || runs.length < 1 || runs.length > ticks) {
        throw new Error('Invalid combat replay metadata');
    }
    let duration = 0;
    let previousMask = -1;
    const commands = [];
    for (const run of runs) {
        if (!Array.isArray(run) || run.length !== 2) throw new Error('Invalid combat replay command');
        const [count, mask] = run;
        if (!Number.isInteger(count) || count < 1 || count > ticks - duration || !isCombatInput(mask)
            || mask === previousMask) throw new Error('Invalid combat replay command');
        commands.push([count, mask]);
        duration += count;
        previousMask = mask;
    }
    if (duration !== ticks) throw new Error('Combat replay duration mismatch');
    return { version: COMBAT_RULES_VERSION, seed, difficulty, ticks, runs: commands };
}

export function* replayCombatInputs(replay) {
    for (const [count, mask] of replay.runs) {
        for (let frame = 0; frame < count; frame++) yield mask;
    }
}

export function recomputeCombatResult(value) {
    const replay = parseCombatReplay(value);
    const simulation = new CombatSimulation(replay);
    for (const mask of replayCombatInputs(replay)) {
        if (simulation.status !== 'playing') throw new Error('Combat replay continues after result');
        simulation.step(mask);
    }
    if (simulation.status === 'playing') throw new Error('Combat replay ended before result');
    return simulation.result();
}
