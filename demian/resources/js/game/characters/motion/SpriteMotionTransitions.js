import { motionClip, nextSupport } from './DemianMotionCore.js';
import { HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_SHEET_PREVIEW } from '../manifests/CharacterManifestRegistry.js';
import { usesHeliaWorldMotion } from './HeliaWorldMotion.js';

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

function stoppingLead(animator, gait) {
    if (animator.animationName !== gait) return null;
    if (!animator.animation.contactFrames?.length) return null;
    const clip = motionClip(animator.atlas, gait, animator.animation);
    if (clip.count !== animator.currentFrames().length) return null;
    const lead = nextSupport(clip, animator.frameIndex);
    if (!lead) return null;
    const { distance } = lead;
    const duration = usesHeliaWorldMotion(animator.atlas) ? Math.min(distance / 60, .1) : distance / 60;
    return { ...lead, duration, elapsed: 0 };
}

function advanceStoppingLead(animator, gait, lead, deltaTime) {
    const frame = lead.start + Math.floor(lead.distance * lead.elapsed / lead.duration + 1e-8);
    animator.play(gait);
    const phase = (frame % lead.count) / lead.count;
    animator.seekLoop(phase);
    animator.locomotionPhase = phase;
    lead.elapsed = Math.min(lead.duration, lead.elapsed + deltaTime);
}

function startTransition(animator, from, to, previousHeading, movementSpeed, previousFrameIndex) {
    const motion = animator.atlas?.motion;
    const routes = motion.transitionClips;
    const previousGait = GAITS.has(from);
    const nextGait = GAITS.has(to);
    const followDisplayedStride = previousGait && (to === 'idle' ? motion.phaseAwareGroundStops
        : nextGait && from !== to && motion.phaseAwareGaitTransitions);
    const lead = followDisplayedStride ? stoppingLead(animator, from) : null;
    const phase = lead?.phase ?? (previousGait ? contactPhase(animator.locomotionPhase) : 0);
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
    const groundBridge = usesHeliaWorldMotion(animator.atlas) && (forward || reverse);
    return { from, to, clip, reverse: Boolean(reverse), phase, targetPhase, elapsed: 0,
        duration: animator.duration(clip) * (groundBridge ? .75 : 1), ...(lead ? { lead } : {}) };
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
        if (active.lead && active.lead.elapsed < active.lead.duration - 1e-8) {
            if (to === active.from) {
                animator.spriteMotionTransition = null;
                return true;
            }
            active = null;
        } else if (to === active.from && (nextGait || to === 'idle')) {
            const elapsed = active.sampledElapsed ?? active.elapsed;
            active = { ...active, from: active.to, to, reverse: !active.reverse,
                elapsed: active.duration - elapsed, targetPhase: nextGait ? active.phase : null };
        } else if (nextGait && GAITS.has(active.from) && GAITS.has(active.to)
            && usesHeliaWorldMotion(animator.atlas, animator.sideView)
            && [HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(animator.atlas.meta.artRevision)) {
            active.elapsed = Math.min(active.duration, active.elapsed + .5 * Math.max(0, deltaTime));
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

    const dt = Math.max(0, Math.min(.25, deltaTime));
    if (active.lead && active.lead.elapsed < active.lead.duration - 1e-8) {
        advanceStoppingLead(animator, active.from, active.lead, dt);
        return true;
    }

    if (animator.requestedAnimationName !== active.clip) animator.play(active.clip);
    animator.setPlaybackRate(1);
    let progress = active.elapsed / active.duration;
    if (animator.animation.uniformExposures) {
        const count = animator.currentFrames().length;
        progress = Math.min(1, (progress * count + 1e-8) / Math.max(1, count - 1));
    }
    animator.seek(active.reverse ? 1 - progress : progress);
    if (motion.phaseAwareGroundStops || motion.phaseAwareGaitTransitions) active.sampledElapsed = active.elapsed;
    if (active.elapsed >= active.duration) {
        if (active.targetPhase !== null) {
            animator.locomotionPhase = Math.floor(animator.locomotionPhase) + active.targetPhase;
        }
        animator.presentedMotionState = active.to;
        animator.spriteMotionTransition = null;
    } else {
        active.elapsed = Math.min(active.duration, active.elapsed + dt);
    }
    return true;
}
