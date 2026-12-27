import { INPUT_CONTEXTS } from './InputContexts.js';
import InputBindingStore, { keyboardToken } from './InputBindingStore.js';
import GamepadSource from './GamepadSource.js';
import TouchStick from './TouchStick.js';
import { applyTouchControlLayout, DEFAULT_TOUCH_CONTROLS, normalizeTouchControls } from './TouchControlPreferences.js';

const ACTION_HAPTICS = new Set([
    'jump',
    'dash',
    'slide',
    'dodge',
    'win',
    'celebrate',
    'ability',
    'guitar',
    'hardDrop',
    'interact',
    'revealPulse',
    'eventAction',
    'toggleInventory',
    'toggleQuests',
]);

function isTypingTarget(target) {
    return (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable
    );
}

/**
 * Context-aware keyboard, pointer and virtual-stick input source.
 *
 * Context definitions translate physical controls into semantic game actions,
 * allowing the same key to mean different things in different games.
 */
export default class InputRouter {
    constructor({ root = document, touchRoot = root.querySelector('[data-manager-shell]'), contexts = INPUT_CONTEXTS, initialContext = 'MENU' } = {}) {
        this.root = root;
        this.touchRoot = touchRoot;
        this.contexts = new Map(Object.entries(contexts));
        this.contextName = null;
        this.bindings = new InputBindingStore();
        this.gamepad = new GamepadSource();
        this.keyboardCodes = new Map();
        this.held = new Set();
        this.pressed = new Set();
        this.released = new Set();
        this.virtualHeld = new Set();
        this.virtualPressed = new Set();
        this.pointerHolds = new Map();
        // A one-shot press belongs to its initiating finger until consumed.
        // Keep completed taps when a different finger cancels the same action.
        this.pendingPointerPresses = new Map();
        this.accessibilityPressed = new Set();
        this.latchedHolds = new Map();
        const stickZone = touchRoot?.querySelector('[data-touch-stick-zone]');
        this.touchStick = stickZone ? new TouchStick(stickZone, this) : null;
        this.analog = this.touchStick?.value ?? { x: 0, z: 0, magnitude: 0 };
        this.contextTouchSticks = new Map();
        this.device = window.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'keyboard';
        document.documentElement.dataset.inputDevice = this.device;
        this.applyTouchControls(DEFAULT_TOUCH_CONTROLS);

        this.onKeyDown = this.onKeyDown.bind(this);
        this.onKeyUp = this.onKeyUp.bind(this);
        this.onBlur = this.onBlur.bind(this);
        this.onPointerDown = this.onPointerDown.bind(this);
        this.onPointerUp = this.onPointerUp.bind(this);
        this.onClick = this.onClick.bind(this);
        this.clearTouch = this.clearTouch.bind(this);
        this.onPointerDevice = (event) => {
            if (this.contextName === 'BOSS_ARENA') this.arenaLight?.down(event, this.activeTouchStick());
            if (event.pointerType === 'touch') this.setDevice('touch');
            else if (event.pointerType === 'mouse') this.setDevice('keyboard');
        };
        this.onPageHide = () => this.onBlur();
        this.orientation = window.matchMedia?.('(orientation: portrait)');
        this.orientation?.addEventListener?.('change', this.clearTouch);
        this.touchRoot?.addEventListener('sidebar:changed', this.clearTouch);

        window.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('keyup', this.onKeyUp);
        window.addEventListener('blur', this.onBlur);
        window.addEventListener('pagehide', this.onPageHide);
        window.addEventListener('orientationchange', this.clearTouch);
        this.root.addEventListener('mobile:layout-changed', this.clearTouch);
        // Capture on window as a fallback when a touch ends outside a control
        // or the target element is removed before its pointerup bubbles.
        window.addEventListener('pointerup', this.onPointerUp, true);
        window.addEventListener('pointercancel', this.onPointerUp, true);
        document.addEventListener('visibilitychange', this.onVisibilityChange = () => {
            if (document.hidden) {
                this.onBlur();
            }
        });
        this.root.addEventListener('click', this.onClick);
        this.root.addEventListener('pointerdown', this.onPointerDevice, true);
        this.root.addEventListener('pointerdown', this.onPointerDown);
        this.root.addEventListener('pointerup', this.onPointerUp);
        this.root.addEventListener('pointercancel', this.onPointerUp);
        this.root.addEventListener('lostpointercapture', this.onPointerUp, true);

        this.setContext(initialContext);
    }

