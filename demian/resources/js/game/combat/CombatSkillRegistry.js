import advancedManifest from '../../../game/combat/skills-v2.json' with { type: 'json' };
import {
    ARENA, COMBAT_MOVES, COMBAT_RULES_VERSION, COMBAT_TICK_RATE, INPUT, LEGACY_COMBAT_RULES_VERSION,
    HELIA_RULES_VERSION, MAX_ENERGY, MAX_POSTURE, MAX_STAMINA, MOONSTEP,
} from './CombatRules.js';
import { frameDurations } from './CombatReferenceContract.js';

const SKILL_FRAMES = Object.freeze({ charged: 16, special: 20, ultimate: 24 });
const ADVANCED_ACTIONS = Object.freeze(['charged', 'special', 'ultimate']);
const empty = Object.freeze({});

export function moveTicks(move) {
    return move.windup + move.active + move.recovery;
}

function between(value, minimum, maximum) {
    return Number.isInteger(value) && value >= minimum && value <= maximum;
}

function requireSkill(valid, reason) {
    if (!valid) throw new RangeError('Invalid combat skill manifest: ' + reason);
}

function phaseFrames({ windup, active, recovery, animation }) {
    const ticks = [windup, active, recovery];
    return animation.phaseFrames.every((count, phase) => between(count, 1, ticks[phase]));
}

export function compileAdvancedCombatSkills(manifest) {
    requireSkill(manifest?.schema === 1 && manifest.rulesVersion === COMBAT_RULES_VERSION
        && manifest.baseRulesVersion === LEGACY_COMBAT_RULES_VERSION
        && manifest.tickRate === COMBAT_TICK_RATE, 'version or tick rate');

    const effects = Object.fromEntries(Object.entries(manifest.effects ?? {}).map(([id, effect]) => {
        requireSkill(/^[a-z][a-z-]+$/.test(id) && ['player', 'boss'].includes(effect?.target)
            && between(effect.durationTicks, 1, COMBAT_TICK_RATE * 10), id);
        const { target, durationTicks, additionalDamagePercent, additionalStamina, blocksStaminaRecovery } = effect;
        const changes = [
            additionalDamagePercent !== undefined && target === 'boss' && between(additionalDamagePercent, 1, 100),
            additionalStamina !== undefined && target === 'player' && between(additionalStamina, 1, 4),
            blocksStaminaRecovery === true && target === 'player',
        ];
        requireSkill(changes.filter(Boolean).length === 1 && Object.keys(effect).length === 3, id + ' modifier');
        return [id, Object.freeze({ id, ...effect, target, durationTicks })];
    }));
    const { charge, guardBreakEffect } = manifest;
    requireSkill(Object.hasOwn(effects, guardBreakEffect) && effects[guardBreakEffect].blocksStaminaRecovery,
        'guard break effect');
    requireSkill(between(charge?.minimumTicks, 1, COMBAT_TICK_RATE)
        && between(charge.maximumTicks, charge.minimumTicks + 1, COMBAT_TICK_RATE * 4), 'charge duration');

    requireSkill(Object.keys(manifest.skills ?? {}).length === ADVANCED_ACTIONS.length, 'skill IDs');
    const moves = { ...COMBAT_MOVES };
    for (const id of ADVANCED_ACTIONS) {
        const move = Object.hasOwn(manifest.skills, id) ? manifest.skills[id] : null;
        requireSkill(move && ['windup', 'active', 'recovery'].every(phase => between(move[phase], 1, COMBAT_TICK_RATE))
            && between(move.reach, 1, ARENA.width) && between(move.height, 1, 200) && between(move.move, 0, 20)
            && between(move.damage, 1, 100) && between(move.posture, 1, MAX_POSTURE)
            && between(move.stamina, 1, MAX_STAMINA) && between(move.energy, 0, MAX_ENERGY)
            && between(move.energyOnHit, 0, MAX_ENERGY)
            && (move.energy === 0 || move.energyOnHit === 0)
            && between(move.cooldownTicks, moveTicks(move), COMBAT_TICK_RATE * 30)
            && (!move.effectOnHit || Object.hasOwn(effects, move.effectOnHit)), id + ' timing, resources or effects');
        const animation = move.animation;
        requireSkill(animation?.clip === id && Array.isArray(animation.phaseFrames) && animation.phaseFrames.length === 3
            && phaseFrames(move) && animation.phaseFrames.reduce((sum, count) => sum + count, 0) === SKILL_FRAMES[id],
        id + ' animation');
        moves[id] = Object.freeze({ ...move, id, animation: Object.freeze({
            clip: animation.clip, phaseFrames: Object.freeze([...animation.phaseFrames]),
        }) });
    }
    requireSkill(between(charge.previewFrames, 2, moves.charged.animation.phaseFrames[0]), 'charge preview frames');

    const cancels = {};
    for (const [id, windows] of Object.entries(manifest.cancels ?? {})) {
        const move = Object.hasOwn(moves, id) ? moves[id] : null;
        requireSkill(move && Array.isArray(windows) && windows.length > 0, id + ' cancel move');
        const controls = new Set();
        cancels[id] = Object.freeze(windows.map(window => {
            requireSkill(['light', 'special', 'dodge'].includes(window?.input) && !controls.has(window.input)
                && (window.next === 'dodge' ? window.input === 'dodge' : Object.hasOwn(moves, window.next) && window.next !== id)
                && between(window.from, move.windup + move.active, moveTicks(move) - 1), id + ' cancel window');
            controls.add(window.input);
            return Object.freeze({ ...window, until: moveTicks(move) });
        }));
    }
    return Object.freeze({
        version: manifest.rulesVersion, charge: Object.freeze({ ...charge }), moves: Object.freeze(moves),
        effects: Object.freeze(effects), cancels: Object.freeze(cancels), guardBreakEffect,
    });
}

