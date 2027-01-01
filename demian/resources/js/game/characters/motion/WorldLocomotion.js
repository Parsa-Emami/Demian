import { CHARACTER_STRIDE_LENGTHS } from '../CharacterLocomotionModel.js';
import { DIRECTIONS, directionProfile } from '../DirectionResolver.js';
import { followsClassicMotion, travelHeading } from './HeliaWorldMotion.js';

const GAITS = new Set(['walk', 'run', 'sprint']);
const REST = new Set(['idle', 'ready', 'blink', 'breathe']);
const MAX_WAIT = 5 / 60;
const BRIDGE_SECONDS = .10;
const STRIDE_RESPONSE = .15;
const SETTLE_RATE = .25 / BRIDGE_SECONDS;
const TURN_SECTORS_PER_SECOND = 60;

function phaseOffset(visible, measured) {
    const delta = visible - measured;
    return delta - Math.round(delta);
}

function usesHeliaContacts(animator) {
    return followsClassicMotion(animator.atlas) && !animator.sideView && animator.atlas.meta.variant !== 'runner'
        && (animator.atlas.meta.slug === 'helia' || !!animator.atlas.contours?.paintWorld)
        && animator.atlas.motion?.phaseAwareGroundStops;
}

function bridge(animator, from, to, phase) {
    const routes = animator.atlas.motion?.transitionClips;
    if (!routes) return null;
    const forward = routes[from + ':' + to];
    let reverse = !forward && GAITS.has(to) && GAITS.has(from);
    let clip = forward || (reverse && routes[to + ':' + from]);
    if (!clip && ['land', 'fall'].includes(from)) clip = animator.atlas.motion.movingLandingClips?.[to];
    if (!clip || !animator.animations[clip]) return null;
    const restBridge = usesHeliaContacts(animator) && (from === 'idle' || to === 'idle');
    if (Math.round(phase * 2) % 2) {
        if (animator.animations[clip + '-b']) clip += '-b';
        else if (restBridge && from === 'idle' && animator.animations[routes[to + ':idle'] + '-b']) {
            clip = routes[to + ':idle'] + '-b';
            reverse = true;
        }
    }
    return { from, to, clip, reverse, restBridge, elapsed: 0, duration: Math.min(BRIDGE_SECONDS, animator.duration(clip)) };
}

function playBridge(animator, transfer, dt) {
    animator.play(transfer.clip);
    animator.setPlaybackRate(1);
    if (usesHeliaContacts(animator) && !animator.previousSample) {
        const previous = transfer.elapsed / transfer.duration;
        animator.seek(transfer.reverse ? 1 - previous : previous);
        animator.captureStep();
    }
    transfer.elapsed = Math.min(transfer.duration, transfer.elapsed + dt);
    const progress = transfer.elapsed + 1e-8 >= transfer.duration ? 1 : transfer.elapsed / transfer.duration;
    animator.seek(transfer.reverse ? 1 - progress : progress);
    return progress >= 1;
}

function playStride(animator, gait, dt, offset) {
    const switching = GAITS.has(animator.animationName) && usesHeliaContacts(animator);
    animator.play(gait);
    const cycles = Math.max(1, Number(animator.animation.cycleCount) || 1);
    const frames = animator.currentFrames().length;
    animator.setPlaybackRate(Math.max(.25, animator.locomotionFrequency * frames / (animator.animation.fps * cycles)));
    if (offset || (switching && !animator.previousSample)) {
        const advance = animator.locomotionFrequency * dt;
        if (!animator.previousSample) {
            animator.seekLoop((animator.locomotionPhase - advance + offset) / cycles);
            animator.captureStep();
        }
        offset -= Math.max(-advance, Math.min(advance * .8, offset));
    }
    animator.seekLoop((animator.locomotionPhase + offset) / cycles);
    return offset;
}

export default class WorldLocomotion {
    #actor;
    #lastPose;
    #handoff;
    #plant;

    constructor(actor) {
        this.#actor = actor;
        this.heading = actor.direction;
        this.facing = actor.facing;
        this.presented = 'idle';
        this.contact = null;
        this.stride = 0;
        this.poseOffset = 0;
        this.transfer = null;
        this.pending = null;
        this.wait = 0;
        this.turnTime = 0;
        this.poseHeading = null;
        this.reversalSign = 1;
        this.turnProgress = 0;
    }