    registerContext(name, definition) {
        if (!name || !definition) {
            throw new TypeError('Input context requires a name and definition.');
        }

        this.contexts.set(name, definition);
        return this;
    }

    mountContextStick(context, zone) {
        if (!this.contexts.get(context)?.analog || !zone) {
            throw new TypeError('An analog control surface is required for the context.');
        }
        this.clearTouch();
        const stick = new TouchStick(zone, this);
        const stack = this.contextTouchSticks.get(context) ?? [];
        stack.push(stick);
        this.contextTouchSticks.set(context, stack);
        return () => {
            const index = stack.indexOf(stick);
            if (index < 0) return;
            this.clearTouch();
            stack.splice(index, 1);
            if (!stack.length) this.contextTouchSticks.delete(context);
            stick.dispose();
        };
    }

    activeTouchStick() {
        return this.contextTouchSticks?.get(this.contextName)?.at(-1) ?? this.touchStick;
    }

    setContext(name) {
        if (!this.contexts.has(name)) {
            throw new Error(`Input context "${name}" is not registered.`);
        }

        if (this.contextName === name) {
            return;
        }

        this.contextName = name;
        this.onBlur();
        this.root.dispatchEvent?.(new CustomEvent('input:context-changed', {
            detail: { context: name },
        }));
    }

    get context() {
        return this.bindings.context(this.contextName, this.contexts.get(this.contextName));
    }

    onKeyDown(event) {
        if (event.defaultPrevented || isTypingTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) {
            return;
        }

        const key = keyboardToken(event);
        if (event.repeat && !this.held.has(key)) return;
        this.setDevice('keyboard');

        const nativeActivation = ['space', 'enter'].includes(key) && event.target.closest?.('button, summary, a');
        if (nativeActivation) return;
        if (this.controlKeys().has(key)) {
            event.preventDefault();
        }

        if (!this.held.has(key)) {
            this.pressed.add(key);
        }

        this.held.add(key);
        this.keyboardCodes.set(event.code || event.key, key);
    }

    onKeyUp(event) {
        const code = event.code || event.key;
        const key = this.keyboardCodes.get(code);
        if (!key) return;
        this.keyboardCodes.delete(code);
        if ([...this.keyboardCodes.values()].includes(key)) return;
        this.held.delete(key);
        if (Object.values(this.context?.actions ?? {}).some(action => action.mode === 'release' && action.keys.includes(key))) {
            this.released.add(key);
        }
    }

    controlKeys() {
        const keys = new Set();
        const context = this.context ?? {};

        Object.values(context.axes ?? {}).forEach((definition) => {
            definition.negative.forEach((key) => keys.add(key));
            definition.positive.forEach((key) => keys.add(key));
        });

        Object.values(context.actions ?? {}).forEach((definition) => {
            definition.keys.forEach((key) => keys.add(key));
        });

        return keys;
    }

    applyTouchControls(settings) {
        const controls = normalizeTouchControls(settings);
        if (Object.keys(controls).every(key => controls[key] === this.touchControls?.[key])) return;
        this.clearTouch();
        this.touchControls = controls;
        applyTouchControlLayout(this.touchRoot, controls);
        if (this.touchRoot) this.touchRoot.dataset.touchHaptics = String(controls.touchHaptics);
        this.updateTouchVisibility();
    }

    updateTouchVisibility() {
        if (!this.touchRoot) return;
        const mode = this.touchControls.touchVisibility;
        const visible = mode === 'always' || (mode === 'auto' && this.device === 'touch');
        if (!visible && this.touchRoot.dataset.touchUi === 'on') this.clearTouch();
        this.touchRoot.dataset.touchUi = visible ? 'on' : 'off';
    }

    touchBlocked() {
        const state = this.touchRoot?.dataset;
        return state && (state.sessionState !== 'playing' || state.sidebarState === 'expanded' ||
            state.touchMapOpen === 'true' || state.shiftDialog || state.crittersDialog);
    }

