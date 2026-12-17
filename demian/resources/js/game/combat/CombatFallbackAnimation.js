import { JUMP_AIR_TICKS } from './CombatAirMotion.js';
import { PLAYER } from './CombatRules.js';

const clamp = value => Math.max(0, Math.min(1, value));
const timed = (clip, age, duration, alternative) => ({ clip, alternative, progress: clamp(age / Math.max(1, duration - 1)) });

export function combatFallbackPose({ player: p, tick, status, rules }) {
    if (status === 'win') return { clip: 'celebrate', alternative: 'win' };
    if (status !== 'playing') return { clip: 'idle' };
    if (tick < p.dodgeUntil) {
        return timed('dodge', tick - (p.dodgeUntil - PLAYER.dodgeTicks), PLAYER.dodgeTicks, 'slide');
    }
    if (p.y > 0 || p.vy > 0) return null;
    if (tick < p.hurtUntil) {
        return timed('crouch', tick - (p.hurtUntil - PLAYER.hurtTicks), PLAYER.hurtTicks, 'ready');
    }
    if (p.attack) {
        const { move, startedAt } = p.attack;
        const age = tick - startedAt;
        if (age < move.windup) return timed('ready', age, move.windup, 'idle');
        if (age < move.windup + move.active) {
            const heavy = ['heavy', 'charged', 'special', 'ultimate', 'finisher'].includes(move.id);
            return timed(heavy ? 'dash' : 'wave', age - move.windup, move.active, heavy ? 'run' : 'ready');
        }
        return timed('stop', age - move.windup - move.active, move.recovery, 'ready');
    }
    if (tick < p.landingUntil) {
        return timed('land', tick - (p.landingUntil - PLAYER.landTicks), PLAYER.landTicks, 'jump');
    }
    if (p.charge) return timed('ready', tick - p.charge.startedAt, rules.charge.minimumTicks, 'idle');
    if (p.guard) return { clip: 'crouch', alternative: 'ready' };
    return null;
}

export function combatFallbackClip(animator, pose) {
    if (!pose) return undefined;
    return [pose.clip, pose.alternative].find(name => name && animator.has(name)) ?? 'idle';
}

export function sampleCombatFallback(animator, pose) {
    if (!pose) return;
    animator.play(combatFallbackClip(animator, pose));
    if (pose.progress !== undefined) animator.seek(pose.progress);
}

export function heliaArenaPose(model, flight) {
    const { player, tick, status } = model;
    if (status !== 'playing' || tick < player.dodgeUntil) return combatFallbackPose(model);
    if (tick < player.hurtUntil) return timed('arena-recoil', tick - player.hurtUntil + PLAYER.hurtTicks, PLAYER.hurtTicks);
    if (player.attack) {
        const { move, startedAt } = player.attack;
        const age = tick - startedAt;
        const clip = move.id === 'air' ? 'arena-aerial'
            : move.id === 'light' ? 'arena-jab'
                : ['follow-up', 'counter'].includes(move.id) ? 'arena-cross' : 'arena-power';
        const recovery = age - move.windup - move.active;
        const frame = age < move.windup ? Math.floor(4 * age / move.windup)
            : recovery < 0 ? 4 : 5 + Math.floor(4 * clamp(recovery / Math.max(1, move.recovery - 1)));
        return { clip, progress: frame / 9 };
    }
    if (flight && flight.variant !== 'forward') {
        return timed('arena-' + flight.variant, flight.age, JUMP_AIR_TICKS);
    }
    if (player.charge) return timed('arena-recoil', tick - player.charge.startedAt, model.rules.charge.minimumTicks);
    if (player.guard) return { clip: 'arena-guard', progress: 1 };
    return combatFallbackPose(model);
}
