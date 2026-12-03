import { COMBAT_MOVES, COMBAT_TICK_RATE, DIFFICULTIES, PLAYER } from './CombatRules.js';

export const ATTACK_CLIPS = Object.freeze({
    light: 'light-1', 'follow-up': 'light-2', finisher: 'light-3',
    heavy: 'heavy', air: 'jump-attack', counter: 'counter', special: 'special',
});

function attackClip(moveId, phaseFrames) {
    const { windup, active, recovery, cancel, reach, height } = COMBAT_MOVES[moveId];
    return {
        phaseFrames,
        phaseTicks: [windup, active, recovery],
        loop: false,
        gameplay: 'enabled',
        hitboxTimeline: [{ from: windup, until: windup + active, reach, height,
            origin: moveId === 'air' ? 'air-clearance' : 'ground-clearance' }],
        eventTimeline: [{ tick: 0, event: 'swing' }, { tick: windup, event: 'slash' }],
        cancelWindows: cancel ? [{ from: cancel, until: windup + active + recovery,
            input: 'light', bufferTicks: PLAYER.bufferTicks }] : [],
    };
}

function clip(frames, ticks, { loop = false, gameplay = 'enabled', event, invulnerabilityWindows } = {}) {
    return {
        phaseFrames: [frames], phaseTicks: [ticks], loop, gameplay,
        eventTimeline: event ? [{ tick: 0, event }] : [],
        invulnerabilityWindows: invulnerabilityWindows ?? [],
    };
}

const reserved = (frames, ticks) => clip(frames, ticks, { gameplay: 'art-only' });
const parryWindows = Object.fromEntries(Object.entries(DIFFICULTIES).map(([id, value]) => [id, value.parryTicks]));

export const REFERENCE_CLIPS = Object.freeze({
    'combat-idle': clip(8, 60, { loop: true }),
    'combat-walk': clip(12, 34, { loop: true }),
    'combat-run': clip(16, 24, { loop: true }),
    'guard-idle': clip(8, 40, { loop: true }),
    'light-1': attackClip('light', [3, 2, 5]),
    'light-2': attackClip('follow-up', [3, 2, 5]),
    'light-3': attackClip('finisher', [4, 3, 7]),
    heavy: attackClip('heavy', [5, 3, 8]),
    charged: reserved(16, 42),
    'jump-attack': attackClip('air', [4, 3, 7]),
    'downward-attack': reserved(10, 25),
    'air-dash': reserved(10, 19),
    'dodge-roll': clip(10, PLAYER.dodgeTicks, { event: 'dodge',
        invulnerabilityWindows: [{ from: 0, until: PLAYER.dodgeInvulnerable }] }),
    'ground-dash': reserved(8, 14),
    parry: {
        ...clip(8, 15, { event: 'parry' }),
        eventTimeline: [
            { tick: 0, event: 'parry' },
            { tickSource: 'player.parryAt', event: 'parry-input', guardWindowTicks: parryWindows },
        ],
    },
    'perfect-parry': clip(10, 17, { event: 'perfect-parry' }),
    counter: attackClip('counter', [3, 3, 8]),
    'block-reaction': clip(8, 15, { event: 'block' }),
    'hit-reaction': clip(8, PLAYER.hurtTicks, { event: 'player-hit' }),
    'heavy-hit-reaction': clip(10, PLAYER.hurtTicks, { event: 'player-hit' }),
    knockback: reserved(8, 16),
    stagger: reserved(10, 25),
    'guard-break': clip(12, PLAYER.guardBreakTicks, { event: 'guard-break' }),
    knockdown: reserved(10, 27),
    'get-up': reserved(10, 26),
    heal: reserved(12, 38),
    special: attackClip('special', [6, 4, 10]),
    ultimate: reserved(24, 66),
    defeat: clip(14, 33, { event: 'loss' }),
    victory: clip(16, 44, { event: 'win' }),
    jump: clip(10, 31, { event: 'jump' }),
    landing: clip(4, PLAYER.landTicks, { event: 'land' }),
    ready: clip(5, 7),
    'start-walk': clip(5, 6),
    'start-run': clip(5, 5),
    'walk-to-run': clip(6, 8),
    'run-to-walk': clip(6, 8),
    settle: clip(6, 9),
    recovery: clip(6, 12),
});

export const REFERENCE_TRANSITIONS = Object.freeze([
    ['idle', 'combat-idle', 'ready'],
    ['combat-idle', 'combat-walk', 'start-walk'],
    ['combat-idle', 'combat-run', 'start-run'],
    ['combat-walk', 'combat-run', 'walk-to-run'],
    ['combat-run', 'combat-walk', 'run-to-walk'],
    ['combat-walk', 'combat-idle', 'settle'],
    ['combat-run', 'combat-idle', 'settle'],
    ['combat-run', 'light-1'],
    ['combat-run', 'dodge-roll'],
    ['ground-dash', 'light-1'],
    ['light-1', 'light-2', null, { cancel: 'light', from: COMBAT_MOVES.light.cancel }],
    ['light-2', 'light-3', null, { cancel: 'light', from: COMBAT_MOVES['follow-up'].cancel }],
    ['heavy', 'recovery'],
    ['guard-idle', 'parry'],
    ['parry', 'counter'],
    ['perfect-parry', 'counter'],
    ['dodge-roll', 'light-1'],
    ['jump', 'jump-attack'],
    ['jump-attack', 'landing'],
    ['landing', 'combat-idle'],
    ['hit-reaction', 'stagger'],
    ['stagger', 'knockdown'],
    ['knockdown', 'get-up'],
    ['get-up', 'combat-idle'],
    ['victory', 'combat-idle', 'ready'],
].map(([from, to, via = null, cancel = null]) => Object.freeze({ from, to, via, cancel })));

export function frameDurations(clip) {
    return clip.phaseFrames.flatMap((count, phase) => {
        const ticks = clip.phaseTicks[phase];
        return Array.from({ length: count }, (_, frame) => (
            Math.floor((frame + 1) * ticks / count) - Math.floor(frame * ticks / count)
        ));
    });
}

export const REFERENCE_HURTBOX = Object.freeze({ halfWidth: PLAYER.halfWidth, height: PLAYER.bodyHeight,
    origin: 'simulation-player', tickRate: COMBAT_TICK_RATE });