    onPointerDown(event) {
        const button = event.target.closest?.('[data-input-hold], [data-input-press]');
        if (!button || event.button !== 0 || this.pointerHolds.has(event.pointerId) ||
            button.disabled || button.hidden || button.getAttribute('aria-disabled') === 'true') return;
        if (button.closest('[data-control-surface]') && this.touchBlocked()) return;

        event.preventDefault();
        event.stopPropagation();
        try {
            button.setPointerCapture?.(event.pointerId);
        } catch {
            // Capturing can fail if a control is detached during navigation.
            // Window-level pointer termination remains a safety fallback.
        }
        const holdAction = button.dataset.inputHold;
        const releaseAction = button.dataset.inputRelease;
        const toggle = (holdAction === 'run' && this.touchControls.touchRunMode === 'toggle') ||
            (holdAction === 'duck' && this.touchControls.touchSlideMode === 'toggle');
        const action = toggle ? undefined : holdAction;
        const pressAction = button.dataset.inputPress ?? (action === 'duck' ? action : undefined);
        // A second finger on a toggle button is not a second user command.
        // Record that contact, but don't toggle again until a fresh gesture.
        const overlappingToggle = toggle && [...this.pointerHolds.values()]
            .some(entry => entry.toggleAction === holdAction);
        const previousToggle = toggle ? this.latchedHolds.get(holdAction) ?? null : null;
        const toggleAction = toggle ? holdAction : null;
        this.pointerHolds.set(event.pointerId, { action, button, pressAction, releaseAction,
            toggleAction, toggleChanged: Boolean(toggle && !overlappingToggle),
            previousToggle });
        if (toggle && !overlappingToggle) this.toggleHold(holdAction, button);
        else {
            if (action) this.virtualHeld.add(action);
            button.classList.add('is-pressed');
        }

        if (pressAction) {
            this.virtualPressed.add(pressAction);
            if (!this.pendingPointerPresses) this.pendingPointerPresses = new Map();
            if (!this.pendingPointerPresses.has(pressAction)) {
                this.pendingPointerPresses.set(pressAction, new Set());
            }
            this.pendingPointerPresses.get(pressAction).add(event.pointerId);
            if (pressAction === 'light') this.arenaLight?.register(event, this.pointerHolds.get(event.pointerId));
        }
        if (event.pointerType === 'touch' && this.touchControls.touchHaptics &&
            (ACTION_HAPTICS.has(pressAction) || holdAction === 'duck')) {
            navigator.vibrate?.(pressAction === 'dash' ? 18 : 10);
        }
    }

    onPointerUp(event) {
        const binding = this.pointerHolds.get(event.pointerId);
        if (!binding) return;
        this.pointerHolds.delete(event.pointerId);
        const { action, button, pressAction, releaseAction, toggleAction, toggleChanged, previousToggle } = binding;
        const cancelled = ['pointercancel', 'lostpointercapture'].includes(event.type);
        // One cancelled contact must not erase an earlier, completed tap by a
        // different finger. Once a press is consumed, late cancellation is inert.
        if (cancelled && pressAction) {
            if (pressAction === 'light') this.arenaLight?.cancel(binding);
            const owners = this.pendingPointerPresses?.get(pressAction);
            if (owners?.delete(event.pointerId) && owners.size === 0) {
                this.pendingPointerPresses.delete(pressAction);
                if (!this.accessibilityPressed?.has(pressAction)) this.virtualPressed.delete(pressAction);
            }
        }
        // A rejected OS gesture cannot leave a toggle latched indefinitely.
        // Restore only when this contact performed the most recent transition.
        if (cancelled && toggleChanged && toggleAction
            && ![...this.pointerHolds.values()].some(entry => entry.toggleChanged && entry.toggleAction === toggleAction)) {
            const current = this.latchedHolds.get(toggleAction) ?? null;
            const expected = previousToggle ? null : button;
            if (current === expected) this.toggleHold(toggleAction, previousToggle ?? button);
        }
        if (action && !this.latchedHolds.has(action) &&
            ![...this.pointerHolds.values()].some(entry => entry.action === action)) {
            this.virtualHeld.delete(action);
            if (!cancelled && releaseAction) this.virtualPressed.add(releaseAction);
        }
        if (![...this.latchedHolds.values()].includes(button) &&
            ![...this.pointerHolds.values()].some(entry => entry.button === button)) {
            button.classList.remove('is-pressed');
        }
    }

