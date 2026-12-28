import { keyLabel } from '../input/InputBindingStore.js';
const PAD_LABELS = { jump: 'A', dash: 'X', dodge: 'B', slide: 'L3', crawl: 'LB + RB', wave: 'LT', ability: 'LB', interact: 'Y', run: 'RB', celebrate: 'RT', speak: 'R3', toggleMap: 'View', quickSave: '—' };
const ACTION_NAMES = { dash: 'دش', dodge: 'جاخالی', slide: 'اسلاید', crawl: 'خزیدن', 'crawl-idle': 'خزیدن', takeoff: 'پرش', jump: 'پرش', fall: 'فرود', land: 'فرود', run: 'دویدن', sprint: 'دویدن', wave: 'سلام', celebrate: 'شادی' };
export default class CharacterActionHud {
    constructor(root, input) {
        this.root = root; this.input = input; this.element = root?.querySelector('[data-action-status]');
        this.buttons = [...root.querySelectorAll('[data-input-press="dash"], [data-input-press="dodge"], [data-input-press="slide"]')];
        this.crawlButton = root.querySelector('[data-input-hold="crawl"]');
        this.refreshPrompts = this.refreshPrompts.bind(this);
        document.addEventListener('input:device-changed', this.refreshPrompts); document.addEventListener('input:bindings-changed', this.refreshPrompts); this.refreshPrompts();
    }
    refreshPrompts() {
        const device = this.input?.device ?? 'keyboard';
        for (const label of this.root.querySelectorAll('[data-action-key]')) {
            const action = label.dataset.actionKey;
            const text = device === 'gamepad' ? PAD_LABELS[action] ?? '' : keyLabel(this.input?.bindings.bindings[action] ?? '');
            if (label.textContent !== text) label.textContent = text;
            if (label.hidden !== (device === 'touch')) label.hidden = device === 'touch';
        }
    }
    update(entity) {
        if (!entity) return;
        const hideCrawl = !entity.animator?.animations?.crawl;
        if (this.crawlButton && this.crawlButton.hidden !== hideCrawl) this.crawlButton.hidden = hideCrawl;
        const remaining = Math.max(0, entity.actionCooldown ?? 0);
        const unavailable = remaining > .12;
        const progress = 1 - Math.min(1, remaining / ((entity.actionDuration || .62) + .16));
        if (unavailable !== this.unavailable || progress !== this.progress) {
            for (const button of this.buttons) {
                if (unavailable !== this.unavailable) {
                    button.disabled = unavailable;
                    button.setAttribute('aria-disabled', String(unavailable));
                }
                if (progress !== this.progress) button.style.setProperty('--action-ready', String(progress));
            }
            this.unavailable = unavailable;
            this.progress = progress;
        }
        if (!this.element) return;
        const text = remaining > .01 ? `${ACTION_NAMES[entity.state] ?? 'حرکت'} · ${remaining.toFixed(1)}ث` : ACTION_NAMES[entity.state] ?? 'آمادهٔ حرکت';
        if (this.element.textContent !== text) this.element.textContent = text;
        const busy = remaining > 0;
        if (busy !== this.busy) {
            this.element.dataset.busy = String(busy);
            this.busy = busy;
        }
    }
    dispose() {
        document.removeEventListener('input:device-changed', this.refreshPrompts); document.removeEventListener('input:bindings-changed', this.refreshPrompts);
        for (const button of this.buttons) { button.disabled = false; button.removeAttribute('aria-disabled'); }
    }
}
