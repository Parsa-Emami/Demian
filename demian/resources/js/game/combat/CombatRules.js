export const COMBAT_TICK_RATE = 60;
export const LEGACY_COMBAT_RULES_VERSION = 'clockwork-practice-v1';
export const COMBAT_RULES_VERSION = 'clockwork-practice-v2';
export const HELIA_RULES_VERSION = 'clockwork-practice-helia-v1';
export const MOONSTEP = Object.freeze({ durationTicks: 90, cooldownTicks: 480 });
export const ARENA = Object.freeze({ width: 800, left: 36, right: 764, startX: 255, bossX: 545 });
export const MAX_COMBAT_TICKS = COMBAT_TICK_RATE * 180;
export const MAX_STAMINA = 100;
export const MAX_POSTURE = 100;
export const MAX_ENERGY = 100;

export const INPUT = Object.freeze({
    left: 1, right: 2, light: 4, heavy: 8, guard: 16,
    parry: 32, dodge: 64, jump: 128, special: 256,
    charge: 512, chargeRelease: 1024, ultimate: 2048,
});

export const INPUT_MASK = Object.values(INPUT).reduce((mask, flag) => mask | flag, 0);
const LEGACY_INPUT_MASK = INPUT.charge - 1;

export function combatInput(input) {
    return (input.x <= -.35 ? INPUT.left : input.x >= .35 ? INPUT.right : 0)
        | (input.light ? INPUT.light : 0)
        | (input.heavy ? INPUT.heavy : 0)
        | (input.guard ? INPUT.guard : 0)
        | (input.parry ? INPUT.parry : 0)
        | (input.dodge ? INPUT.dodge : 0)
        | (input.jump ? INPUT.jump : 0)
        | (input.special ? INPUT.special : 0)
        | (input.charge ? INPUT.charge : input.chargeRelease ? INPUT.chargeRelease : 0)
        | (input.ultimate ? INPUT.ultimate : 0);
}

export function isCombatInput(mask, version = COMBAT_RULES_VERSION) {
    const limit = version === COMBAT_RULES_VERSION || version === HELIA_RULES_VERSION ? INPUT_MASK
        : version === LEGACY_COMBAT_RULES_VERSION ? LEGACY_INPUT_MASK : -1;
    return Number.isInteger(mask) && mask >= 0 && mask <= limit
        && (mask & (INPUT.left | INPUT.right)) !== (INPUT.left | INPUT.right)
        && (mask & (INPUT.charge | INPUT.chargeRelease)) !== (INPUT.charge | INPUT.chargeRelease);
}

export const DIFFICULTIES = Object.freeze({
    story: Object.freeze({ telegraphBonus: 10, damagePercent: 72, parryTicks: 10, bossHealth: 210 }),
    standard: Object.freeze({ telegraphBonus: 0, damagePercent: 100, parryTicks: 8, bossHealth: 240 }),
    expert: Object.freeze({ telegraphBonus: -3, damagePercent: 125, parryTicks: 6, bossHealth: 270 }),
});

export const COMBAT_MOVES = Object.freeze(Object.fromEntries([
    ['light',     { windup: 5,  active: 3, recovery: 12, reach: 57,  damage: 11, posture: 10, stamina: 9,  height: 42, move: 2, cancel: 13 }],
    ['follow-up', { windup: 5,  active: 3, recovery: 12, reach: 66,  damage: 14, posture: 14, stamina: 10, height: 46, move: 3, cancel: 13 }],
    ['finisher',  { windup: 8,  active: 4, recovery: 20, reach: 77,  damage: 20, posture: 23, stamina: 14, height: 50, move: 2 }],
    ['heavy',     { windup: 13, active: 4, recovery: 24, reach: 88,  damage: 28, posture: 30, stamina: 23, height: 52, move: 2 }],
    ['air',       { windup: 6,  active: 6, recovery: 14, reach: 58,  damage: 15, posture: 12, stamina: 12, height: 78, move: 0 }],
    ['counter',   { windup: 4,  active: 4, recovery: 14, reach: 104, damage: 30, posture: 29, stamina: 8,  height: 54, move: 5 }],
    ['special',   { windup: 10, active: 6, recovery: 25, reach: 138, damage: 42, posture: 34, stamina: 14, height: 70, move: 3, energy: 55 }],
].map(([id, move]) => [id, Object.freeze({ id, ...move })])));

export const PLAYER = Object.freeze({
    hp: 100, halfWidth: 17, bodyHeight: 60, speed: 5, airSpeed: 4,
    jumpSpeed: 16, gravity: 1, dodgeSpeed: 11, dodgeTicks: 19, dodgeCost: 19,
    dodgeInvulnerable: 10, bufferTicks: 7, counterTicks: 34,
    landTicks: 4, hurtTicks: 17, guardBreakTicks: 43, perfectParryTicks: 4,
});
