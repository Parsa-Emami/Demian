import { boundX, faceToward } from './CombatGeometry.js';

const definePattern = (id, phases, data) => Object.freeze({
    id, phases: Object.freeze(phases), ...data,
});

export const GUARDIAN_TIMING = Object.freeze({ opening: 45, phaseChange: 72, stagger: 83 });

export const CLOCKWORK_GUARDIAN = Object.freeze({
    id: 'clockwork-guardian', halfWidth: 33, bodyHeight: 78,
    thresholds: Object.freeze([69, 34]),
    patterns: Object.freeze([
        definePattern('escapement', [1, 2, 3], {
            min: 0, max: 110, windup: 27, active: 5, recovery: 34,
            reach: 112, height: 57, damage: 16, stress: 19, cooldown: 76, weight: 5,
            parryable: true, blockable: true, pose: 'punch',
        }),
        definePattern('boiler-slam', [1, 2, 3], {
            min: 0, max: 165, windup: 38, active: 8, recovery: 42,
            reach: 177, height: 20, damage: 23, stress: 0, cooldown: 108, weight: 3,
            parryable: false, blockable: false, pose: 'slam',
        }),
        definePattern('ratchet', [2, 3], {
            min: 65, max: 232, windup: 31, active: 6, recovery: 35,
            reach: 125, height: 68, damage: 21, stress: 26, cooldown: 104, weight: 5,
            travel: 108, parryable: true, blockable: true, pose: 'punch',
        }),
        definePattern('governor', [3], {
            min: 125, max: 430, windup: 36, active: 5, recovery: 40,
            reach: 18, height: 38, damage: 24, stress: 28, cooldown: 144, weight: 7,
            projectileSpeed: 12, parryable: true, blockable: true, pose: 'punch',
        }),
        definePattern('steam-vent', [2, 3], {
            min: 0, max: 290, windup: 42, active: 8, recovery: 34,
            reach: 72, height: 186, damage: 19, stress: 0, cooldown: 127, weight: 6,
            expanded: true, targeted: true, parryable: false, blockable: false, pose: 'slam',
        }),
        definePattern('flywheel', [2, 3], {
            min: 0, max: 130, windup: 31, active: 5, recovery: 42,
            reach: 136, height: 68, damage: 13, stress: 24, cooldown: 156, weight: 7,
            expanded: true, followUp: 'boiler-slam', parryable: true, blockable: true, pose: 'punch',
        }),
    ]),
});

export function selectGuardianPattern({ phase, distance, tick, lastPattern, cooldowns, random, expanded = false }) {
    const eligible = CLOCKWORK_GUARDIAN.patterns.filter(pattern => pattern.phases.includes(phase)
        && (expanded || !pattern.expanded)
        && distance >= pattern.min && distance <= pattern.max && tick >= (cooldowns[pattern.id] ?? 0));
    const alternate = eligible.filter(pattern => pattern.id !== lastPattern);
    const pool = alternate.length ? alternate : eligible;
    if (!pool.length) return null;
    let choice = random() * pool.reduce((sum, pattern) => sum + pattern.weight, 0);
    for (const pattern of pool) {
        choice -= pattern.weight;
        if (choice < 0) return pattern;
    }
    return pool.at(-1);
}

export function stepGuardian(boss, player, tick, difficulty, random, targetHidden = false) {
    if (boss.attack) {
        const { pattern, windup, startedAt, direction, origin } = boss.attack;
        const age = tick - startedAt;
        if (pattern.followUp && age >= windup + pattern.active) {
            const next = CLOCKWORK_GUARDIAN.patterns.find(move => move.id === pattern.followUp);
            boss.cooldowns[pattern.id] = startedAt + pattern.cooldown;
            boss.attack = {
                pattern: next, direction, origin: boss.x, startedAt: tick,
                windup: 30 + difficulty.telegraphBonus, resolved: false,
            };
            return next;
        }
        if (age >= windup + pattern.active + pattern.recovery) {
            boss.attack = null;
            boss.lastPattern = pattern.id;
            boss.cooldowns[pattern.id] = startedAt + pattern.cooldown;
            boss.readyAt = tick + (boss.expanded && difficulty.telegraphBonus < 0 ? 3 : 10);
            return null;
        }
        if (pattern.travel && age >= windup && age < windup + pattern.active) {
            boss.x = boundX(origin + direction * Math.floor(pattern.travel * (age - windup + 1)
                / pattern.active), boss.halfWidth);
        }
        return null;
    }

    if (targetHidden || tick < boss.readyAt || tick < boss.staggerUntil) return null;
    const direction = faceToward(boss.x, player.x, boss.facing);
    boss.facing = direction;
    const distance = Math.abs(player.x - boss.x);
    const pattern = selectGuardianPattern({
        phase: boss.phase, distance, tick, lastPattern: boss.lastPattern, cooldowns: boss.cooldowns, random,
        expanded: boss.expanded,
    });
    if (pattern) {
        boss.attack = {
            pattern, direction, origin: pattern.targeted ? player.x - direction * pattern.reach / 2 : boss.x,
            startedAt: tick, windup: pattern.windup + difficulty.telegraphBonus,
            resolved: false,
        };
        return pattern;
    }
    if (distance > 83) boss.x = boundX(boss.x + direction * (boss.phase === 3 ? 4 : 3), boss.halfWidth);
    return null;
}
