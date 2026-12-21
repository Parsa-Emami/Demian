import { GroundVector, clamp, lerp } from '../runtime/d2d/GroundVector.js';
import { approachRate, carriedJumpSpeed, steeringRate, travelHeading, usesHeliaWorldMotion, usesWeightedTravel } from './motion/HeliaWorldMotion.js';
import CharacterActionBuffer, { IMPULSE_ACTIONS } from './CharacterActionBuffer.js';
import SpriteAnimator from './SpriteAnimator.js';
import CharacterAbilityController from './abilities/CharacterAbilityController.js';
import {
    directionFromVector,
    directionProfile,
} from './DirectionResolver.js';
import { WORLD_CONFIG } from '../world/WorldConfig.js';
import { characterFrameWorldSize } from './CharacterVisualContract.js';
import { captureCharacterStep } from './CharacterRenderState.js';
import { CHARACTER_JUMP_TUNING, characterGravity, groundLocomotionState, isInterruptibleRecovery } from './CharacterLocomotionModel.js';
import {
    advanceCharacterAnimation,
    characterJumpPose,
    sharesLocomotionPhase,
    characterPresentationPose,
} from './CharacterMotionProfile.js';

const LOCKED_ACTIONS = new Set([
    'win',
    'celebrate',
    'dash',
    'slide',
    'dodge',
    'dance',
    'guitar',
    'wave',
    'salute',
    'spin',
    'crouch',
    'laugh',
    'pose',
    'sleep',
    'taunt',
    'land',
    'skid',
    'turn',
    'blink',
    'ready',
]);

const ACTIONS = Object.freeze([
    { name: 'win', duration: 1.3, velocityRetention: 0.05 },
    { name: 'celebrate', duration: 1.8, velocityRetention: 0.04 },
    { name: 'dash', duration: 0.42, impulse: 12.8 },
    { name: 'slide', duration: 0.58, impulse: 9.7 },
    { name: 'dodge', duration: 0.62, impulse: 8.8, reverse: true },
    { name: 'dance', duration: 2.15, velocityRetention: 0.02 },
    { name: 'guitar', duration: 2.25, velocityRetention: 0.01 },
    { name: 'wave', duration: 1.35, velocityRetention: 0.02 },
    { name: 'salute', duration: 1.05, velocityRetention: 0.02 },
    { name: 'spin', duration: 1.02, velocityRetention: 0.04 },
    { name: 'crouch', duration: 1.1, velocityRetention: 0 },
    { name: 'laugh', duration: 1.55, velocityRetention: 0.02 },
    { name: 'pose', duration: 1.45, velocityRetention: 0.02 },
    { name: 'sleep', duration: 2.5, velocityRetention: 0 },
    { name: 'taunt', duration: 1.3, velocityRetention: 0.04 },
]);

const IDLE_VARIANTS = Object.freeze(['blink', 'breathe', 'ready']);
function damp(current, target, smoothing, deltaTime) {
    return lerp(current, target, 1 - Math.exp(-smoothing * deltaTime));
}

function cameraRelativeDirection(inputX, inputZ, basis, right, forward) {
    right.set(basis?.right?.x ?? 1, basis?.right?.z ?? 0).normalize();
    forward.set(basis?.forward?.x ?? 0, basis?.forward?.z ?? -1).normalize();
    return right.multiplyScalar(inputX).add(forward.multiplyScalar(-inputZ));
}

