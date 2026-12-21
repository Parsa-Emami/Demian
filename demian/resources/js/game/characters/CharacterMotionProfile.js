import { impulseProgress, usesHeliaWorldMotion } from './motion/HeliaWorldMotion.js';
import { advanceSpriteMotionTransition } from './motion/SpriteMotionTransitions.js';
import { CHARACTER_STRIDE_LENGTHS } from './CharacterLocomotionModel.js';

function clamp(value, min, max) {
    const number = Number(value);
    return Math.min(max, Math.max(min, Number.isFinite(number) ? number : 0));
}

function directionDepth(direction) {
    const value = String(direction ?? 'e');
    return value.includes('n') ? -1 : value.includes('s') ? 1 : 0;
}

function directionHorizontal(direction) {
    const value = String(direction ?? 'e');
    return value.includes('w') ? -1 : value.includes('e') ? 1 : 0;
}

export const CHARACTER_LOCOMOTION_STATES = Object.freeze([
    'idle',
    'breathe',
    'blink',
    'ready',
    'walk',
    'tiptoe',
    'run',
    'sprint',
    'takeoff',
    'jump',
    'hop',
    'hover',
    'fall',
    'land',
    'skid',
    'dash',
    'slide',
    'dodge',
    'turn',
]);

export function characterPlaybackRate(state, movementRatio = 0, animation = null) {
    const ratio = clamp(movementRatio, 0, 1.6);
    let rate = 1;
    if (state === 'walk' || state === 'tiptoe') {
        rate = 0.78 + Math.min(1, ratio) * 0.26;
    } else if (state === 'run') {
        rate = 0.8 + Math.min(1.2, ratio) * 0.2;
    } else if (state === 'sprint') {
        rate = 0.88 + Math.min(1.2, ratio) * 0.2;
    }
    // Some source clips contain two full strides. Match strides per second,
    // rather than making every clip finish in the same amount of time.
    const cycles = clamp(animation?.cycleCount ?? 1, 1, 4);
    return rate / cycles;
}

export function sharesLocomotionPhase(previous, next) {
    const ground = ['walk', 'tiptoe', 'run', 'sprint'];
    return ground.includes(previous) && ground.includes(next);
}

export function characterJumpPose(jumpVelocity = 0, jumpForce = 6.5) {
    const force = Number(jumpForce) > 0 ? Number(jumpForce) : 6.5;
    const ratio = clamp(Number(jumpVelocity) / force, -1, 1);
    const apex = 0.18;
    if (ratio > apex) return { state: 'takeoff', progress: (1 - ratio) / (1 - apex) };
    if (ratio < -apex) return { state: 'fall', progress: (-ratio - apex) / (1 - apex) };
    return { state: 'jump', progress: (apex - ratio) / (apex * 2) };
}

function syncMasterMotion(animator, state, deltaTime) {
    animator.masterMotion?.sync({ state, phase: animator.locomotionPhase, progress: animator.continuousProgress?.() ?? animator.progress(),
        facing: animator.facing, deltaTime });
}

