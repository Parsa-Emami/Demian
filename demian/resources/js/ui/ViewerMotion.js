import CanvasCharacterAvatar from '../game/characters/CanvasCharacterAvatar.js';
import { CHARACTER_MOVEMENT_SETTINGS as movement, characterGravity } from '../game/characters/CharacterLocomotionModel.js';

const STEP = 1 / 60;
const air = ['takeoff', 'jump', 'fall'];

export default class ViewerMotion {
    constructor(pack) {
        this.actor = new CanvasCharacterAvatar({ ...pack, player: true });
        this.gait = 'idle';
        this.height = this.velocity = this.speed = this.elapsed = this.landing = 0;
        this.canJump = air.every(name => this.actor.animator.has(name));
        this.turn('s', 0);
    }

    turn(view, sector) {
        const angle = sector * Math.PI / 4;
        this.requestedView = view;
        this.forward = { x: Math.sin(angle), z: Math.cos(angle) };
        if (this.speed > 0 && !this.height && this.actor.animator.worldLocomotion) return;
        this.faceRequestedView();
    }

    faceRequestedView() {
        const view = this.requestedView;
        this.actor.setDirection(view);
        this.actor.setFacing(view.includes('w') ? -1 : 1);
        this.actor.followGroundTravel();
    }

    jump() {
        if (!this.canJump || this.velocity || this.height || this.landing) return;
        this.velocity = movement.jump_force;
    }

    update(dt) {
        this.elapsed += Math.min(.1, Math.max(0, dt));
        while (this.elapsed >= STEP) {
            this.step();
            this.elapsed -= STEP;
        }
    }

    step() {
        const target = movement[this.gait + '_speed'] ?? 0;
        this.speed += Math.max(-.65, Math.min(.55, target - this.speed));
        const distance = this.speed * STEP;
        const { actor, forward } = this;
        const { x, z } = actor.position;
        if (this.height > 0 || this.velocity > 0) {
            this.velocity -= characterGravity(this.velocity, movement.jump_force, movement.gravity) * STEP;
            this.height = Math.max(0, this.height + this.velocity * STEP);
            if (!this.height) {
                this.landing = 6;
                this.velocity = 0;
            }
        }
        const gait = !this.speed ? 'idle' : this.speed <= movement.walk_speed ? 'walk'
            : this.speed <= movement.run_speed ? 'run' : 'sprint';
        const land = gait === 'idle' ? 'land' : 'land-' + gait;
        if (gait === 'idle' && !this.height && !this.landing &&
            (actor.direction !== this.requestedView || actor.animator.direction !== this.requestedView)) {
            this.faceRequestedView();
        }
        actor.sync({
            forward, position: { x: x + forward.x * distance, z: z + forward.z * distance },
            travelledDistance: distance, speed: this.speed, grounded: !this.height,
            jumpVelocity: this.velocity, jumpForce: movement.jump_force,
            motionState: this.landing && actor.animator.has(land) ? land : gait,
        }, STEP);
        actor.jumpHeight = this.height;
        if (this.landing) this.landing--;
    }
}