    toggleHold(action, button) {
        const previous = this.latchedHolds.get(action);
        if (previous) {
            this.latchedHolds.delete(action);
            if (![...this.pointerHolds.values()].some(entry => entry.action === action)) this.virtualHeld.delete(action);
            previous.classList.remove('is-pressed');
            previous.setAttribute('aria-pressed', 'false');
            return;
        }
        this.latchedHolds.set(action, button);
        this.virtualHeld.add(action);
        button.classList.add('is-pressed');
        button.setAttribute('aria-pressed', 'true');
    }

    clearTouch() {
        this.arenaLight?.clearPending();
        const captures = [...this.pointerHolds.entries()];
        this.pointerHolds.clear();
        const buttons = new Set(this.latchedHolds.values());
        for (const [id, { button }] of captures) {
            buttons.add(button);
            try {
                if (button.hasPointerCapture?.(id)) button.releasePointerCapture(id);
            } catch {
                // The button can be detached by a modal, route change or
                // orientation switch before its capture has been released.
            }
        }
        for (const button of buttons) {
            button.classList.remove('is-pressed');
            if (button.hasAttribute('aria-pressed')) button.setAttribute('aria-pressed', 'false');
        }
        this.latchedHolds.clear();
        this.pendingPointerPresses?.clear();
        this.accessibilityPressed?.clear();
        this.virtualHeld.clear();
        this.virtualPressed.clear();
        this.touchStick?.reset();
        for (const stack of this.contextTouchSticks?.values() ?? []) for (const stick of stack) stick.reset();
    }

    isHeld(keys) {
        return keys.some((key) => this.held.has(key) || this.virtualHeld.has(key));
    }

    consumePressed(keys, consume, keyboardEvents = this.pressed) {
        const matched = keys.find((key) => keyboardEvents.has(key) || this.virtualPressed.has(key));

        if (!matched) {
            return false;
        }

        if (consume) {
            if (this.arenaLight && keys.includes('light') && this.virtualPressed.has('light')) this.arenaLight.consume();
            keys.forEach((key) => {
                keyboardEvents.delete(key);
                this.virtualPressed.delete(key);
                this.pendingPointerPresses?.delete(key);
                this.accessibilityPressed?.delete(key);
            });
        }

        return true;
    }

    axisSnapshot(definition) {
        return (
            Number(this.isHeld(definition.positive)) -
            Number(this.isHeld(definition.negative))
        );
    }

    snapshot({ consumePresses = true } = {}) {
        const context = this.context ?? {};
        const snapshot = {};

        Object.entries(context.axes ?? {}).forEach(([name, definition]) => {
            snapshot[name] = this.axisSnapshot(definition);
        });

        Object.entries(context.actions ?? {}).forEach(([name, definition]) => {
            const keyboard = definition.mode === 'hold'
                ? this.isHeld(definition.keys)
                : this.consumePressed(definition.keys, consumePresses, definition.mode === 'release' ? this.released : this.pressed);
            snapshot[name] = this.gamepad.action(name, definition.mode, consumePresses) || keyboard;
        });

        if (this.contextName === 'DINO_RUN' && this.virtualPressed.has('duck')) {
            snapshot.duck = true;
            if (consumePresses) {
                this.virtualPressed.delete('duck');
                this.pendingPointerPresses?.delete('duck');
            }
        }
        const scopedStick = this.contextTouchSticks?.get(this.contextName)?.at(-1);
        const touch = scopedStick?.value ?? this.analog;
        const usingTouchStick = touch.magnitude > .01 || Boolean(scopedStick?.gesture);
        const analog = usingTouchStick ? touch : this.gamepad.stick;
        if (context.analog && (analog.magnitude > 0.01 || scopedStick?.gesture)) {
            snapshot[context.analog.xAxis] = analog.x;
            if (context.analog.zAxis) snapshot[context.analog.zAxis] = analog.z;

            if (
                usingTouchStick && this.touchControls.touchAutoSprint &&
                this.touchControls.touchRunMode === 'hold' &&
                context.analog.autoSprintAction &&
                analog.magnitude > context.analog.autoSprintThreshold
            ) {
                snapshot[context.analog.autoSprintAction] = true;
            }
        }

        if (context.analog?.upwardJump) {
            const touchJump = scopedStick?.upwardJump?.take(consumePresses);
            const gamepadJump = this.gamepad.upwardJump?.take(consumePresses);
            const jump = touchJump ?? (usingTouchStick ? null : gamepadJump);
            if (jump) {
                snapshot.jump = true;
                snapshot[context.analog.xAxis] = jump.x;
            }
        }

        return snapshot;
    }