const legacyCancels = Object.freeze(Object.fromEntries([
    ['light', 'follow-up'], ['follow-up', 'finisher'],
].map(([id, next]) => [id, Object.freeze([
    Object.freeze({ input: 'light', next, from: COMBAT_MOVES[id].cancel, until: moveTicks(COMBAT_MOVES[id]) }),
])])));

const advanced = compileAdvancedCombatSkills(advancedManifest);

export const COMBAT_SKILL_REGISTRY = Object.freeze({
    [LEGACY_COMBAT_RULES_VERSION]: Object.freeze({
        version: LEGACY_COMBAT_RULES_VERSION, moves: COMBAT_MOVES, cancels: legacyCancels, charge: null, effects: empty,
    }),
    [COMBAT_RULES_VERSION]: advanced,
    [HELIA_RULES_VERSION]: Object.freeze({ ...advanced, version: HELIA_RULES_VERSION, veil: MOONSTEP }),
});

export function combatSkillRules(version) {
    if (typeof version !== 'string' || !Object.hasOwn(COMBAT_SKILL_REGISTRY, version)) {
        throw new RangeError('Unsupported combat rules');
    }
    return COMBAT_SKILL_REGISTRY[version];
}

const PRESS_ORDER = Object.freeze(['ultimate', 'special', 'heavy', 'light', 'dodge', 'jump']);

export function combatPressedAction(mask) {
    return PRESS_ORDER.find(action => mask & INPUT[action]);
}

export function skillAvailability(player, move, tick) {
    const cooldown = Math.max(0, (player.skillCooldowns?.[move.id] ?? 0) - tick);
    if (cooldown > 0) return { reason: 'cooldown', cooldown };
    if (player.energy < (move.energy ?? 0)) return { reason: 'energy', cooldown: 0 };
    if (player.stamina < move.stamina) return { reason: 'stamina', cooldown: 0 };
    return { reason: null, cooldown: 0 };
}

export function combatSkillFrameTiming(move, charge) {
    const offset = move.id === 'charged' ? charge.previewFrames - 1 : 0;
    const [windup, active, recovery] = move.animation.phaseFrames;
    const durations = frameDurations({
        phaseFrames: [windup - offset, active, recovery], phaseTicks: [move.windup, move.active, move.recovery],
    });
    return Object.freeze({ offset, durations: Object.freeze(durations), ticks: moveTicks(move), loop: false });
}
