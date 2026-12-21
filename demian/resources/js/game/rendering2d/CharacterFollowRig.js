import { point2 } from '../runtime/d2d/GroundVector.js';

const TELEPORT_DISTANCE = 4;
const LOOK_AHEAD_SECONDS = .145;
const MAX_LEAD = 1.1;

function viewSpan(size, scale) {
    return size > 0 && scale > 0 ? size / scale : Infinity;
}

export default class CharacterFollowRig {
    constructor() {
        this.reset();
    }

    reset(position = null) {
        this.previous = position ? point2(position) : null;
        this.anchor = this.previous && { ...this.previous };
        this.lead = { x: 0, z: 0 };
    }

    sample(position, dt, { reducedMotion = false, viewportWidth, viewportHeight, pixelsPerUnit } = {}) {
        const point = point2(position ?? {});
        const dx = point.x - (this.previous?.x ?? point.x);
        const dz = point.z - (this.previous?.z ?? point.z);
        const distance = Math.hypot(dx, dz);
        if (!this.previous || distance > TELEPORT_DISTANCE) {
            this.reset(point);
            return { ...point, immediate: true };
        }

        const delta = Number.isFinite(dt) ? Math.max(0, dt) : 0;
        if (!delta && !reducedMotion) return { ...this.anchor, immediate: false };

        const width = viewSpan(viewportWidth, pixelsPerUnit);
        const height = viewSpan(viewportHeight, pixelsPerUnit);
        const limit = Math.min(MAX_LEAD, Math.min(width, height) * .065);
        if (reducedMotion || delta > .15) {
            this.lead.x = this.lead.z = 0;
        } else {
            const scale = distance ? Math.min(LOOK_AHEAD_SECONDS / delta, limit / distance) : 0;
            const reversing = dx * this.lead.x + dz * this.lead.z < 0;
            const rate = reversing ? 14 : distance ? 8 : 12;
            const mix = 1 - Math.exp(-rate * delta);
            this.lead.x += (dx * scale - this.lead.x) * mix;
            this.lead.z += (dz * scale - this.lead.z) * mix;
            const length = Math.hypot(this.lead.x, this.lead.z);
            if (length > limit) {
                this.lead.x *= limit / length;
                this.lead.z *= limit / length;
            }
        }

        const offsetX = point.x + this.lead.x - this.anchor.x;
        const offsetZ = point.z + this.lead.z - this.anchor.z;
        const radiusX = Math.min(.4, width * .021);
        const radiusZ = Math.min(.35, height * .019);
        const extent = Math.hypot(offsetX / radiusX, offsetZ / radiusZ);
        if (extent > 1) {
            const overflow = 1 - 1 / extent;
            this.anchor.x += offsetX * overflow;
            this.anchor.z += offsetZ * overflow;
        }
        this.previous = point;
        return { ...this.anchor, immediate: false };
    }
}
