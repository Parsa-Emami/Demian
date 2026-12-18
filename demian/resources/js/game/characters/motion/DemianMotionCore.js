const gaitStates = new Set(['walk', 'run', 'sprint']);
const airStates = new Set(['takeoff', 'jump', 'fall', 'arena-vertical', 'arena-aerial', 'arena-backward']);

export function motionClip(atlas, state, clip, { move, cancels = [] } = {}) {
    const count = clip.frames.length;
    const contacts = clip.contactFrames ?? [];
    if (!count || !Number.isFinite(clip.fps) || clip.fps <= 0 ||
        contacts.some((index, i) => !Number.isInteger(index) || index < 0 || index >= count ||
            (i && index <= contacts[i - 1]))) throw new RangeError('Invalid motion timing');
    const gait = gaitStates.has(state);
    const stride = atlas.motion?.locomotionProfile?.strideLengths?.[state] ?? 0;
    const combat = state.startsWith('arena-') || Boolean(move);
    const stance = combat ? 'combat' : airStates.has(state) ? 'air' : 'ground';
    return {
        state, stance, count, fps: clip.fps, directionSet: Object.keys(clip.framesByDirection ?? {}),
        phaseCurve: [0, 1], rootCurve: [0, stride], rootOwner: 'simulation',
        poseTags: [gait ? 'gait' : 'action', clip.loop ? 'loop' : 'one-shot'],
        contactEvents: contacts.map((frame, i) => ({
            frame, phase: frame / count, support: i % 2 === 0 ? 'left' : 'right',
        })),
        gameplayEvents: move ? [
            { tick: 0, event: 'startup' },
            { tick: move.windup, event: 'active' },
            { tick: move.windup + move.active, event: 'recovery' },
            { tick: move.windup + move.active + move.recovery, event: 'complete' },
        ] : [],
        cancelWindows: cancels.map(({ input, next, from, until }) => ({ input, next, from, until })),
        mirrorPolicy: 'authored-directions', pivotProfile: atlas.pivot,
        sourceSha256: atlas.meta?.referenceSha256 ?? atlas.meta?.imageRevision ?? null,
    };
}

export function nextSupport(clip, displayedIndex) {
    const [left, right] = clip.contactEvents;
    if (clip.contactEvents.length !== 2 || left.phase !== 0 || right.phase !== .5 ||
        !Number.isInteger(displayedIndex) || displayedIndex < 0 || displayedIndex >= clip.count) return null;
    const selected = displayedIndex === 0 || displayedIndex > right.frame ? left : right;
    return {
        start: displayedIndex, count: clip.count, phase: selected.phase, support: selected.support,
        distance: (selected.frame - displayedIndex + clip.count) % clip.count,
    };
}

export function strikePose(move, age) {
    if (age < move.windup) return Math.floor(4 * Math.max(0, age) / move.windup);
    const recovery = age - move.windup - move.active;
    if (recovery < 0) return 4;
    return 5 + Math.floor(4 * Math.min(1, recovery / Math.max(1, move.recovery - 1)));
}