    settle(animator, dt) {
        if (!GAITS.has(this.presented) || animator.animationName !== this.presented
            || !usesHeliaContacts(animator) || !animator.atlas.motion.transitionClips?.[this.presented + ':idle']) return false;
        const phase = animator.continuousProgress();
        const gap = Math.round(phase * 2) / 2 - phase;
        if (Math.abs(gap) < 1e-8) return false;
        const step = Math.max(-SETTLE_RATE * dt, Math.min(SETTLE_RATE * dt, gap));
        animator.seekLoop(phase + step);
        if (animator.previousSample) animator.previousSample.clockDistance = step * animator.currentFrames().length;
        this.poseOffset = phaseOffset(phase + step, animator.locomotionPhase);
        return true;
    }

    turnPose(previous, target, dt) {
        const from = DIRECTIONS.indexOf(this.poseHeading ?? previous);
        const offset = (DIRECTIONS.indexOf(target) - from + 8) % 8;
        const delta = offset === 4 ? 4 * this.reversalSign : offset > 4 ? offset - 8 : offset;
        this.turnProgress += dt * TURN_SECTORS_PER_SECOND;
        const steps = Math.min(Math.abs(delta), Math.floor(this.turnProgress + 1e-6));
        const pose = DIRECTIONS[(from + Math.sign(delta) * steps + 8) % 8];
        if (steps) this.reversalSign = -Math.sign(delta);
        this.turnProgress = pose === target ? 0 : this.turnProgress - steps;
        this.poseHeading = pose === this.heading ? null : pose;
    }