export default class SpriteCharacter {
    constructor({ character, texture = null, atlas, controlled = false, feedback = null, speech = null }) {
        this.character = character;
        this.atlas = atlas;
        this.abilityController = new CharacterAbilityController(atlas);
        this.position = new GroundVector();
        this.group = { position: this.position, visible: true };
        this.bodyRoot = { position: { y: 0 } };
        this.inputRight = new GroundVector();
        this.inputForward = new GroundVector();
        this.steering = new GroundVector();
        this.speech = speech;
        this.feedback = feedback;
        this.velocity = new GroundVector();
        this.desiredVelocity = new GroundVector();
        this.moveDirection = new GroundVector();
        this.lastMoveDirection = new GroundVector(1, 0);
        this.actionDirection = new GroundVector(1, 0);
        this.jumpDirection = new GroundVector(1, 0);
        this.zeroVelocity = new GroundVector();
        this.isPlayerControlled = Boolean(controlled);
        this.movementResolver = null;
        this.colliderRadius = 0.72;

        this.state = 'idle';
        this.previousState = null;
        this.stateLock = 0;
        this.stateTime = 0;
        this.presentationTime = 0;
        this.direction = 'e';
        this.facing = 1;
        this.horizontalMotion = 0;
        this.depthMotion = 0;

        this.jumpVelocity = 0;
        this.grounded = true;
        this.wasGrounded = true;
        this.coyoteTimer = 0.1;
        this.jumpBufferTimer = 0;
        this.skidArmed = false;
        this.idleVariantTimer = 2.6 + Math.random() * 1.8;
        this.dashCooldown = 0;
        this.actionCooldown = 0;
        this.actionDuration = 0;
        this.actionBuffer = new CharacterActionBuffer();

        this.introClock = 0;
        this.introStep = 0;
        this.introActive = this.isPlayerControlled;

        const settings = character.settings ?? {};
        this.signatureAction = typeof settings.signature_action === 'string' ? settings.signature_action : null;
        this.signatureActionTimer = this.initialSignatureActionDelay();
        this.walkSpeed = Number(settings.walk_speed ?? 3.2);
        this.runSpeed = Number(settings.run_speed ?? 6.2);
        this.sprintSpeed = Number(settings.sprint_speed ?? this.runSpeed * 1.1);
        this.jumpForce = Number(settings.jump_force ?? 6.5);
        this.gravity = Number(settings.gravity ?? 17.5);
        // Every world entity uses one canonical visual footprint. Database scale
        // values from older versions must not make the selected player smaller
        // or larger than the NPC representation of another character.
        this.scaleFactor = 1;
        this.bounds = { minX: -WORLD_CONFIG.bounds.x, maxX: WORLD_CONFIG.bounds.x, minZ: -WORLD_CONFIG.bounds.z, maxZ: WORLD_CONFIG.bounds.z };
        this.airControl = Number(settings.air_control ?? 0.46);
        this.minimumJumpSpeed = Number(settings.minimum_jump_speed ?? this.walkSpeed * 0.9);

        this.texture = texture;
        this.applyAtlasVisualMetrics(atlas);
        this.animator = new SpriteAnimator(atlas);
        this.animator.play('idle');

        this.visual = {
            width: 1,
            height: 1,
            bob: 0,
            tilt: 0,
            x: 0,
            y: 0,
        };
    }

    applyAtlasVisualMetrics(atlas) {
        const worldDisplay = WORLD_CONFIG.characterDisplay ?? {};
        const atlasDisplay = atlas?.display ?? {};
        const metrics = characterFrameWorldSize(atlas, {
            worldWidth: Number(atlasDisplay.worldWidth ?? worldDisplay.worldWidth ?? 3.75),
            worldHeight: Number(atlasDisplay.worldHeight ?? worldDisplay.worldHeight ?? 3.75),
        });
        this.bodyWorldWidth = metrics.bodyWidth;
        this.bodyWorldHeight = metrics.bodyHeight;
        this.baseWidth = metrics.frameWidth;
        this.baseHeight = metrics.frameHeight;
        return metrics;
    }

    replaceVisualAssets(texture, atlas) {
        if (!texture || !atlas) {
            throw new TypeError('Character visual assets require a texture and atlas.');
        }

        const next = new SpriteAnimator(atlas);
        next.adoptPlaybackFrom(this.animator);
        const previousTexture = this.texture;
        this.applyAtlasVisualMetrics(atlas);
        this.atlas = atlas;
        this.animator = next;
        this.texture = texture;
        if (previousTexture !== texture) previousTexture?.dispose();
    }

    setPlayerControlled(controlled, { playIntro = false } = {}) {
        this.isPlayerControlled = Boolean(controlled);
        this.feedback?.clear();
        this.actionBuffer?.clear();
        this.movementResolver = null;
        this.colliderRadius = 0.72;
        this.presentationTime = Math.max(this.presentationTime, 0.62);

        if (!this.isPlayerControlled) {
            this.introActive = false;
        } else if (playIntro) {
            this.introClock = 0;
            this.introStep = 0;
            this.introActive = true;
        }
    }

