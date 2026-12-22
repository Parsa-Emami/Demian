import { combatPressedAction, skillAvailability } from '../combat/CombatSkillRegistry.js';

function bufferReason({ player, tick, rules }) {
    if (tick < player.hurtUntil) return 'hurt';
    if (tick < player.dodgeUntil) return 'dodge';
    if (tick < player.landingUntil) return 'landing';
    if (player.guard) return 'guard';
    if (player.charge) return 'charge';
    let move = player.y > 0 ? 'air' : tick <= player.counterUntil ? 'counter' : 'light';
    if (player.attack) {
        const age = tick - player.attack.startedAt;
        const window = rules.cancels[player.attack.move.id]?.find(item =>
            item.input === 'light' && age >= item.from && age < item.until);
        if (!window) return 'too-early';
        move = window.next;
    }
    return skillAvailability(player, rules.moves[move], tick).reason ?? 'pending';
}

export default class ArenaLightTouches {
    constructor(clock) {
        this.clock = () => {
            try {
                const ms = clock();
                return Number.isFinite(ms) && ms >= 0 ? ms : null;
            } catch { return null; }
        };
        this.rows = [];
        this.sequence = 0;
        this.contacts = new WeakMap();
        this.reset();
    }

    snapshot() { return this.rows.map(row => ({ ...row })); }

    reset() {
        this.clearPending();
        this.reject(this.buffer, 'round-ended');
        this.reject(this.current, 'round-ended');
        this.current = this.buffer = this.toDraw = null;
        this.tick = 0;
    }

    down(event, stick) {
        if (!event?.isTrusted || event.pointerType !== 'touch'
            || !event.target?.closest?.('[data-input-press="light"]')) return;
        const row = {
            id: ++this.sequence, downMs: event.timeStamp, downTick: this.tick,
            secondary: event.isPrimary === false, moving: stick?.value?.magnitude > .01,
            registeredMs: null, consumedMs: null, consumedTick: null, acceptedMs: null, acceptedTick: null,
            renderedMs: null, renderedTick: null, buffered: false, bufferReason: null, expiresTick: null,
            status: 'rejected', reason: 'unregistered', move: null,
        };
        this.contacts.set(event, row);
        this.rows.push(row);
        if (this.rows.length > 256) this.rows.shift();
    }

    register(event, binding) {
        const row = this.contacts.get(event);
        if (!row || !binding || typeof binding !== 'object') return;
        this.contacts.set(binding, row);
        Object.assign(row, { status: 'registered', reason: null, registeredMs: this.clock() });
    }

    reject(row, reason) {
        if (row) Object.assign(row, { status: 'rejected', reason });
    }

    cancel(binding) {
        const row = this.contacts.get(binding);
        if (row?.status === 'registered') this.reject(row, 'cancelled');
    }

    clearPending() {
        for (const row of this.rows) if (row.status === 'registered') this.reject(row, 'cleared');
    }

    consume() {
        for (const row of this.rows) {
            if (row.status !== 'registered') continue;
            if (this.current) this.reject(row, 'coalesced');
            else {
                this.current = row;
                Object.assign(row, { status: 'consumed', consumedMs: this.clock(), consumedTick: this.tick + 1 });
            }
        }
    }

    stepped(model, events, command) {
        this.tick = model.tick;
        if (!this.current && !this.buffer) return;
        const pressed = combatPressedAction(command);
        if (this.buffer && (pressed || this.tick > this.buffer.expiresTick)) {
            this.reject(this.buffer, this.tick > this.buffer.expiresTick ? 'expired' : 'replaced');
            this.buffer = null;
        }
        const row = this.current ?? this.buffer;
        this.current = null;
        if (!row) return;
        if (!this.buffer && pressed !== 'light') return this.reject(row, pressed ? 'priority' : 'missing-command');
        const swing = events.find(event => event.type === 'swing');
        if (swing) {
            Object.assign(row, { status: 'accepted', move: swing.move, acceptedMs: this.clock(), acceptedTick: this.tick });
            this.toDraw = row;
            this.buffer = null;
        } else if (model.player.buffer?.action === 'light') {
            if (!row.buffered) Object.assign(row, { status: 'buffered', buffered: true,
                bufferReason: bufferReason(model), expiresTick: model.player.buffer.expiresAt });
            this.buffer = row;
        } else {
            this.reject(row, 'interrupted');
            this.buffer = null;
        }
    }

    rendered(model) {
        if (!this.toDraw) return;
        if (model.player.attack?.startedAt === this.toDraw.acceptedTick) {
            Object.assign(this.toDraw, { renderedMs: this.clock(), renderedTick: model.tick });
        }
        this.toDraw = null;
    }
}
