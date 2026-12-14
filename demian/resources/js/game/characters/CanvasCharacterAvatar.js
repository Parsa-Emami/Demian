import { HELIA_GOLDEN_PREVIEW } from './manifests/CharacterManifestRegistry.js';
import FrameAnimator from './FrameAnimator.js';
import { directionFromVector } from './DirectionResolver.js';
import {
    advanceCharacterAnimation,
    characterJumpPose,
    sharesLocomotionPhase,
    characterPresentationPose,
} from './CharacterMotionProfile.js';
import { CHARACTER_CANONICAL_BODY } from './CharacterVisualContract.js';
import { CHARACTER_MOVEMENT_SETTINGS, groundLocomotionState } from './CharacterLocomotionModel.js';
import { captureCharacterStep } from './CharacterRenderState.js';

function damp(current, target, smoothing, deltaTime) {
    const alpha = 1 - Math.exp(-Math.max(0, smoothing) * Math.max(0, deltaTime));
    return current + (target - current) * alpha;
}
 
export default class CanvasCharacterAvatar {
    constructor({ slug, image, atlas, player = false, sideView = false }) {
        this.slug = slug;
        this.texture = { image };
        this.atlas = atlas;
        this.position = { x: 0, z: 0 };
        this.group = { position: this.position };
        this.character = { slug, name: slug, settings: {} };
        this.isPlayerControlled = Boolean(player);
        this.sideView = sideView;
        this.animator = new FrameAnimator(atlas, { sideView });
        this.animator.play('idle');
        this.state = 'idle';
        this.previousState = 'idle';
        this.stateTime = 0;
        this.presentationTime = 0;
        this.direction = 'e';
        this.facing = 1;
        this.lastPosition = null;
        this.speedValue = 0;
        this.visual = { width: 1, height: 1, bob: 0, tilt: 0, x: 0, y: 0 };
    }

    chooseLocomotionState(actor, speed, controls) {
        if (actor?.airborne === true || actor?.grounded === false) {
            return characterJumpPose(actor?.jumpVelocity ?? actor?.velocityY ?? 0, actor?.jumpForce ?? 6.5).state;
        }
        if (actor?.motionState && this.animator.has(actor.motionState)) {
            if (actor.motionState === 'sprint' && controls?.run && !this.sideView && this.slug === 'helia'
                && this.atlas.meta?.artRevision === HELIA_GOLDEN_PREVIEW) {
                const magnitude = Math.hypot(controls.x ?? 0, controls.z ?? 0);
                return groundLocomotionState(magnitude * CHARACTER_MOVEMENT_SETTINGS.run_speed, this.state, {
                    sprintAllowed: true,
                });
            }
            return actor.motionState;
        }
        return groundLocomotionState(speed, this.state, {
            sprintAllowed: speed > (this.state === 'sprint' ? 6 : 6.6),
        });
    }

    sync(actor, deltaTime = 0, controls = null) {
        if (!actor) return this;
        captureCharacterStep(this);
        const previousFrameIndex = this.animator.frameIndex;
        const dt = Number.isFinite(Number(deltaTime)) ? Math.min(.25, Math.max(0, Number(deltaTime))) : 0;
        const nextPosition = actor.position ?? actor.group?.position ?? actor;
        const x = Number.isFinite(Number(nextPosition?.x)) ? Number(nextPosition.x) : this.position.x;
        const z = Number.isFinite(Number(nextPosition?.z)) ? Number(nextPosition.z) : this.position.z;
        this.position = { x, z };
        this.group.position = this.position;

        const explicitSpeed = Number.isFinite(Number(actor.speed));
        let speed = explicitSpeed ? Number(actor.speed) : NaN;
        if (!Number.isFinite(speed)) {
            const vx = Number(actor.velocity?.x) || 0;
            const vz = Number(actor.velocity?.z) || 0;
            speed = Math.hypot(vx, vz);
        }
        if (!explicitSpeed && (!Number.isFinite(speed) || speed <= 0) && this.lastPosition && dt > 0.0001) {
            const displacement = Math.hypot(x - this.lastPosition.x, z - this.lastPosition.z);
            speed = displacement <= 4 ? displacement / dt : 0;
        }
        this.speedValue = Number.isFinite(speed) ? speed : 0;
        this.lastPosition = { x, z };

        const forward = actor.forward ?? actor.lastMoveDirection ?? actor.velocity ?? { x: this.facing, z: 0 };
        const direction = directionFromVector(forward, this.direction, .055);
        this.direction = direction;
        this.animator.setDirection(direction);
        const fx = Number(forward?.x) || 0;
        if (Math.abs(fx) > 0.08) {
            this.facing = fx >= 0 ? 1 : -1;
            this.animator.setFacing(this.facing);
        }

        const nextState = this.chooseLocomotionState(actor, this.speedValue, controls);
        if (nextState !== this.state) {
            this.previousState = this.state;
            this.state = nextState;
            this.stateTime = 0;
            const motion = this.atlas.motion;
            const groundTransition = (motion?.phaseAwareGroundStops && ['idle', 'walk', 'run', 'sprint'].includes(nextState))
                || (motion?.phaseAwareGaitTransitions && sharesLocomotionPhase(this.previousState, nextState));
            if (!groundTransition) {
                this.animator.play(nextState, {
                    preservePhase: sharesLocomotionPhase(this.previousState, nextState),
                });
            }
        }

        this.stateTime += dt;
        this.presentationTime += dt;
        const movementRatio = Math.min(1.6, this.speedValue / 6.5);
        advanceCharacterAnimation(this.animator, {
            state: this.state, movementRatio, deltaTime: dt,
            jumpVelocity: actor.jumpVelocity ?? actor.velocityY ?? 0,
            jumpForce: actor.jumpForce ?? 6.5,
            physicsOwnsJumpHeight: Boolean(this.atlas.render?.physicsOwnsJumpHeight),
            movementSpeed: this.speedValue, travelledDistance: actor.travelledDistance ?? null,
            stateTime: this.stateTime, previousFrameIndex,
        });

        const target = characterPresentationPose({
            state: this.state,
            presentationTime: this.presentationTime,
            stateTime: this.stateTime,
            progress: this.animator.progress(),
            direction: this.direction,
            facing: this.facing,
            jumpVelocity: Number(actor.jumpVelocity ?? actor.velocityY ?? 0),
            jumpForce: Number(actor.jumpForce ?? 6.5),
            velocityX: Number(actor.velocity?.x) || 0,
        });

        if (this.atlas.render?.lockBodyScale) {
            Object.assign(target, { width: 1, height: 1, bob: 0, tilt: 0, x: 0, y: 0 });
        }

        this.visual.width = damp(this.visual.width, target.width, 16, dt);
        this.visual.height = damp(this.visual.height, target.height, 16, dt);
        this.visual.bob = damp(this.visual.bob, target.bob, 20, dt);
        this.visual.tilt = damp(this.visual.tilt, target.tilt, 18, dt);
        this.visual.x = damp(this.visual.x, target.x, 20, dt);
        this.visual.y = damp(this.visual.y, target.y, 20, dt);
        return this;
    }

    replaceVisualAssets(image, atlas) {
        const previous = this.animator;
        const next = new FrameAnimator(atlas, { sideView: this.sideView });
        next.adoptPlaybackFrom(previous);
        this.texture = { image };
        this.atlas = atlas;
        this.animator = next;
    }

    visualHeight() {
        return Number(this.atlas?.display?.worldHeight) || CHARACTER_CANONICAL_BODY.worldHeight;
    }
}