    setWorldBounds(bounds) {
        if (!bounds) {
            return;
        }

        if ([bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ].every(Number.isFinite)) {
            this.bounds.minX = Number(bounds.minX);
            this.bounds.maxX = Number(bounds.maxX);
            this.bounds.minZ = Number(bounds.minZ);
            this.bounds.maxZ = Number(bounds.maxZ);
            return;
        }
        const x = Math.max(1, Number(bounds.x) || WORLD_CONFIG.bounds.x);
        const z = Math.max(1, Number(bounds.z) || WORLD_CONFIG.bounds.z);
        this.bounds = { minX: -x, maxX: x, minZ: -z, maxZ: z };
    }

    setMovementResolver(resolver, { radius = this.colliderRadius } = {}) {
        if (resolver !== null && typeof resolver !== 'function') {
            throw new TypeError('Movement resolver must be a function or null.');
        }

        this.movementResolver = resolver;
        this.colliderRadius = Math.max(0.1, Number(radius) || this.colliderRadius);
    }

    applyHorizontalMovement(deltaTime) {
        const start = { x: this.position.x, z: this.position.z };
        const target = {
            x: start.x + this.velocity.x * deltaTime,
            z: start.z + this.velocity.z * deltaTime,
        };

        if (!this.movementResolver) {
            this.position.x = target.x;
            this.position.z = target.z;
            this.constrainToWorld();
            return;
        }

        const result = this.movementResolver({
            from: start,
            target,
            radius: this.colliderRadius,
            entity: this,
        });

        if (!result?.position) {
            this.position.x = target.x;
            this.position.z = target.z;
            this.constrainToWorld();
            return;
        }

        this.position.x = result.position.x;
        this.position.z = result.position.z;
        if (result.blockedX) this.velocity.x = 0;
        if (result.blockedZ) this.velocity.z = 0;
        this.constrainToWorld();
    }

    initialSignatureActionDelay() {
        return 8.5 + Math.random() * 5.5;
    }

    maybePerformSignatureAction(deltaTime) {
        if (this.signatureAction !== 'guitar' || !this.grounded || this.stateLock > 0) {
            return;
        }

        if (!this.animator.has('guitar')) {
            return;
        }

        if (this.state !== 'idle') {
            this.signatureActionTimer = Math.min(this.signatureActionTimer, 5.5);
            return;
        }

        this.signatureActionTimer -= deltaTime;

        if (this.signatureActionTimer > 0) {
            return;
        }

        this.velocity.multiplyScalar(0.02);
        this.playLocked('guitar', 2.25);
        this.signatureActionTimer = this.initialSignatureActionDelay();
    }


    update(deltaTime, input, movementBasis) {
        captureCharacterStep(this);
        this.abilityController.update(deltaTime);
        this.stateLock = Math.max(0, this.stateLock - deltaTime);
        this.dashCooldown = Math.max(0, this.dashCooldown - deltaTime);
        this.actionCooldown = Math.max(0, this.actionCooldown - deltaTime);
        this.actionBuffer.update(deltaTime);
        const requestedAction = ['ability', ...ACTIONS.map(({ name }) => name)].find(name => input[name]);
        if (requestedAction) this.actionBuffer.push(requestedAction);
        this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - deltaTime);
        this.stateTime += deltaTime;
        this.presentationTime += deltaTime;
        this.wasGrounded = this.grounded;

        if (this.grounded) {
            this.coyoteTimer = CHARACTER_JUMP_TUNING.coyoteSeconds;
        } else {
            this.coyoteTimer = Math.max(0, this.coyoteTimer - deltaTime);
        }

        if (input.jump) {
            this.jumpBufferTimer = CHARACTER_JUMP_TUNING.bufferSeconds;
        }

        if (input.speak) {
            this.speech?.showRandom();
        }

        const rawMove = cameraRelativeDirection(input.x, input.z, movementBasis, this.inputRight, this.inputForward);
        const inputMagnitude = clamp(rawMove.length(), 0, 1);
        const hasMovement = inputMagnitude > 0.06;
        const world = usesHeliaWorldMotion(this.atlas);
        const weighted = usesWeightedTravel(this.atlas);
        const hasAction = Boolean(input.ability) || ACTIONS.some(({ name }) => Boolean(input[name]));

        if (hasMovement || hasAction || input.jump) {
            if (this.introActive) this.stateLock = 0;
            this.introActive = false;
        }
        if ((hasMovement || this.jumpBufferTimer > 0 || this.actionBuffer.remaining > 0) && isInterruptibleRecovery(this.state)) {
            this.stateLock = 0;
        }

