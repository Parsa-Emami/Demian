import { safeCameraDamping } from '../core/CameraDamping.js';
import { project, unproject } from '../runtime/d2d/World2D.js';
import CharacterFollowRig from './CharacterFollowRig.js';
function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
function point(value = {}) { return { x: Number(value.x) || 0, z: Number(value.z) || 0 }; }

/** World-space camera for deterministic top-down pixel rendering. */
export default class PixelCamera2D {
    constructor({ bounds, viewportWidth = 480, viewportHeight = 270, pixelsPerUnit = 10, smoothing = 9, pixelSnap = true } = {}) {
        this.bounds = bounds ?? { minX: -24, maxX: 24, minZ: -18, maxZ: 18 };
        this.viewportWidth = viewportWidth;
        this.viewportHeight = viewportHeight;
        this.pixelsPerUnit = pixelsPerUnit;
        this.targetPixelsPerUnit = pixelsPerUnit;
        this.smoothing = smoothing;
        this.insetTop = 0;
        this.insetBottom = 0;
        this.pixelSnap = pixelSnap;
        this.position = { x: 0, z: 0 };
        this.target = { x: 0, z: 0 };
    }

    resize(width, height) {
        this.viewportWidth = Math.max(1, Number(width) || 1);
        this.viewportHeight = Math.max(1, Number(height) || 1);
        this.clampTarget();
        return this;
    }

    get playfieldCenterY() { return (this.viewportHeight + this.insetTop - this.insetBottom) / 2; }
    get targetHalfHeight() { return (this.viewportHeight - this.insetTop - this.insetBottom) / (2 * this.targetPixelsPerUnit); }

    setVerticalInsets(top = 0, bottom = 0) {
        this.insetTop = clamp(top, 0, this.viewportHeight * .45);
        this.insetBottom = clamp(bottom, 0, this.viewportHeight * .25);
        this.clampTarget();
        return this;
    }

    setZoom(pixelsPerUnit, { immediate = false, minimum = 4, maximum = 32 } = {}) {
        this.targetPixelsPerUnit = clamp(Number(pixelsPerUnit) || 10, Math.max(.25, minimum), maximum);
        if (immediate) this.pixelsPerUnit = this.targetPixelsPerUnit;
        this.clampTarget();
        return this;
    }

    fitBounds(bounds = this.bounds, padding = 12, { immediate = true } = {}) {
        const worldWidth = Math.max(1, bounds.maxX - bounds.minX);
        const worldHeight = Math.max(1, bounds.maxZ - bounds.minZ);
        const scaleX = (this.viewportWidth - padding * 2) / worldWidth;
        const scaleY = (this.viewportHeight - padding * 2) / worldHeight;
        this.setZoom(Math.max(.25, Math.min(scaleX, scaleY)), { immediate, minimum: .25 });
        this.follow({ x: (bounds.minX + bounds.maxX) / 2, z: (bounds.minZ + bounds.maxZ) / 2 }, { immediate });
        return this;
    }

    follow(target, { immediate = false } = {}) {
        this.target = point(target);
        this.clampTarget();
        if (immediate) this.position = { ...this.target };
        return this;
    }

    jumpTo(target) {
        this.rig?.reset();
        return this.follow(target, { immediate: true });
    }

    followCharacter(position, deltaTime, {
        reducedMotion = false, changedActor = false, offset = 0,
        usableHeight = this.viewportHeight - this.insetTop - this.insetBottom,
    } = {}) {
        this.rig ??= new CharacterFollowRig();
        if (changedActor) this.rig.reset(position);
        const previousZ = this.target.z;
        const wasClamped = this.rig.anchor && this.rig.anchor.z - offset !== previousZ;
        const anchor = this.rig.sample(position, deltaTime, {
            reducedMotion, viewportWidth: this.viewportWidth, viewportHeight: usableHeight,
            pixelsPerUnit: this.targetPixelsPerUnit,
        });
        const immediate = reducedMotion || changedActor || anchor.immediate;
        if (immediate) this.pixelsPerUnit = this.targetPixelsPerUnit;
        this.follow({ x: anchor.x, z: anchor.z - offset }, { immediate });
        if (immediate) return this;
        let travelZ = this.rig.travelZ;
        if (travelZ > 0) {
            const edge = wasClamped ? this.target.z : this.bounds.maxZ - this.targetHalfHeight;
            travelZ = Math.min(travelZ, Math.max(0, edge - Math.max(previousZ, this.position.z)));
        } else if (travelZ < 0) {
            const edge = wasClamped ? this.target.z : this.bounds.minZ + this.targetHalfHeight;
            travelZ = Math.max(travelZ, Math.min(0, edge - Math.min(previousZ, this.position.z)));
        }
        return this.update(deltaTime, previousZ, travelZ);
    }

    update(deltaTime = 1 / 60, previousZ = this.target.z, travelZ = 0) {
        const alpha = safeCameraDamping(this.smoothing, deltaTime);
        this.pixelsPerUnit += (this.targetPixelsPerUnit - this.pixelsPerUnit) * alpha;
        const screenSpaceBlend = alpha * this.targetPixelsPerUnit / this.pixelsPerUnit;
        this.position.x += (this.target.x - this.position.x) * screenSpaceBlend;
        const centerZ = (previousZ + travelZ + this.target.z) * .5;
        this.position.z += travelZ;
        this.position.z += (centerZ - this.position.z) * screenSpaceBlend;
        return this;
    }

    clampTarget() {
        const halfWidth = this.viewportWidth / (2 * this.targetPixelsPerUnit);
        const halfHeight = this.targetHalfHeight;
        const minX = this.bounds.minX + halfWidth;
        const maxX = this.bounds.maxX - halfWidth;
        const minZ = this.bounds.minZ + halfHeight;
        const maxZ = this.bounds.maxZ - halfHeight;
        this.target.x = minX > maxX ? (this.bounds.minX + this.bounds.maxX) / 2 : clamp(this.target.x, minX, maxX);
        this.target.z = minZ > maxZ ? (this.bounds.minZ + this.bounds.maxZ) / 2 : clamp(this.target.z, minZ, maxZ);
    }

    worldToScreen(world) {
        return project(this, world);
    }

    screenToWorld(screen) {
        return unproject(this, screen);
    }

    worldRect(position, halfExtents) {
        const topLeft = this.worldToScreen({ x: position.x - halfExtents.x, z: position.z - halfExtents.z });
        const bottomRight = this.worldToScreen({ x: position.x + halfExtents.x, z: position.z + halfExtents.z });
        return {
            x: topLeft.x,
            y: topLeft.y,
            width: Math.max(1, bottomRight.x - topLeft.x),
            height: Math.max(1, bottomRight.y - topLeft.y),
        };
    }
}