export function advanceCharacterAnimation(animator, {
    state, movementRatio = 0, deltaTime = 0, jumpVelocity = 0, jumpForce = 6.5,
    physicsOwnsJumpHeight = false, movementSpeed = null, travelledDistance = null, stateTime = 0, actionDuration = 0, previousFrameIndex = 0,
} = {}) {
    const previousState = animator.motionState;
    if (animator.worldLocomotion?.advance(animator, state, deltaTime, travelledDistance)) {
        animator.motionState = state;
        syncMasterMotion(animator, state, deltaTime);
        return;
    }
    const transitioning = advanceSpriteMotionTransition(animator, state, deltaTime, movementSpeed, previousFrameIndex);
    animator.motionState = state;
    animator.locomotionFrequency = 0;
    if (transitioning) {
        syncMasterMotion(animator, state, deltaTime);
        return;
    }
    animator.setPlaybackRate(characterPlaybackRate(state, movementRatio, animator.animation));
    if (physicsOwnsJumpHeight && ['takeoff', 'jump', 'fall'].includes(state)) {
        const phase = characterJumpPose(jumpVelocity, jumpForce);
        if (phase.state === state) {
            animator.seek(phase.progress);
            syncMasterMotion(animator, state, deltaTime);
            return;
        }
    }
    if (actionDuration > 0 && ['dash', 'slide', 'dodge'].includes(state)) {
        animator.seek(usesHeliaWorldMotion(animator.atlas)
            ? impulseProgress(state, stateTime, actionDuration) : stateTime / actionDuration);
        syncMasterMotion(animator, state, deltaTime);
        return;
    }
    const profile = animator.atlas.motion?.locomotionProfile;
    if (profile && animator.animation?.loop !== false && Number.isFinite(movementSpeed)
        && ['walk', 'tiptoe', 'crawl', 'run', 'sprint', 'skid'].includes(state)) {
        // One phase follows travelled distance, surviving walk/run/sprint changes
        // and the two authored cycles in Tiam's run. Stopped feet do not flutter.
        if (previousState && !sharesLocomotionPhase(previousState, state) && previousState !== 'skid') {
            animator.locomotionPhase = Math.round(animator.locomotionPhase * 2) / 2;
        }
        const family = ['walk', 'tiptoe'].includes(state) ? 'walk' : ['crawl', 'sprint'].includes(state) ? state : 'run';
        const stride = profile.strideLengths?.[family] ?? CHARACTER_STRIDE_LENGTHS[family];
        const dt = clamp(deltaTime, 0, .25), maximum = profile.maxStrideHz ?? 1.55;
        const speed = Math.max(0, movementSpeed);
        const distance = Number.isFinite(travelledDistance) ? Math.max(0, travelledDistance) : speed * dt;
        const frequency = Math.min(maximum, (dt > 0 ? distance / dt : speed) / stride);
        animator.locomotionPhase = (animator.locomotionPhase + Math.min(distance / stride, maximum * dt)) % 8;
        animator.locomotionFrequency = frequency;
        const cycles = Math.max(1, Number(animator.animation.cycleCount) || 1);
        animator.setPlaybackRate(Math.max(.25, frequency * animator.currentFrames().length / (animator.animation.fps * cycles)));
        animator.seekLoop(animator.locomotionPhase / cycles);
        syncMasterMotion(animator, state, deltaTime);
        return;
    }
    if (profile && state === 'land') {
        animator.seek(stateTime / (profile.landingSeconds ?? .16));
        syncMasterMotion(animator, state, deltaTime);
        return;
    }
    animator.update(deltaTime);
    syncMasterMotion(animator, state, deltaTime);
}