        if (this.introActive) {
            this.updateIntro(deltaTime);
        }

        this.consumeBufferedJump(rawMove, inputMagnitude);
        const crawling = Boolean(input.crawl && this.grounded && this.animator.animations.crawl);

        if (this.grounded && this.stateLock <= 0) {
            const buffered = this.actionBuffer.take(this.actionCooldown <= 0);
            if (buffered) {
                if (world && hasMovement && IMPULSE_ACTIONS[buffered]) this.lastMoveDirection.copy(rawMove).normalize();
                this.handleActionInput({ [buffered]: true });
            }
        }

        const actionBlocksMovement = this.stateLock > 0 && (LOCKED_ACTIONS.has(this.state)
            || this.abilityController.active?.animation === this.state);
        const impulseAction = actionBlocksMovement && ['dash', 'dodge', 'slide'].includes(this.state);

        if (hasMovement && !actionBlocksMovement) {
            this.moveDirection.copy(rawMove).normalize();
            const directionAlpha = 1 - Math.exp(-18 * deltaTime);
            if (world) this.lastMoveDirection.copy(this.moveDirection);
            else this.lastMoveDirection.lerp(this.moveDirection, directionAlpha).normalize();
            this.actionDirection.copy(this.lastMoveDirection);

            if (!world || (!weighted && !this.grounded) || crawling) {
                this.setDirection(directionFromVector(this.moveDirection, this.direction, .055));
                if (Math.abs(this.moveDirection.x) > 0.12) this.setFacing(this.moveDirection.x > 0 ? 1 : -1);
            }

            const sprinting = !crawling && input.run && this.sprintInput(inputMagnitude);
            const targetSpeed = crawling ? 1.55 : sprinting
                ? this.sprintSpeed
                : input.run
                    ? this.runSpeed
                    : this.walkSpeed;

            this.desiredVelocity.copy(this.moveDirection).multiplyScalar(targetSpeed * inputMagnitude);
            const currentDirection = this.steering.copy(this.velocity);
            const turnDot = currentDirection.lengthSq() > 0.1
                ? currentDirection.normalize().dot(this.moveDirection)
                : 1;
            const groundedAcceleration = weighted && !crawling
                ? approachRate(this.speed(), targetSpeed * inputMagnitude, turnDot, sprinting)
                : turnDot < -0.25 ? 24 : sprinting ? 15 : 18;
            const accelerationRate = this.grounded
                ? groundedAcceleration
                : weighted ? steeringRate(this.jumpVelocity, this.jumpForce, this.airControl, turnDot)
                    : lerp(5.5, 10.5, this.airControl);
            const acceleration = 1 - Math.exp(-accelerationRate * deltaTime);
            this.velocity.lerp(this.desiredVelocity, acceleration);
            this.skidArmed = this.grounded && !crawling;
        } else if (impulseAction) {
            const drag = 1 - Math.exp(-3.1 * deltaTime);
            this.velocity.lerp(this.zeroVelocity, drag);
        } else {
            const brakingRate = actionBlocksMovement
                ? 25
                : this.grounded
                    ? 13.5
                    : weighted ? .28 : 0.72;
            const braking = 1 - Math.exp(-brakingRate * deltaTime);
            this.velocity.lerp(this.zeroVelocity, braking);

            if (
                !actionBlocksMovement &&
                this.skidArmed &&
                this.grounded &&
                this.speed() > this.runSpeed * 0.58
            ) {
                this.skidArmed = false;
                this.playLocked('skid', 0.24);
            }
        }

        this.horizontalMotion = damp(this.horizontalMotion, this.lastMoveDirection.x, 12, deltaTime);
        this.depthMotion = damp(this.depthMotion, this.lastMoveDirection.z, 12, deltaTime);

