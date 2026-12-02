export default class RunnerTouchGesture {
    constructor(canvas, canUse, onSwipe) {
        this.canvas = canvas;
        this.abort = new AbortController();
        const options = { signal: this.abort.signal };
        canvas.addEventListener('pointerdown', event => {
            if (!canUse() || event.pointerType !== 'touch' || this.pointer) return;
            this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, down: false };
            try { canvas.setPointerCapture(event.pointerId); } catch {}
        }, options);
        canvas.addEventListener('pointermove', event => {
            const pointer = this.pointer;
            if (!pointer || pointer.id !== event.pointerId || pointer.down || !canUse()) return;
            const dy = event.clientY - pointer.y;
            if (dy >= 26 && dy >= 1.2 * Math.abs(event.clientX - pointer.x)) {
                this.pending = pointer.down = true;
                onSwipe();
            }
        }, options);
        canvas.addEventListener('pointerup', event => {
            if (this.pointer?.id === event.pointerId) this.pointer = null;
        }, options);
        for (const name of ['pointercancel', 'lostpointercapture']) {
            canvas.addEventListener(name, event => {
                if (this.pointer?.id === event.pointerId) this.clear();
            }, options);
        }
        canvas.ownerDocument.addEventListener('visibilitychange', () => this.clear(), options);
    }

    consume() {
        const down = this.pending || this.pointer?.down;
        this.pending = false;
        return Boolean(down);
    }

    clear() {
        const pointer = this.pointer;
        this.pointer = null;
        this.pending = false;
        if (pointer && this.canvas.hasPointerCapture(pointer.id)) this.canvas.releasePointerCapture(pointer.id);
    }

    dispose() {
        this.clear();
        this.abort.abort();
    }
}