export function characterPresentationPose({
    state = 'idle',
    presentationTime = 0,
    stateTime = 0,
    progress = 0,
    direction = 'e',
    facing = 1,
    jumpVelocity = 0,
    jumpForce = 1,
    velocityX = 0,
    depthMotion = null,
    horizontalMotion = null,
    // Character Core V4: optional per-character tuning, e.g. loaded from
    // public/assets/characters/<slug>/manifests/<slug>_motion_profile.json.
    // Left `null` (the default) this is a strict no-op — every existing
    // call site and every case in CharacterMotionProfile.test.js keeps
    // producing byte-identical output, since multiplying by 1 changes
    // nothing and the object is only reshaped when a profile is actually
    // supplied.
    motionScale = null,
} = {}) {
    const time = Number(presentationTime) || 0;
    const localTime = Number(stateTime) || 0;
    const phase = clamp(progress, 0, 1);
    const depthValue = Number(depthMotion);
    const horizontalValue = Number(horizontalMotion);
    const depth = Number.isFinite(depthValue) ? clamp(depthValue, -1, 1) : directionDepth(direction);
    const horizontal = Number.isFinite(horizontalValue) ? clamp(horizontalValue, -1, 1) : directionHorizontal(direction);
    const target = { width: 1, height: 1, bob: 0, tilt: 0, x: 0, y: 0 };

    // Locomotion cycles (breathing/stepping/striding/floating) are driven by
    // `framePhase` -- one full 0..2*PI sweep per full loop of the *actual*
    // baked animation the player is looking at (framePhase = progress, and
    // progress = frameIndex / (frameCount - 1), which already accounts for
    // the animation's own fps, its frame count, and the current
    // characterPlaybackRate()). This keeps the procedural squash/bob/tilt
    // overlay perfectly phase-locked to the real hand/leg poses in the
    // sprite sheet no matter how fast the character is moving, and it
    // re-synchronizes for free every time play({restart:true}) resets the
    // animation back to frame 0 on a state change. Using an independent
    // wall-clock timer here (the previous approach) drifts out of phase
    // with the artwork almost immediately -- e.g. one full walk loop takes
    // frames/fps = 28/21 = 1.333s, but a fixed "11.4 rad/s" timer covers
    // 15.2 radians in that same 1.333s, which is not a multiple of 2*PI, so
    // the bounce and the actual footfall frames were never aligned even at
    // a single reference speed, let alone across the whole speed range.
    const framePhase = phase * Math.PI * 2;

    if (['idle', 'breathe', 'blink', 'ready'].includes(state)) {
        const breath = Math.sin(framePhase);
        const tinyBounce = Math.sin(framePhase * 2) * 0.006;
        target.bob = breath * 0.042 + tinyBounce;
        target.width += breath * 0.015;
        target.height -= breath * 0.017;
        target.tilt = Math.sin(framePhase * 0.5) * 0.014;
    } else if (state === 'walk' || state === 'tiptoe') {
        const amplitude = state === 'tiptoe' ? 0.86 : 1;
        const step = Math.sin(framePhase);
        const doubleStep = Math.cos(framePhase * 2);
        target.bob = Math.abs(step) * 0.105 * amplitude;
        target.width += doubleStep * 0.022;
        target.height -= doubleStep * 0.027;
        target.tilt = step * 0.04 * facing - depth * 0.018;
        target.x = horizontal * step * 0.026;
        if (state === 'tiptoe') {
            target.y += 0.025;
            target.width -= 0.018;
            target.height += 0.025;
        }
    } else if (state === 'run' || state === 'sprint') {
        const amplitude = state === 'sprint' ? 1.19 : 1;
        const stride = Math.sin(framePhase);
        const compression = Math.cos(framePhase * 2);
        target.bob = Math.abs(stride) * 0.155 * amplitude;
        target.width += compression * 0.038;
        target.height -= compression * 0.046;
        target.tilt = -0.058 * facing + stride * 0.03 - depth * 0.028;
        target.x = horizontal * (0.03 + stride * 0.018);
    } else if (['takeoff', 'jump', 'hop', 'hover', 'fall'].includes(state)) {
        const verticalRatio = clamp(jumpVelocity / Math.max(Number(jumpForce) || 1, 0.001), -1, 1);
        // hover/fall loop indefinitely while airborne, so their flutter can
        // (and should) stay frame-locked the same way idle/walk/run do.
        // takeoff/jump/hop are short one-shot clips that often finish before
        // the character actually lands, so their subtle flutter keeps using
        // a continuous timer -- switching it to `progress` would freeze the
        // flutter the instant the clip ends while still airborne.
        const looping = state === 'hover' || state === 'fall';
        const airPulse = looping ? Math.sin(framePhase) : Math.sin(localTime * 5.6);
        target.width += verticalRatio > 0 ? -0.06 : 0.07;
        target.height += verticalRatio > 0 ? 0.085 : -0.055;
        target.tilt = -Number(velocityX || 0) * 0.009 - depth * 0.022;
        target.bob += airPulse * 0.018;
        if (state === 'hop') {
            target.width += 0.045;
            target.height -= 0.035;
            target.tilt += Math.sin(localTime * 7) * 0.04 * facing;
        }
        if (state === 'hover') {
            target.bob += Math.sin(framePhase * 1.5) * 0.06;
        }
    } else if (state === 'land') {
        const impact = Math.sin(phase * Math.PI);
        target.width += impact * 0.19;
        target.height -= impact * 0.21;
        target.y = -impact * 0.09;
        target.tilt = Math.sin(phase * Math.PI * 2) * 0.025 * facing;
    } else if (state === 'skid' || state === 'slide') {
        const burst = Math.sin(phase * Math.PI);
        target.width += burst * 0.17;
        target.height -= burst * 0.12;
        target.tilt = -0.15 * facing - depth * 0.052;
        target.x = -facing * burst * 0.085;
    } else if (state === 'dash') {
        const burst = Math.sin(phase * Math.PI);
        target.width += burst * 0.18;
        target.height -= burst * 0.11;
        target.tilt = -0.14 * facing - depth * 0.06;
        target.x = -facing * 0.075;
    } else if (state === 'dodge') {
        const arc = Math.sin(phase * Math.PI);
        target.width += arc * 0.15;
        target.height -= arc * 0.18;
        target.bob = arc * 0.18;
        target.tilt = Math.sin(phase * Math.PI * 2) * 0.24 * facing;
    } else if (state === 'turn') {
        const swivel = Math.sin(phase * Math.PI);
        target.width -= swivel * 0.12;
        target.bob = swivel * 0.055;
        target.tilt = swivel * 0.07 * facing;
    } else if (state === 'win' || state === 'celebrate') {
        const cycle = localTime * 9.2;
        target.bob = Math.abs(Math.sin(cycle)) * 0.16;
        target.tilt = Math.sin(cycle * 0.5) * 0.05;
        target.width += Math.cos(cycle) * 0.032;
        target.height -= Math.cos(cycle) * 0.032;
    } else if (state === 'dance') {
        const cycle = localTime * 9.8;
        target.bob = Math.abs(Math.sin(cycle)) * 0.185;
        target.x = Math.sin(cycle * 0.5) * 0.19;
        target.tilt = Math.sin(cycle * 0.5) * 0.11;
        target.width += Math.cos(cycle) * 0.048;
        target.height -= Math.cos(cycle) * 0.048;
    } else if (state === 'guitar') {
        const riff = Math.sin(phase * Math.PI);
        const pulse = Math.sin(localTime * 14.5);
        target.bob = Math.abs(pulse) * 0.12 + riff * 0.05;
        target.x = Math.sin(localTime * 7.5) * 0.05 * facing;
        target.tilt = (-0.08 * facing) + Math.sin(localTime * 5.5) * 0.05;
        target.width += riff * 0.08;
        target.height -= riff * 0.03;
    } else if (state === 'wave' || state === 'salute') {
        const cycle = localTime * 8;
        target.bob = Math.abs(Math.sin(cycle * 0.5)) * 0.06;
        target.tilt = Math.sin(cycle) * 0.052 * facing;
        target.x = Math.sin(cycle * 0.5) * 0.04 * facing;
    } else if (state === 'spin') {
        const spin = phase * Math.PI * 4;
        target.width = Math.max(0.08, Math.abs(Math.cos(spin)));
        target.height += Math.sin(spin * 0.5) * 0.045;
        target.bob = Math.abs(Math.sin(spin * 0.5)) * 0.1;
        target.tilt = Math.sin(spin) * 0.06;
    } else if (state === 'crouch') {
        const settle = 1 - Math.exp(-localTime * 10);
        target.width += 0.11 * settle;
        target.height -= 0.18 * settle;
        target.y = -0.09 * settle;
        target.tilt = -0.025 * facing;
    } else if (state === 'laugh') {
        const cycle = localTime * 11.8;
        target.bob = Math.abs(Math.sin(cycle)) * 0.11;
        target.tilt = Math.sin(cycle * 0.5) * 0.045;
        target.width += Math.cos(cycle) * 0.043;
        target.height -= Math.cos(cycle) * 0.043;
    } else if (state === 'pose') {
        target.bob = Math.sin(localTime * 3.1) * 0.03;
        target.width += 0.032;
        target.height += 0.038;
        target.tilt = -0.038 * facing;
    } else if (state === 'sleep') {
        const sway = Math.sin(localTime * 2.05);
        target.bob = sway * 0.02;
        target.tilt = (0.09 + sway * 0.025) * facing;
        target.width += sway * 0.013;
        target.height -= sway * 0.013;
        target.y = -0.038;
    } else if (state === 'taunt') {
        const cycle = localTime * 9.6;
        target.x = Math.sin(cycle) * 0.07 * facing;
        target.tilt = -Math.sin(cycle) * 0.055 * facing;
        target.bob = Math.abs(Math.sin(cycle * 0.5)) * 0.07;
        target.width += Math.cos(cycle) * 0.032;
    }

    return applyMotionScale(target, motionScale);
}

/**
 * Character Core V4 hook: scales bob/tilt/squash amplitude by a per-character
 * motion profile. `null`/`undefined` (or a profile that is exactly identity,
 * i.e. every factor is 1) returns `target` untouched by reference so callers
 * that never pass a profile see zero behavioural or object-identity change.
 */
function applyMotionScale(target, motionScale) {
    if (!motionScale) return target;
    const bob = Number(motionScale.bob ?? 1);
    const tilt = Number(motionScale.tilt ?? 1);
    const squash = Number(motionScale.squash ?? 1);
    if (bob === 1 && tilt === 1 && squash === 1) return target;

    return {
        ...target,
        bob: target.bob * bob,
        tilt: target.tilt * tilt,
        width: 1 + (target.width - 1) * squash,
        height: 1 + (target.height - 1) * squash,
    };
}
