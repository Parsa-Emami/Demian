import { RALLY_KEYS, rallyOn, setAllRallyEffects, setRallyEffect } from '../rendering2d/RallySettings.js';

export default class RallySettingsPanel {
    constructor(element, settings) {
        this.element = element;
        this.master = element.querySelector('[data-rally-all]');
        this.counter = element.querySelector('[data-rally-count]');
        this.fields = element.querySelectorAll('[data-rally-effect]');
        this.onChange = ({ target }) => {
            if (target === this.master) setAllRallyEffects(target.checked);
            else if (RALLY_KEYS.includes(target.dataset.rallyEffect)) setRallyEffect(target.dataset.rallyEffect, target.checked);
            this.refresh();
        };
        element.addEventListener('change', this.onChange);
        this.unsubscribe = settings.subscribe(({ source }) => {
            if (source !== 'reset') return;
            setAllRallyEffects(true);
            this.refresh();
        });
    }

    refresh() {
        let enabled = 0;
        for (const field of this.fields) {
            field.checked = rallyOn(field.dataset.rallyEffect);
            if (field.checked) enabled++;
        }
        this.master.checked = enabled === this.fields.length;
        this.master.indeterminate = enabled > 0 && !this.master.checked;
        this.counter.textContent = `${enabled.toLocaleString('fa-IR')} از ${this.fields.length.toLocaleString('fa-IR')} فعال`;
    }

    dispose() {
        this.element.removeEventListener('change', this.onChange);
        this.unsubscribe();
    }
}
