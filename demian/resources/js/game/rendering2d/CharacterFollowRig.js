function clamp(value, limit) { return Math.max(-limit, Math.min(limit, value)); }
export default class CharacterFollowRig {
    constructor() { this.reset(); }
    reset(position = null) { this.previous = position ? { x: position.x, z: position.z } : null; this.anchor = this.previous ? { ...this.previous } : null; this.lead = { x: 0, z: 0 }; }
    sample(position, dt, { reducedMotion = false } = {}) {
        const point = { x: Number(position?.x) || 0, z: Number(position?.z) || 0 };
        const distance = this.previous ? Math.hypot(point.x - this.previous.x, point.z - this.previous.z) : Infinity;
        if (distance > 8) { this.reset(point); return { ...point, immediate: true }; }
        const delta = Math.max(0, Math.min(.1, dt)) || 0;
        if (!delta && !reducedMotion) return { ...this.anchor, immediate: false };
        const leadScale = distance && !reducedMotion ? Math.min(.16 / delta, 1.1 / distance) : 0;
        const alpha = 1 - Math.exp(-6 * delta);
        for (const axis of ['x', 'z']) {
            const desired = (point[axis] - this.previous[axis]) * leadScale;
            this.lead[axis] = reducedMotion ? 0 : this.lead[axis] + (desired - this.lead[axis]) * alpha;
            const focus = point[axis] + this.lead[axis], deadzone = axis === 'x' ? .5 : .35;
            this.anchor[axis] = focus - clamp(focus - this.anchor[axis], deadzone);
        }
        this.previous = point; return { ...this.anchor, immediate: false };
    }
}