    orient(dx, dz, dt, moving) {
        const actor = this.#actor;
        const animator = actor.animator;
        const previous = this.heading;
        const helia = usesHeliaContacts(animator);
        if (moving) {
            this.heading = travelHeading(this.heading, actor.moveDirection, dx, dz, dt, this.turnTime > 0);
            this.facing = directionProfile(this.heading).horizontalSign || this.facing;
            const fromRest = !this.poseHeading && REST.has(this.#lastPose?.action);
            if (!helia || (!this.turnTime && !fromRest)) {
                this.poseHeading = null;
                this.reversalSign = this.heading === 's' ? -this.facing : this.facing;
            } else if (previous !== this.heading || this.poseHeading) {
                const target = previous === this.heading ? this.heading
                    : travelHeading(previous, actor.moveDirection, dx, dz, dt, false);
                this.turnPose(previous, target, dt);
            }
            this.turnTime = .10;
        } else {
            this.turnTime = Math.max(0, this.turnTime - dt);
            if (this.poseHeading && (dx !== 0 || dz !== 0)) this.turnPose(previous, this.heading, dt);
            else this.turnProgress = 0;
        }
        if (actor.direction !== this.heading) actor.setDirection(this.heading);
        actor.setFacing(this.facing);
        const pose = this.poseHeading ?? this.heading;
        if (animator.direction !== pose) animator.setDirection(pose);
        if (animator.previousSample) return;
        const continuing = moving && previous === this.heading && animator.animationName === this.presented;
        const reoriented = helia && (GAITS.has(animator.animationName) || animator.animationName === this.transfer?.clip);
        if (continuing || reoriented) animator.captureStep();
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
        const x = origin.x + dx * fraction;
        const entering = this.#plant?.gait !== gait || this.#plant?.heading !== this.heading;
        this.#plant = { gait, heading: this.heading, support: half % 2, x, entering };
        this.contact = {
            gait, support: half % 2,
            x: x - side * .11 * dz / distance,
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
            if (gait === active.from || (active.restBridge && active.to === 'idle' && GAITS.has(gait))) {
                this.transfer = { ...active, from: active.to, to: active.from, reverse: !active.reverse,
                    elapsed: active.duration - active.elapsed };
            } else if (gait === 'idle' || active.to === 'idle') {
                this.presented = active.elapsed * 2 < active.duration ? active.from : active.to;
                this.transfer = null;
            }
            if (this.transfer) return;
        }
        if (this.presented === gait) return;
        const phase = animator.locomotionPhase + this.poseOffset;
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

    sampleHandoff(alpha = 1) {
        const change = this.#handoff;
        if (!change) return null;
        const t = Math.min(1, (change.elapsed + change.step * alpha) / BRIDGE_SECONDS);
        if (t >= 1) return null;
        return { ...change, weight: 1 - t * t * (3 - 2 * t) };
    }

    samplePlant(alpha = 1) {
        const plant = this.#plant;
        if (!plant) return null;
        const { position, previousRenderPose } = this.#actor;
        const x = previousRenderPose.x + (position.x - previousRenderPose.x) * alpha;
        return { gait: plant.gait, heading: plant.heading, support: plant.support, entering: plant.entering, distanceX: x - plant.x };
    }

    advance(animator, state, dt, distance) {
        const tracked = this.follow(animator, state, dt, distance);
        if (!usesHeliaContacts(animator)) {
            this.#plant = null;
            return tracked;
        }
        const previous = this.#lastPose;
        const action = animator.animationName;
        const striding = tracked && GAITS.has(action);
        if (this.#plant && (!striding || !this.stride || this.poseOffset || this.#plant.gait !== action
            || this.#plant.heading !== animator.direction || this.#plant.heading !== this.heading)) this.#plant = null;
        const launch = !tracked && state === 'takeoff';
        if (previous && ((striding && GAITS.has(previous.action) && previous.action !== action) || launch)) {
            this.#handoff = { ...previous, launch, elapsed: 0, step: dt };
        } else if (this.#handoff) {
            const change = this.#handoff;
            change.elapsed += change.step;
            change.step = dt;
            if (change.elapsed >= BRIDGE_SECONDS || !(change.launch ? launch : striding)) this.#handoff = null;
        }
        this.#lastPose = tracked ? { action, ...animator.sample() } : null;
        return tracked;
    }

    follow(animator, state, dt, distance) {
        this.contact = null;
        const actor = this.#actor;
        const missingSkid = state === 'skid' && !animator.animations.skid;
        if (!actor.grounded || !animator.atlas.motion?.locomotionProfile || !(GAITS.has(state) || REST.has(state) || missingSkid)) {
            this.presented = state;
            this.heading = actor.direction;
            this.facing = actor.facing;
            if (this.poseHeading && animator.direction !== this.heading) animator.setDirection(this.heading);
            this.poseHeading = null;
            this.turnProgress = 0;
            this.transfer = this.pending = null;
            this.turnTime = 0;
            this.stride = 0;
            this.poseOffset = 0;
            return false;
        }
        const dx = actor.position.x - actor.previousRenderPose.x;
        const dz = actor.position.z - actor.previousRenderPose.z;
        const moving = GAITS.has(state) && dt > 0 && distance > .08 * dt && distance <= Math.min(4, 16 * dt);
        const gait = moving ? state : 'idle';
        const starting = moving && !this.stride && !this.transfer && !this.turnTime && !this.poseOffset;
        this.orient(dx, dz, dt, moving);
        animator.spriteMotionTransition = null;
        animator.locomotionFrequency = 0;
        if (moving) {
            if (starting) animator.locomotionPhase = Math.round(animator.locomotionPhase) % 8;
            this.step(animator, gait, dt, distance, dx, dz);
        } else {
            this.stride = 0;
            if (!this.transfer && this.settle(animator, dt)) return true;
        }
        this.select(animator, gait, dt);
        if (this.transfer && !animator.animations[this.transfer.clip]) {
            this.presented = gait;
            this.transfer = null;
        }
        if (this.transfer) {
            this.poseOffset = 0;
            if (playBridge(animator, this.transfer, dt)) {
                this.presented = this.transfer.to;
                if (usesHeliaContacts(animator) && GAITS.has(this.presented)) {
                    this.poseOffset = phaseOffset(this.transfer.clip.endsWith('-b') ? .5 : 0, animator.locomotionPhase);
                }
                this.transfer = null;
            }
        } else if (GAITS.has(this.presented)) {
            this.poseOffset = playStride(animator, this.presented, dt, this.poseOffset);
        } else {
            this.poseOffset = 0;
            animator.play(REST.has(state) ? state : 'idle');
            animator.setPlaybackRate(1);
            animator.update(dt);
        }
        animator.presentedMotionState = this.presented;
        animator.motionHeading = this.heading;
        return true;
    }
}
