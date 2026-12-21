import { clamp } from '../runtime/d2d/GroundVector.js';

export default class CameraGestures {
    constructor(canvas, camera, enabled, reducedMotion) {
        this.canvas = canvas;
        this.camera = camera;
        this.enabled = enabled;
        this.reducedMotion = reducedMotion;
        this.touches = new Map();
        this.listeners = {
            wheel: event => this.wheel(event),
            pointerdown: event => this.begin(event),
            pointermove: event => this.move(event),
            pointerup: event => this.end(event),
            pointercancel: event => this.end(event),
            lostpointercapture: event => this.end(event),
        };
        for (const [name, fn] of Object.entries(this.listeners)) {
            canvas.addEventListener(name, fn, { passive: false });
        }
    }

    active() { return this.camera.mode === 'FOLLOW' && this.enabled(); }

    wheel(event) {
        if (!this.active() || event.ctrlKey || !Number.isFinite(event.deltaY) || !event.deltaY) return;
        event.preventDefault();
        const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
        const factor = Math.exp(-clamp(event.deltaY * units, -300, 300) * .0009);
        this.camera.setMagnification(this.camera.zoomFactor * factor, this.reducedMotion());
    }

    distance() {
        const [a, b] = this.touches.values();
        return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    }

    begin(event) {
        if (event.pointerType !== 'touch' || !this.active() || this.touches.size >= 2) return;
        this.touches.set(event.pointerId, event);
        this.canvas.setPointerCapture?.(event.pointerId);
        if (this.touches.size === 2) {
            this.startDistance = this.distance();
            this.startFactor = this.camera.zoomFactor;
        }
    }

    move(event) {
        if (!this.touches.has(event.pointerId)) return;
        if (!this.active()) return this.cancel();
        this.touches.set(event.pointerId, event);
        if (this.touches.size !== 2 || this.startDistance < 1) return;
        event.preventDefault();
        this.camera.setMagnification(this.startFactor * this.distance() / this.startDistance, this.reducedMotion());
    }

    end(event) {
        this.touches.delete(event.pointerId);
    }

    cancel() {
        for (const id of this.touches.keys()) {
            if (this.canvas.hasPointerCapture?.(id)) this.canvas.releasePointerCapture(id);
        }
        this.touches.clear();
    }

    dispose() {
        this.cancel();
        for (const [name, fn] of Object.entries(this.listeners)) this.canvas.removeEventListener(name, fn);
    }
}
