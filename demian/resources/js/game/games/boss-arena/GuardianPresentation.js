import { GUARDIAN_TIMING } from '../../combat/ClockworkGuardian.js';

export const GUARDIAN_OUTRO_TICKS = 36;

const ATTACK_CLIPS = {
    escapement: ['punch-windup', 'punch-active', 5, -2],
    'boiler-slam': ['slam-windup', 'slam-active', 3, 4],
    ratchet: ['ratchet-windup', 'ratchet-active', 7, -3],
    governor: ['governor-windup', 'governor-active', 4, -4],
    'steam-vent': ['governor-windup', 'slam-active', 4, 5],
    flywheel: ['ratchet-windup', 'punch-active', 8, -3],
};

const clamp = value => Math.max(0, Math.min(1, value));

export function guardianPresentation(model, clock, outro, reducedMotion) {
    const { boss, tick, previous } = model;
    const facing = boss.attack?.direction ?? boss.facing;
    const pose = (clip, frame, lean = 0, compress = 0) => ({
        clip, frame, facing,
        lean: reducedMotion ? 0 : lean * facing / 100,
        scaleY: reducedMotion ? 1 : 1 - compress / 100,
    });

    if (boss.hp === 0) {
        const progress = clamp(outro / GUARDIAN_OUTRO_TICKS);
        const frame = reducedMotion || progress >= .7 ? 'defeat' : progress >= .2 ? 'collapse' : 'stagger';
        return pose('shutdown', frame, -3 * Math.sin(progress * Math.PI), 3 * (1 - progress));
    }
    if (tick < boss.staggerUntil) {
        const progress = clamp(1 - (boss.staggerUntil - clock) / GUARDIAN_TIMING.stagger);
        return pose('stagger', progress < .25 ? 'stagger' : 'recovery', -5 * (1 - progress), 2 * (1 - progress));
    }
    if (tick < boss.phaseUntil) {
        const progress = clamp(1 - (boss.phaseUntil - clock) / GUARDIAN_TIMING.phaseChange);
        const frame = progress < .22 ? 'recovery' : progress < .73 ? 'power-up' : 'ready';
        return pose('phase-change', frame, 0, 3 * Math.sin(progress * Math.PI));
    }
    if (tick < GUARDIAN_TIMING.opening) {
        const progress = clamp(clock / GUARDIAN_TIMING.opening);
        return pose('opening', progress < .4 ? 'power-up' : progress < .76 ? 'ready' : 'idle', 0, 3 * (1 - progress));
    }
    if (!boss.attack) {
        const moving = boss.x !== previous.bossX;
        return pose(moving ? 'travel' : 'idle', moving ? 'travel' : 'idle',
            moving ? 2 : 0, moving ? 2 * (1 + Math.cos(clock * .42)) : Math.cos(clock * .08));
    }

    const { pattern, startedAt, windup } = boss.attack;
    const [anticipation, contact, followThrough, recoil] = ATTACK_CLIPS[pattern.id];
    const age = tick - startedAt;
    if (age < windup) {
        const progress = clamp((clock - startedAt) / windup);
        return pose('anticipation', anticipation, -followThrough * progress, 2 * progress);
    }
    if (age < windup + pattern.active) {
        const progress = clamp((clock - startedAt - windup) / pattern.active);
        return pose('contact', contact, followThrough * (1 - progress), recoil * (1 - progress));
    }
    const progress = clamp((clock - startedAt - windup - pattern.active) / pattern.recovery);
    return pose('recovery', progress < .18 ? contact : progress < .8 ? 'recovery' : 'ready',
        followThrough * (1 - progress) * .35, 3 * (1 - progress));
}
