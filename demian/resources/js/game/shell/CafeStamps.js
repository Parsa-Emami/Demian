const key = 'demian.cafe-stamps.v1';
const dayNumber = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;

export const stampGoals = Object.freeze({
    'open-world': { kind: 'jump', text: 'در کافه یک پرش بزن.', path: 'M5 19 9 6l10-3-4 13z M9 6l6 10M5 19l14-16' },
    'dino-run': { kind: 'passed', text: 'از یک مانع بگذر.', path: 'M3 18h18M6 18v-6h12v6M3 8Q12-3 21 8M17 8h4V4' },
    'after-hours': { kind: 'card', text: 'یک کارت شیفت پیدا کن.', path: 'M13 2 5 14h6l-1 8 9-13h-7z' },
    'cafe-rush': { kind: 'served', text: 'یک سفارش را به میز درست برسان.', path: 'M4 10h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z M17 11a3 3 0 0 1 0 6M8 7c-3-2 2-3 0-5M13 7c-3-2 2-3 0-5' },
    'cafe-critters': { kind: 'discovery', text: 'با چیدن میز یک مهمان را دعوت کن.', path: 'M7 11C1 1 9-2 11 10h2C15-2 23 1 17 11c8 12-18 12-10 0z M9 14v1M15 14v1M11 17h2' },
    'coffee-crash': { kind: 'match', text: 'سه خوراکی یکسان را ردیف کن.', path: 'M12 2 22 12 12 22 2 12z M12 7l5 5-5 5-5-5z' },
    'cafe-drift': { kind: 'bean', text: 'یک دانهٔ طلایی بردار.', path: 'M18 4C8-2-3 17 6 20S28 10 18 4z M18 4C8 5 16 19 6 20' },
    'boss-arena': { kind: 'hit', text: 'یک ضربه به حریف بزن.', path: 'M12 2 4 5v6q0 6 8 11 8-5 8-11V5zM12 7v9M8 11h8' },
});

export default class CafeStamps {
    constructor(catalog, storage) {
        this.ids = catalog.filter(game => game.available && Object.hasOwn(stampGoals, game.id)).map(game => game.id);
        this.storage = storage;
        this.entries = {};
        this.enabled = false;
        this.temporary = !storage;
        try {
            const saved = JSON.parse(storage?.getItem(key) || 'null');
            if (saved?.version !== 1) return;
            this.enabled = saved.enabled === true;
            for (const id of Object.keys(stampGoals)) {
                const entry = saved.entries?.[id];
                if (Number.isSafeInteger(entry?.count) && entry.count > 0 && entry.count <= 100000
                    && Number.isInteger(entry.day) && entry.day >= 0 && entry.day <= 100000) {
                    this.entries[id] = { day: entry.day, count: entry.count };
                }
            }
        } catch { this.temporary = true; }
    }

    save() {
        try {
            this.storage?.setItem(key, JSON.stringify({ version: 1, enabled: this.enabled, entries: this.entries }));
            this.temporary = !this.storage;
        } catch { this.temporary = true; }
    }

    toggle() {
        this.enabled = !this.enabled;
        this.save();
    }

    read(date = new Date()) {
        const day = dayNumber(date);
        const today = this.ids.slice(0, 3).map((_, i) => this.ids[(day * 3 + i) % this.ids.length]);
        const earned = this.ids.filter(id => this.entries[id]?.day === day);
        return {
            today, earned, entries: this.entries,
            owned: this.ids.filter(id => this.entries[id]).length,
            complete: today.filter(id => earned.includes(id)).length,
            next: today.find(id => !earned.includes(id)),
        };
    }

    record(id, kind, date = new Date()) {
        if (!this.enabled || !this.ids.includes(id) || kind !== stampGoals[id].kind) return false;
        const day = dayNumber(date);
        const previous = this.entries[id];
        if (previous?.day >= day) return false;
        this.entries[id] = { day, count: Math.min(100000, (previous?.count ?? 0) + 1) };
        this.save();
        return true;
    }

    listen(bus, activeGame) {
        const receive = ({ gameId, kind }) => {
            if (this.enabled && activeGame() === gameId) this.record(gameId, kind);
        };
        const offCue = bus.on('feedback:cue', receive);
        const offAction = bus.on('game:milestone', receive);
        return () => { offCue(); offAction(); };
    }
}
