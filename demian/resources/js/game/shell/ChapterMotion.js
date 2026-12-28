import { assignUiLayer, UI_LAYER } from '../ui/UiLayer.js';

const SETTLE = 'cubic-bezier(.18,.72,.24,1)';
const UNFOLD = [
    { opacity: .3, transform: 'scaleX(.55)' },
    { opacity: 1, transform: 'scaleX(1)' },
];

export default class ChapterMotion {
    constructor(root, host) {
        this.root = root;
        this.host = host;
        this.active = new Map();
        this.disposed = false;
        this.checkPreference = () => {
            if (!this.enabled()) this.cancel();
        };
        host.ownerDocument.addEventListener('visibilitychange', this.checkPreference);
    }

    enabled() {
        const { motion, qualityPreference, renderQuality } = this.root.dataset;
        return !this.disposed && !this.host.ownerDocument.hidden && motion === 'full'
            && !globalThis.navigator?.connection?.saveData
            && qualityPreference !== 'performance' && renderQuality !== 'economy';
    }

    play(target, cue, frames, duration, delay = 0, cleanup) {
        let animation;
        try {
            animation = target?.animate?.(frames, {
                id: 'demian-' + cue, duration, delay, easing: SETTLE, fill: 'backwards',
            });
        } catch {
            cleanup?.();
            return;
        }
        if (!animation?.finished?.then) {
            animation?.cancel?.();
            cleanup?.();
            return;
        }
        const release = () => {
            if (this.active.delete(animation)) cleanup?.();
        };
        this.active.set(animation, release);
        animation.finished.then(release, release);
    }

    enter(id, screen) {
        this.cancel();
        if (!this.enabled()) return;
        switch (id) {
            case 'cafe-menu':
                this.play(screen.querySelector('.lobby__intro .nocturne-seal'), 'starlight', UNFOLD, 560);
                screen.querySelectorAll('.nocturne-title path').forEach((letter, index) => {
                    this.play(letter, 'letter', [
                        { opacity: .15, transform: 'translateY(8px)' },
                        { opacity: 1, transform: 'translateY(0)' },
                    ], 460, 45 + index * 36);
                });
                break;
            case 'game-selection':
                screen.querySelectorAll('.demian-game__art').forEach((art, index) => {
                    this.play(art, 'print', [
                        { opacity: .38, transform: 'translateY(3%) scale(.97)' },
                        { opacity: 1, transform: 'translateY(0) scale(1)' },
                    ], 330, Math.min(index, 7) * 21);
                });
                break;
            case 'loading':
                this.play(screen.querySelector('[data-loading-insignia]'), 'ink', [
                    { strokeDasharray: '90 90', strokeDashoffset: 75, opacity: .45 },
                    { strokeDasharray: '90 90', strokeDashoffset: 0, opacity: 1 },
                ], 530);
                break;
            case 'pause':
                this.play(screen.querySelector('[data-pause-game-title]'), 'pause', [
                    { opacity: .4, transform: 'translateY(-7px)' },
                    { opacity: 1, transform: 'translateY(0)' },
                ], 290, 40);
                break;
            case 'results':
                this.play(screen.querySelector('.results-crest'), 'seal', UNFOLD, 430);
                this.play(screen.querySelector('.results-panel__score'), 'score', [
                    { opacity: .5, transform: 'translateY(6px) scale(.93)' },
                    { opacity: 1, transform: 'translateY(0) scale(1.015)', offset: .78 },
                    { opacity: 1, transform: 'translateY(0) scale(1)' },
                ], 390, 80);
                break;
        }
    }

    reveal(gameId, resume = false) {
        const { shellScreen, activeGame } = this.root.dataset;
        if (shellScreen !== 'none' || gameId !== activeGame || !gameId) return;
        this.cancel();
        if (!this.enabled() || !this.host.animate) return;
        for (const side of ['left', 'right']) {
            const edge = this.host.ownerDocument.createElement('span');
            assignUiLayer(edge, UI_LAYER.LOCAL_BASE);
            edge.className = 'chapter-edge chapter-edge--' + side;
            edge.setAttribute('aria-hidden', 'true');
            edge.inert = true;
            this.host.append(edge);
            this.play(edge, resume ? 'resume' : 'arrival', [
                { opacity: resume ? .45 : .78, transform: resume ? 'scaleX(.55)' : 'scaleX(1)' },
                { opacity: 0, transform: 'scaleX(.06)' },
            ], resume ? 210 : 390, 0, () => edge.remove());
        }
    }

    cancel() {
        for (const [animation, release] of this.active) {
            release();
            animation.cancel();
        }
    }

    dispose() {
        this.disposed = true;
        this.host.ownerDocument.removeEventListener('visibilitychange', this.checkPreference);
        this.cancel();
    }
}