    setDevice(device) {
        if (this.device === device) return;
        this.device = device;
        document.documentElement.dataset.inputDevice = device;
        this.updateTouchVisibility();
        this.root.dispatchEvent(new CustomEvent('input:device-changed', { detail: { device } }));
    }

    poll() {
        if (document.hidden || !document.hasFocus()) { this.gamepad.reset(); return; }
        let pads;
        try { pads = navigator.getGamepads?.() ?? []; } catch { this.gamepad.reset(); return; }
        const result = this.gamepad.poll(pads, this.contextName, performance.now());
        if (result.active) this.setDevice('gamepad');
        for (const action of result.ui) {
            const event = new CustomEvent('input:gamepad-ui', { detail: { action }, cancelable: true });
            this.root.dispatchEvent(event);
            if (event.defaultPrevented) {
                this.gamepad.pressed.clear();
                this.gamepad.upwardJump?.clearPending();
                if (['confirm', 'cancel', 'pause'].includes(action)) { this.gamepad.reset(); break; }
            }
        }
    }

    onClick(event) {
        if (event.detail !== 0) return;
        const button = event.target.closest?.('[data-input-press], [data-input-hold]');
        if (event.pointerType === 'touch' && button?.dataset.inputHold === 'duck') return;
        if (!button || button.disabled || button.hidden || button.getAttribute('aria-disabled') === 'true') return;
        if (button.closest('[data-control-surface]') && this.touchBlocked()) return;
        if (button.dataset.inputPress) {
            this.virtualPressed.add(button.dataset.inputPress);
            this.accessibilityPressed ??= new Set();
            this.accessibilityPressed.add(button.dataset.inputPress);
        }
        if (button.dataset.inputHold && !button.dataset.inputPress) {
            const wasHeld = this.latchedHolds.has(button.dataset.inputHold);
            this.toggleHold(button.dataset.inputHold, button);
            if (wasHeld && button.dataset.inputRelease) this.virtualPressed.add(button.dataset.inputRelease);
        }
    }

    onBlur() {
        this.keyboardCodes.clear();
        this.gamepad.reset();
        this.held.clear();
        this.pressed.clear();
        this.released?.clear();
        this.clearTouch();
    }

    dispose() {
        window.removeEventListener('keydown', this.onKeyDown);
        window.removeEventListener('keyup', this.onKeyUp);
        window.removeEventListener('blur', this.onBlur);
        window.removeEventListener('pagehide', this.onPageHide);
        window.removeEventListener('orientationchange', this.clearTouch);
        this.root.removeEventListener('mobile:layout-changed', this.clearTouch);
        window.removeEventListener('pointerup', this.onPointerUp, true);
        window.removeEventListener('pointercancel', this.onPointerUp, true);
        document.removeEventListener('visibilitychange', this.onVisibilityChange);
        this.root.removeEventListener('click', this.onClick);
        this.root.removeEventListener('pointerdown', this.onPointerDevice, true);
        this.root.removeEventListener('pointerdown', this.onPointerDown);
        this.root.removeEventListener('pointerup', this.onPointerUp);
        this.root.removeEventListener('pointercancel', this.onPointerUp);
        this.root.removeEventListener('lostpointercapture', this.onPointerUp, true);

        this.orientation?.removeEventListener?.('change', this.clearTouch);
        this.touchRoot?.removeEventListener('sidebar:changed', this.clearTouch);
        this.onBlur();
        this.touchStick?.dispose();
        for (const stack of this.contextTouchSticks?.values() ?? []) for (const stick of stack) stick.dispose();
        this.contextTouchSticks?.clear();
    }
}
