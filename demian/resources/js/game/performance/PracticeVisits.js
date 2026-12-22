const key = 'demian.qa.practice.v1';
const ids = ['dino-run', 'boss-arena', 'after-hours', 'cafe-rush', 'cafe-critters', 'coffee-crash', 'cafe-drift'];

export function roundActive(id, game) {
    if (!game?.model || game.playback || game.lessonStep) return false;
    switch (id) {
        case 'boss-arena': return game.running && !game.replay && game.objectives?.mode !== 'tutorial' && game.model.status === 'playing';
        case 'cafe-drift': return game.model.tick > 0 && !game.model.done;
        case 'coffee-crash': return game.model.status === 'playing' && !game.ui?.dialog?.open && !game.ui?.blocked;
        case 'cafe-critters': return ['playing', 'visiting'].includes(game.model.status);
        default: return ids.includes(id) && game.model.status === 'running';
    }
}

export default class PracticeVisits {
    constructor(storage = () => globalThis.localStorage) {
        this.storage = storage;
    }

    start(version) {
        this.version = version;
        this.rounds = {};
        this.current = null;
        this.fault = false;
        this.saved = false;
        this.firstDay = null;
        this.dayOne = this.daySeven = null;
        try {
            const previous = JSON.parse(this.storage().getItem(key));
            if (previous?.version === version && Number.isSafeInteger(previous.firstDay) && previous.firstDay > 0) {
                this.firstDay = previous.firstDay;
                this.dayOne = previous.dayOne === true ? true : null;
                this.daySeven = previous.daySeven === true ? true : null;
            }
        } catch {}
    }

    observe(id, game, now = Date.now()) {
        if (this.current === game?.model || !roundActive(id, game)) return;
        this.current = game.model;
        this.rounds[id] = (this.rounds[id] ?? 0) + 1;
        const day = Math.floor(now / 86400000);
        this.firstDay ??= day;
        if (day - this.firstDay === 1) this.dayOne = true;
        if (day - this.firstDay === 7) this.daySeven = true;
        try {
            const { version, firstDay, dayOne, daySeven } = this;
            this.storage().setItem(key, JSON.stringify({ version, firstDay, dayOne, daySeven }));
            this.saved = true;
        } catch { this.saved = false; }
    }

    report() {
        return {
            version: this.version, rounds: { ...this.rounds },
            secondRound: Object.keys(this.rounds).filter(id => this.rounds[id] >= 2),
            dayOne: this.dayOne, daySeven: this.daySeven, locallySaved: this.saved,
            observedFault: this.fault,
        };
    }
}
