const GAITS = new Set(['walk', 'run', 'sprint']);
const REST = new Set(['idle', 'ready', 'blink', 'breathe']);
const AIR = new Set(['takeoff', 'jump', 'fall']);
const HEADINGS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];

function groundState(state) {
    return REST.has(state) ? 'idle' : state;
}

function contactPhase(phase) {
    const step = Math.round(phase * 2) / 2;
    return step % 1;
}

function turnSize(from, to) {
    const first = HEADINGS.indexOf(from);
    const second = HEADINGS.indexOf(to);
    if (first < 0 || second < 0) return 0;
    const steps = Math.abs(first - second);
    return Math.min(steps, HEADINGS.length - steps);
}

function startTransition(animator, from, to, previousHeading, movementSpeed, previousFrameIndex) {
    const motion = animator.atlas?.motion;
    const routes = motion.transitionClips;
    const previousGait = GAITS.has(from);
    const nextGait = GAITS.has(to);
    const phase = previousGait ? contactPhase(animator.locomotionPhase) : 0;
    const forward = routes[`${from}:${to}`];
    const reverse = !forward && previousGait && nextGait && routes[`${to}:${from}`];
    let clip = forward || reverse;
    let targetPhase = nextGait ? phase : null;
    if (clip && phase === .5 && animator.animations[`${clip}-b`]) clip += '-b';
    if (to === 'slide-exit' && ['slide', 'slide-enter'].includes(from)) {
        clip = motion.slideExitClips?.[previousFrameIndex];
    }
    if (!clip && nextGait && AIR.has(from)) {
        clip = motion.movingLandingClips?.[to];
    }
    if (!clip && to === 'walk' && from === to && movementSpeed < 2
        && Number.isFinite(movementSpeed) && turnSize(previousHeading, animator.direction) >= 3
        && Math.abs(animator.locomotionPhase - Math.round(animator.locomotionPhase)) <= .07) {
        clip = motion.turnClip;
        targetPhase = null;
    }
    if (!clip || !animator.animations[clip]) return null;
    return { from, to, clip, reverse: Boolean(reverse), phase, targetPhase, elapsed: 0, duration: animator.duration(clip) };
}

export function advanceSpriteMotionTransition(animator, state, deltaTime, movementSpeed, previousFrameIndex) {
    const motion = animator.atlas?.motion;
    if (!motion?.transitionClips) return false;

    const to = groundState(state);
    const heading = animator.motionHeading;
    animator.motionHeading = animator.direction;
    let from = animator.presentedMotionState ?? groundState(animator.motionState);
    let active = animator.spriteMotionTransition;
    const nextGait = GAITS.has(to);
    if (active && to !== active.to) {
        if (to === active.from && (nextGait || to === 'idle')) {
            active = { ...active, from: active.to, to, reverse: !active.reverse,
                elapsed: active.duration - active.elapsed, targetPhase: nextGait ? active.phase : null };
        } else if (!(nextGait && (active.from === 'idle' || active.to === 'slide-exit'))) {
            active = null;
        }
    }
    if (!active && nextGait && motion.runHandoffClips?.includes(from)) {
        animator.locomotionPhase = Math.floor(animator.locomotionPhase);
        from = 'run';
    }
    if (!active) active = startTransition(animator, from, to, heading, movementSpeed, previousFrameIndex);
    animator.spriteMotionTransition = active;

    if (!active) {
        if (animator.requestedAnimationName !== state) animator.play(state, { preservePhase: nextGait && GAITS.has(from) });
        if (from === 'slide-enter' && state === 'slide' && motion.runHandoffClips) {
            animator.seekLoop((animator.animations['slide-enter'].frames.length - 1) / animator.animation.frames.length);
        }
        animator.presentedMotionState = to;
        return false;
    }

    if (animator.requestedAnimationName !== active.clip) animator.play(active.clip);
    animator.setPlaybackRate(1);
    animator.seek(active.reverse ? 1 - active.elapsed / active.duration : active.elapsed / active.duration);
    if (active.elapsed >= active.duration) {
        if (active.targetPhase !== null) {
            animator.locomotionPhase = Math.floor(animator.locomotionPhase) + active.targetPhase;
        }
        animator.presentedMotionState = active.to;
        animator.spriteMotionTransition = null;
    } else {
        active.elapsed = Math.min(active.duration, active.elapsed + Math.max(0, Math.min(.25, deltaTime)));
    }
    return true;
}
