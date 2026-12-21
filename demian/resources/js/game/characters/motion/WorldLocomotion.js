import { CHARACTER_STRIDE_LENGTHS } from '../CharacterLocomotionModel.js';
import { directionProfile } from '../DirectionResolver.js';
import { travelHeading } from './HeliaWorldMotion.js';

const GAITS = new Set(['walk', 'run', 'sprint']);
const REST = new Set(['idle', 'ready', 'blink', 'breathe']);
const MAX_WAIT = 5 / 60;
const BRIDGE_SECONDS = .10;
const STRIDE_RESPONSE = .15;

function bridge(animator, from, to, phase) {
    const routes = animator.atlas.motion?.transitionClips;
    if (!routes) return null;
    const forward = routes[from + ':' + to];
    const reverse = !forward && GAITS.has(to) && GAITS.has(from);
    let clip = forward || (reverse && routes[to + ':' + from]);
    if (!clip && ['land', 'fall'].includes(from)) clip = animator.atlas.motion.movingLandingClips?.[to];
    if (!clip || !animator.animations[clip]) return null;
    if (Math.round(phase * 2) % 2 && animator.animations[clip + '-b']) clip += '-b';
    return { from, to, clip, reverse, elapsed: 0, duration: Math.min(BRIDGE_SECONDS, animator.duration(clip)) };
}

function playBridge(animator, transfer, dt) {
    animator.play(transfer.clip);
    animator.setPlaybackRate(1);
    transfer.elapsed = Math.min(transfer.duration, transfer.elapsed + dt);
    const progress = transfer.elapsed + 1e-8 >= transfer.duration ? 1 : transfer.elapsed / transfer.duration;
    animator.seek(transfer.reverse ? 1 - progress : progress);
    return progress >= 1;
}

function playStride(animator, gait) {
    animator.play(gait);
    const cycles = Math.max(1, Number(animator.animation.cycleCount) || 1);
    const frames = animator.currentFrames().length;
    animator.setPlaybackRate(Math.max(.25, animator.locomotionFrequency * frames / (animator.animation.fps * cycles)));
    animator.seekLoop(animator.locomotionPhase / cycles);
}

export default class WorldLocomotion {
    #actor;

    constructor(actor) {
        this.#actor = actor;
        this.heading = actor.direction;
        this.facing = actor.facing;
        this.presented = 'idle';
        this.contact = null;
        this.stride = 0;
        this.transfer = null;
        this.pending = null;
        this.wait = 0;
        this.turnTime = 0;
    }

    orient(dx, dz, dt, moving) {
        const actor = this.#actor;
        const previous = this.heading;
        if (moving) {
            this.heading = travelHeading(this.heading, actor.moveDirection, dx, dz, dt, this.turnTime > 0);
            this.facing = directionProfile(this.heading).horizontalSign || this.facing;
            this.turnTime = .10;
        } else {
            this.turnTime = Math.max(0, this.turnTime - dt);
        }
        actor.setDirection(this.heading);
        actor.setFacing(this.facing);
        if (moving && previous === this.heading && !actor.animator.previousSample && actor.animator.animationName === this.presented) {
            actor.animator.captureStep();
        }
    }

    step(animator, gait, dt, distance, dx, dz) {
        const profile = animator.atlas.motion.locomotionProfile;
        const target = profile.strideLengths?.[gait] ?? CHARACTER_STRIDE_LENGTHS[gait];
        const maxChange = (CHARACTER_STRIDE_LENGTHS.sprint - CHARACTER_STRIDE_LENGTHS.walk) * dt / STRIDE_RESPONSE;
        this.stride = this.stride ? this.stride + Math.max(-maxChange, Math.min(maxChange, target - this.stride)) : target;
        const phase = animator.locomotionPhase;
        const advance = Math.min(distance / this.stride, (profile.maxStrideHz ?? 1.55) * dt);
        animator.locomotionPhase = (phase + advance) % 8;
        animator.locomotionFrequency = advance / dt;
        const half = Math.floor(phase * 2) + 1;
        if (phase + advance < half / 2) return;
        const fraction = (half / 2 - phase) / advance;
        const origin = this.#actor.previousRenderPose;
        const side = half % 2 ? 1 : -1;
        this.contact = {
            gait, support: half % 2,
            x: origin.x + dx * fraction - side * .11 * dz / distance,
            z: origin.z + dz * fraction + side * .11 * dx / distance,
        };
    }

    select(animator, gait, dt) {
        if (this.pending !== gait) {
            this.pending = gait;
            this.wait = 0;
        }
        const active = this.transfer;
        if (active) {
            if (gait === active.to) return;
            if (gait === active.from) {
                this.transfer = { ...active, from: active.to, to: gait, reverse: !active.reverse,
                    elapsed: active.duration - active.elapsed };
            } else if (gait === 'idle' || active.to === 'idle') {
                this.presented = active.elapsed * 2 < active.duration ? active.from : active.to;
                this.transfer = null;
            }
            if (this.transfer) return;
        }
        if (this.presented === gait) return;
        const phase = animator.locomotionPhase;
        if (GAITS.has(this.presented) && GAITS.has(gait)) {
            const toPlant = (Math.round(phase * 2) / 2 - phase) / animator.locomotionFrequency;
            if (toPlant < -.015 || toPlant > BRIDGE_SECONDS / 2) {
                this.wait += dt;
                const passing = Math.abs(phase * 2 % 1 - .5) <= animator.locomotionFrequency * dt;
                if (!passing && this.wait < MAX_WAIT) return;
                this.presented = gait;
                return;
            }
        }
        this.transfer = bridge(animator, this.presented, gait, phase);
        if (!this.transfer) this.presented = gait;
    }

    advance(animator, state, dt, distance) {
        this.contact = null;
        const actor = this.#actor;
        const missingSkid = state === 'skid' && !animator.animations.skid;
        if (!actor.grounded || !animator.atlas.motion?.locomotionProfile || !(GAITS.has(state) || REST.has(state) || missingSkid)) {
            this.presented = state;
            this.heading = actor.direction;
            this.facing = actor.facing;
            this.transfer = this.pending = null;
            this.turnTime = 0;
            this.stride = 0;
            return false;
        }
        const dx = actor.position.x - actor.previousRenderPose.x;
        const dz = actor.position.z - actor.previousRenderPose.z;
        const moving = GAITS.has(state) && dt > 0 && distance > .08 * dt && distance <= Math.min(4, 16 * dt);
        const gait = moving ? state : 'idle';
        const starting = moving && !this.stride && !this.transfer && !this.turnTime;
        this.orient(dx, dz, dt, moving);
        animator.spriteMotionTransition = null;
        animator.locomotionFrequency = 0;
        if (moving) {
            if (starting) animator.locomotionPhase = Math.round(animator.locomotionPhase) % 8;
            this.step(animator, gait, dt, distance, dx, dz);
        } else {
            this.stride = 0;
        }
        this.select(animator, gait, dt);
        if (this.transfer && !animator.animations[this.transfer.clip]) {
            this.presented = gait;
            this.transfer = null;
        }
        if (this.transfer) {
            if (playBridge(animator, this.transfer, dt)) {
                this.presented = this.transfer.to;
                this.transfer = null;
            }
        } else if (GAITS.has(this.presented)) {
            playStride(animator, this.presented);
        } else {
            animator.play(REST.has(state) ? state : 'idle');
            animator.setPlaybackRate(1);
            animator.update(dt);
        }
        animator.presentedMotionState = this.presented;
        animator.motionHeading = this.heading;
        return true;
    }
}
