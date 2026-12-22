import { groundDistance as distance, point2 } from '../../../runtime/d2d/GroundVector.js';

const ROAM_OFFSETS = [[2.7, .8], [3, -2.6], [-2.3, -3.2], [-3.4, 1.5], [.4, 3.4]];
const FOLLOW_OFFSETS = [[0, 1.65], [-1.65, 0], [1.65, 0], [0, -1.65]];
const PATH_INTERVAL = .22;

export default class GroundCompanion {
    constructor(grid, home, owner = null, trail = false) {
        this.trail = trail;
        this.grid = grid;
        this.home = point2(home);
        const spawn = owner ?? home;
        this.position = this.walkablePoint({ x: spawn.x + 1.25, z: spawn.z + .9 });
        this.lastOwner = owner ? point2(owner) : null;
        this.forward = { x: 0, z: 1 };
        this.route = [];
        this.nextRoam = 0;
        this.wait = 1.1;
        this.repathIn = 0;
        this.following = false;
    }

    walkablePoint(point) {
        const cell = this.grid.nearestWalkable(this.grid.worldToCell(point, { clamp: false }), 4);
        return cell && this.grid.cellToWorld(cell);
    }

    setTarget(target) {
        if (!target || distance(this.position, target) < .2) return false;
        if (this.grid.lineWalkable(this.position, target)) {
            this.route = [target];
            return true;
        }
        const route = this.grid.findPath(this.position, target, { smooth: false, maxIterations: 2400 });
        if (route.length < 2 || !this.grid.lineWalkable(this.position, route[1])) return false;
        this.route = route.slice(1);
        return true;
    }

    overlapsOwner(point, owner) {
        return Math.abs(point.x - owner.x) < .9 && point.z - owner.z < (this.trail ? 1.15 : .55);
    }

    chooseTarget(owner, forward) {
        if (owner) {
            const preferredSide = this.position.x < owner.x - .65 ? -1 : 1;
            const flank = side => ({ x: owner.x + side * 1.55, z: owner.z + .6 - forward.z * .25 });
            const behind = { x: owner.x - forward.x * 1.65, z: owner.z - forward.z * 1.65 };
            const candidates = [flank(preferredSide), flank(-preferredSide), behind,
                ...FOLLOW_OFFSETS.map(([dx, dz]) => ({ x: owner.x + dx, z: owner.z + dz }))];
            if (this.trail) candidates.unshift({ x: behind.x + preferredSide * 1.14 * Math.abs(forward.z),
                z: behind.z + .55 * Math.abs(forward.x) });
            for (const point of candidates) {
                const target = this.walkablePoint(point);
                if (!target || (this.trail && this.overlapsOwner(target, owner))) continue;
                if (distance(target, owner) >= 1.05 && this.setTarget(target)) break;
            }
            return;
        }
        if (this.route.length || this.wait > 0) return;
        const [dx, dz] = ROAM_OFFSETS[this.nextRoam];
        this.nextRoam = (this.nextRoam + 1) % ROAM_OFFSETS.length;
        const target = this.walkablePoint({ x: this.home.x + dx, z: this.home.z + dz });
        this.wait = this.setTarget(target) ? 1.6 : .7;
    }

    step(deltaTime, owner, facing = this.forward) {
        if (!this.position) return;
        const relocated = owner && this.lastOwner && distance(owner, this.lastOwner) > 5;
        if (relocated) {
            const arrival = this.walkablePoint({ x: owner.x + 1.25, z: owner.z + .9 });
            if (arrival) this.position = arrival;
            this.relocated();
        }
        if (relocated || Boolean(owner) !== Boolean(this.lastOwner)) {
            this.route = [];
            this.repathIn = 0;
            this.wait = 1.25;
            this.following = false;
        }
        this.lastOwner = owner ? point2(owner) : null;
        const gap = owner ? distance(this.position, owner) : 0;
        const obscured = owner && this.overlapsOwner(this.position, owner);
        this.following = Boolean(owner) && (obscured || gap > (this.following ? 1.55 : 2.05));
        if (owner && !this.following) this.route = [];

        if (!this.route.length) this.wait -= deltaTime;
        this.repathIn -= deltaTime;
        if (this.repathIn <= 0 && (!owner || this.following)) {
            this.repathIn = PATH_INTERVAL;
            this.chooseTarget(owner, facing);
        }

        const waypoint = this.route[0];
        let speed = 0;
        let travelledDistance = 0;
        if (waypoint) {
            const remaining = distance(this.position, waypoint);
            const strideSpeed = this.following ? Math.min(10.5, 1.8 + gap * 2.0) : 2.25;
            travelledDistance = Math.min(remaining, strideSpeed * deltaTime);
            if (remaining > 0) {
                this.forward = { x: (waypoint.x - this.position.x) / remaining,
                    z: (waypoint.z - this.position.z) / remaining };
                this.position = { x: this.position.x + this.forward.x * travelledDistance,
                    z: this.position.z + this.forward.z * travelledDistance };
                speed = strideSpeed;
            }
            if (travelledDistance >= remaining - 1e-6) this.route.shift();
        }
        this.moving = speed > 0;
        this.afterStep(speed, travelledDistance, deltaTime);
    }

    relocated() {}

    afterStep() {}
}
