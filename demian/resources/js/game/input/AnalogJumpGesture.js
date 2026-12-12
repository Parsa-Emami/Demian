export const UP_JUMP_ENTER = .50;
export const UP_JUMP_REARM = .25;

export default class AnalogJumpGesture {
    constructor() { this.reset(); }

    update(vector) {
        const { x, z } = vector;
        if (!Number.isFinite(x) || !Number.isFinite(z)) {
            this.reset();
            return;
        }
        if (z >= -UP_JUMP_REARM) this.latched = false;
        if (!this.latched && z <= -UP_JUMP_ENTER) {
            this.latched = true;
            this.pending ??= { x: Math.max(-1, Math.min(1, x)) };
        }
    }

    take(consume = true) {
        const pending = this.pending;
        if (consume) this.pending = null;
        return pending;
    }

    reset({ preservePending = false } = {}) {
        this.latched = false;
        if (!preservePending) this.pending = null;
    }

    clearPending() { this.pending = null; }
}