        const previousX = this.position.x, previousZ = this.position.z;
        this.applyHorizontalMovement(deltaTime);
        const dx = this.position.x - previousX;
        const dz = this.position.z - previousZ;
        const travelledDistance = Math.hypot(dx, dz);
        if (world && hasMovement && !actionBlocksMovement && (this.grounded || weighted) && !crawling) {
            const moving = !this.grounded || sharesLocomotionPhase(this.state, 'walk');
            const direction = travelHeading(this.direction, this.moveDirection, dx, dz, deltaTime, moving);
            this.setDirection(direction);
            const sign = directionProfile(direction).horizontalSign;
            if (sign) this.setFacing(sign);
        }
        this.updateJumpPhysics(deltaTime, input.jumpHeld);
        // A buffered press is consumed on the landing tick, before the recovery
        // clip can lock it out and let the short input buffer expire.
        this.consumeBufferedJump(rawMove, inputMagnitude);
        if ((hasMovement || this.actionBuffer.remaining > 0) && isInterruptibleRecovery(this.state)) this.stateLock = 0;

        if (this.stateLock <= 0) {
            this.selectLocomotionState(input, inputMagnitude, deltaTime, crawling);
            this.maybePerformSignatureAction(deltaTime);
        }

        const movementRatio = clamp(this.speed() / Math.max(this.runSpeed, 0.01), 0, 1.5);
        const braking = this.atlas.motion?.phaseAwareGroundStops && !hasMovement
            && this.grounded && ['walk', 'run', 'sprint', 'skid'].includes(this.state);
        advanceCharacterAnimation(this.animator, {
            state: braking ? 'idle' : this.state, movementRatio, deltaTime,
            jumpVelocity: this.jumpVelocity, jumpForce: this.jumpForce,
            physicsOwnsJumpHeight: Boolean(this.atlas.render?.physicsOwnsJumpHeight),
            movementSpeed: deltaTime > 0 ? travelledDistance / deltaTime : 0,
            travelledDistance, stateTime: this.stateTime, actionDuration: this.actionDuration,
        });
        this.feedback?.update(deltaTime, this);
        this.speech?.update(deltaTime);
        this.updatePresentation(deltaTime);
    }

    constrainToWorld() {
        const previousX = this.position.x;
        const previousZ = this.position.z;

        this.position.x = clamp(this.position.x, this.bounds.minX, this.bounds.maxX);
        this.position.z = clamp(this.position.z, this.bounds.minZ, this.bounds.maxZ);

        if (this.position.x !== previousX) {
            this.velocity.x = 0;
        }
        if (this.position.z !== previousZ) {
            this.velocity.z = 0;
        }
    }

    consumeBufferedJump(rawMove, inputMagnitude) {
        if (this.jumpBufferTimer <= 0 || this.coyoteTimer <= 0) return false;
        if (isInterruptibleRecovery(this.state)) this.stateLock = 0;
        if (this.stateLock > 0) return false;
        this.performJump(rawMove, inputMagnitude);
        this.jumpBufferTimer = 0;
        return true;
    }

    updateJumpPhysics(deltaTime, held = true) {
        if (this.grounded) {
            return;
        }

        this.jumpVelocity -= characterGravity(this.jumpVelocity, this.jumpForce, this.gravity, held) * deltaTime;
        this.jumpHeight += this.jumpVelocity * deltaTime;

        if (this.jumpHeight > 0) {
            return;
        }

        const impact = Math.abs(this.jumpVelocity);
        this.jumpHeight = 0;
        this.jumpVelocity = 0;
        this.grounded = true;
        this.coyoteTimer = CHARACTER_JUMP_TUNING.coyoteSeconds;
        const hardLanding = impact > this.jumpForce * 1.25;
        this.playLocked(hardLanding && this.animator.has('hard-landing') ? 'hard-landing' : 'land', hardLanding ? .28 : .18);
    }

    sprintInput(magnitude) {
        return magnitude > (usesHeliaWorldMotion(this.atlas) ? (this.state === 'sprint' ? .76 : .86) : .9);
    }

    selectLocomotionState(input, inputMagnitude, deltaTime, crawling = false) {
        if (!this.grounded) {
            this.setState(characterJumpPose(this.jumpVelocity, this.jumpForce).state);
            return;
        }

        const planarSpeed = this.speed();
        if (crawling) {
            this.setState(inputMagnitude > .06 && planarSpeed > .12 ? 'crawl' : 'crawl-idle');
            return;
        }
        const gait = groundLocomotionState(planarSpeed, this.state, {
            walkSpeed: this.walkSpeed, runSpeed: this.runSpeed,
            sprintAllowed: Boolean(input.run) && this.sprintInput(inputMagnitude),
        });
        this.setState(gait);
        if (gait !== 'idle') return;
        this.idleVariantTimer -= deltaTime;

        if (this.idleVariantTimer <= 0) {
            const available = IDLE_VARIANTS.filter((name) => this.animator.has(name));
            if (available.length > 0) {
                const name = available[Math.floor(Math.random() * available.length)];
                this.playLocked(name, Math.min(this.animator.duration(name), 0.9));
            }
            this.idleVariantTimer = 2.8 + Math.random() * 3.2;
        }
    }

    handleActionInput(input) {
        if (input.ability) {
            const ability = this.abilityController.activate({ grounded: this.grounded, locked: this.stateLock > 0 });
            if (ability) {
                this.velocity.set(0, 0);
                this.playLocked(ability.animation, ability.duration);
                this.feedback?.emit('ability', this);
                return;
            }
        }
        const action = ACTIONS.find(({ name }) => Boolean(input[name]));
        if (!action) {
            return;
        }

        if (['dash', 'slide', 'dodge'].includes(action.name)) {
            if (this.actionCooldown > 0) return;
            const timing = IMPULSE_ACTIONS[action.name];
            this.performImpulseAction(action.name, timing.duration, timing.speed, timing.reverse);
            this.actionCooldown = timing.duration + .16;
            return;
        }

        this.velocity.multiplyScalar(action.velocityRetention ?? 0.05);
        this.playLocked(action.name, action.duration);
    }

    performImpulseAction(name, duration, speed, reverse = false) {
        this.actionDirection.copy(this.lastMoveDirection);

        if (this.actionDirection.lengthSq() < 0.01) {
            this.actionDirection.set(this.facing, 0);
        }

        if (reverse) {
            this.actionDirection.multiplyScalar(-1);
        }

        this.actionDirection.normalize();
        this.velocity.copy(this.actionDirection).multiplyScalar(speed);
        this.setDirection(directionFromVector(this.actionDirection, this.direction));

        if (Math.abs(this.actionDirection.x) > 0.08) {
            this.setFacing(this.actionDirection.x >= 0 ? 1 : -1);
        }

        this.playLocked(name, duration);
        this.stateLock = duration;
        this.actionDuration = duration;
    }

    updateIntro(deltaTime) {
        this.introClock += deltaTime;

        if (this.introStep === 0 && this.introClock >= 0.4) {
            this.playLocked('ready', 0.75);
            this.introStep = 1;
            return;
        }
        if (this.introStep === 1 && this.introClock >= 1.35 && this.stateLock <= 0) {
            this.playLocked('wave', 0.9);
            this.introStep = 2;
            return;
        }
        if (this.introStep === 2 && this.introClock >= 2.5 && this.grounded && this.stateLock <= 0) {
            this.performJump(this.lastMoveDirection, 0.7);
            this.introStep = 3;
            return;
        }
        if (this.introStep === 3 && this.introClock >= 3.55 && this.grounded && this.stateLock <= 0) {
            this.playLocked('celebrate', 1.15);
            this.introStep = 4;
            return;
        }
        if (this.introStep === 4 && this.introClock >= 5.0) {
            this.introActive = false;
        }
    }

    performJump(rawMove = null, inputMagnitude = 0) {
        const requestedDirection = this.steering.copy(rawMove ?? this.zeroVelocity);

        if (requestedDirection.lengthSq() < 0.004) {
            requestedDirection.copy(this.velocity);
        }
        if (requestedDirection.lengthSq() < 0.004) {
            requestedDirection.copy(this.lastMoveDirection);
        }
        if (requestedDirection.lengthSq() < 0.004) {
            requestedDirection.set(this.facing, 0);
        }

        const weighted = usesWeightedTravel(this.atlas);
        if (weighted && this.speed() >= this.walkSpeed * .85) {
            requestedDirection.copy(this.velocity);
        }
        requestedDirection.normalize();
        this.jumpDirection.copy(requestedDirection);
        this.lastMoveDirection.copy(requestedDirection);
        this.actionDirection.copy(requestedDirection);
        this.setDirection(directionFromVector(requestedDirection, this.direction));

        if (Math.abs(requestedDirection.x) > 0.08) {
            this.setFacing(requestedDirection.x >= 0 ? 1 : -1);
        }

        const existingSpeed = this.speed();
        const requestedSpeed = inputMagnitude > .06 ? lerp(
            this.minimumJumpSpeed,
            this.runSpeed,
            clamp(inputMagnitude, 0, 1)
        ) : 0;
        const carrySpeed = weighted
            ? carriedJumpSpeed(existingSpeed, inputMagnitude, this.walkSpeed, this.sprintSpeed)
            : Math.max(existingSpeed, requestedSpeed);
        this.velocity.x = requestedDirection.x * carrySpeed;
        this.velocity.z = requestedDirection.z * carrySpeed;

        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpVelocity = this.jumpForce;
        this.stateLock = 0.08;
        this.setState('takeoff', true);
    }

    playLocked(animationName, minimumDuration = 0) {
        this.setState(animationName, true);
        this.stateLock = Math.max(minimumDuration, this.animator.duration(animationName));
    }

    setState(state, restart = false) {
        if (!restart && this.state === state) {
            return;
        }

        const previousState = this.state;
        this.previousState = previousState;
        this.state = state;
        this.stateTime = 0;
        this.actionDuration = 0;
        this.feedback?.emit(state, this);
        const groundTransition = this.atlas.motion?.phaseAwareGroundStops
            && ['idle', 'walk', 'run', 'sprint', 'skid'].includes(state);
        if (!groundTransition) {
            this.animator.play(state, {
                restart,
                preservePhase: !restart && sharesLocomotionPhase(previousState, state),
            });
        }
    }

    setDirection(direction) {
        if (!direction || this.direction === direction) {
            return;
        }

        this.direction = direction;
        this.animator.setDirection(direction);
    }

    setFacing(direction) {
        const nextFacing = direction >= 0 ? 1 : -1;
        if (this.facing === nextFacing) {
            return;
        }

        this.facing = nextFacing;
        this.animator.setFacing(nextFacing);
    }

    targetPresentation() {
        return characterPresentationPose({
            state: this.state,
            presentationTime: this.presentationTime,
            stateTime: this.stateTime,
            progress: this.animator.progress(),
            direction: this.direction,
            facing: this.facing,
            jumpVelocity: this.jumpVelocity,
            jumpForce: this.jumpForce,
            velocityX: this.velocity.x,
            depthMotion: this.depthMotion,
            horizontalMotion: this.horizontalMotion,
        });
    }

    updatePresentation(deltaTime) {
        const target = this.targetPresentation();
        const profile = directionProfile(this.direction);
        const motion = this.atlas.motion ?? {};
        const northSouthScale = Number(motion.northSouthScale ?? 0.92);
        const diagonalScale = Number(motion.diagonalScale ?? 0.97);
        const directionDepthScale = Number(motion.directionDepthScale ?? 0.08);

        if (profile.isVertical) {
            target.width *= northSouthScale;
        } else if (profile.isDiagonal) {
            target.width *= diagonalScale;
        }
        target.height *= 1 - profile.depthSign * directionDepthScale * 0.12;
        target.y += profile.depthSign * 0.025;

        if (this.atlas.render?.lockBodyScale) Object.assign(target, { width: 1, height: 1, bob: 0, tilt: 0, x: 0, y: 0 });
        const smoothing = this.state === 'dash' ? 22 : 16;
        this.visual.width = damp(this.visual.width, target.width, smoothing, deltaTime);
        this.visual.height = damp(this.visual.height, target.height, smoothing, deltaTime);
        this.visual.bob = damp(this.visual.bob, target.bob, 20, deltaTime);
        this.visual.tilt = damp(this.visual.tilt, target.tilt, 18, deltaTime);
        this.visual.x = damp(this.visual.x, target.x, 20, deltaTime);
        this.visual.y = damp(this.visual.y, target.y, 20, deltaTime);

    }

    focusPoint() {
        return { x: this.position.x, y: this.jumpHeight + this.bodyWorldHeight * 0.52, z: this.position.z };
    }

    get jumpHeight() { return this.bodyRoot.position.y; }
    set jumpHeight(value) { this.bodyRoot.position.y = value; }

    visualHeight() {
        return this.bodyWorldHeight;
    }

    speed() {
        return Math.hypot(this.velocity.x, this.velocity.z);
    }

    dispose() {
        this.abilityController.cancel();
        this.movementResolver = null;
        this.feedback?.clear();
        this.speech?.dispose();
        this.texture?.dispose();
        this.texture = null;
    }
}
