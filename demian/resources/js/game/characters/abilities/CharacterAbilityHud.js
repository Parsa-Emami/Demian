import { keyLabel } from '../../input/InputBindingStore.js';

/** Reuses the world action tray and hides the control for characters without an ability. */
export default class CharacterAbilityHud {
    constructor(root, input = null) {
        this.input = input;
        this.button = root?.querySelector('[data-character-ability]') ?? null;
        this.hint = root?.querySelector('[data-character-ability-hint]') ?? null;
        this.hintLabel = this.hint?.querySelector?.('[data-character-ability-name]') ?? null;
    }

    update(entity) {
        const controller = entity?.abilityController;
        const ability = controller?.primary;
        const hidden = !ability;
        if (this.hint && this.hint.hidden !== hidden) this.hint.hidden = hidden;
        if (ability && this.hintLabel && this.hintLabel.textContent !== ability.label) {
            this.hintLabel.textContent = ability.label;
        }
        if (!this.button) return;
        if (this.button.hidden !== hidden) this.button.hidden = hidden;
        if (hidden) return;
        const remaining = Math.ceil(controller.remaining());
        const disabled = remaining > 0 || !entity.grounded || entity.stateLock > 0;
        if (disabled !== this.disabled) {
            this.button.disabled = disabled;
            this.button.setAttribute('aria-disabled', String(disabled));
            this.disabled = disabled;
        }
        const binding = this.input?.device === 'gamepad' ? 'LB' : this.input?.bindings.bindings.ability ?? 'q';
        if (remaining === this.remaining && ability.label === this.label && binding === this.binding) return;
        const text = remaining > 0 ? `${ability.label} · ${remaining}ث` : ability.label;
        if (this.button.textContent !== text) this.button.textContent = text;
        const key = keyLabel(binding);
        this.button.setAttribute('aria-label', `${ability.label} · ${key}${remaining > 0 ? ` · ${remaining} ثانیه انتظار` : ''}`);
        this.remaining = remaining;
        this.label = ability.label;
        this.binding = binding;
    }

    dispose() {
        if (this.button) this.button.hidden = true;
        if (this.hint) this.hint.hidden = true;
        this.button = null; this.hint = null; this.hintLabel = null;
    }
}
