import { scorePath } from './LanternScore.js';

export default class MenuMusic {
    constructor(create = () => new Audio()) {
        this.create = create;
        this.enabled = true;
        this.inMenu = true;
        this.activated = false;
        this.hidden = false;
        this.disposed = false;
        this.track = null;
        this.attempt = 0;
    }

    mount(button) {
        this.button = button;
        if (button) button.disabled = false;
        this.render();
    }

    render() {
        if (!this.button) return;
        const playing = Boolean(this.track && !this.track.paused && this.enabled && this.inMenu && !this.hidden);
        this.button.setAttribute('aria-pressed', String(playing));
        this.button.setAttribute('aria-label', playing ? 'قطع موسیقی' : 'پخش موسیقی لابی');
    }

    sync({ enabled = this.enabled, inMenu = this.inMenu, hidden = this.hidden, gesture = false } = {}) {
        if (this.disposed) return;
        this.activated ||= gesture;
        this.enabled = enabled;
        this.inMenu = inMenu;
        this.hidden = hidden;
        if (!enabled || !inMenu || hidden || !this.activated) {
            this.attempt++;
            if (!inMenu && this.track?.networkState === 2 && this.track.currentTime === 0) this.release();
            else this.track?.pause();
            this.render();
            return;
        }
        try {
            if (!this.track) {
                this.track = this.create();
                this.track.loop = true;
                this.track.preload = 'none';
                this.track.volume = .58;
                const fallback = 'assets/lobby/nocturne.mp3';
                let original = Boolean(globalThis.navigator?.connection?.saveData);
                this.track.src = original ? fallback : scorePath('lobby');
                this.track.onplaying = this.track.onpause = () => this.render();
                this.track.onerror = () => {
                    if (!original) {
                        original = true;
                        this.track.src = fallback;
                        this.sync();
                        return;
                    }
                    this.release();
                    this.render();
                };
            }
            if (!this.track.paused) return;
            const ticket = ++this.attempt;
            Promise.resolve(this.track.play()).then(() => this.render(), () => {
                if (ticket === this.attempt) this.render();
            });
        } catch {
            this.release();
        }
        this.render();
    }

    toggle(settings) {
        const enable = !this.enabled || !this.track || this.track.paused;
        settings.update({ musicEnabled: enable });
        this.sync({ enabled: enable, gesture: true });
    }

    release() {
        const track = this.track;
        if (!track) return;
        this.track = null;
        this.attempt++;
        track.onplaying = track.onpause = track.onerror = null;
        track.pause();
        track.removeAttribute('src');
        track.load();
    }

    dispose() {
        this.disposed = true;
        this.button = null;
        this.release();
    }
}
