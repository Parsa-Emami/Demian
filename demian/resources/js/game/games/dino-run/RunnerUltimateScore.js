import { ULTIMATE_RULES as rules } from './RunnerUltimateRules.js';

export default class RunnerUltimateScore {
    constructor() {
        this.bonus = 0;
        this.combo = 0;
        this.peak = 0;
        this.expires = 0;
        this.pickups = 0;
        this.nearMisses = 0;
        this.perfectDodges = 0;
        this.perfectLandings = 0;
        this.rewards = [];
    }

    advance(tick) {
        this.rewards.length = 0;
        if (tick >= this.expires) this.combo = 0;
    }

    award(kind, value, tick) {
        this.combo = Math.min(rules.maxCombo, this.combo + 1);
        this.peak = Math.max(this.peak, this.combo);
        this.expires = tick + rules.comboTicks;
        const points = value * this.combo;
        this.bonus += points;
        this[kind] += 1;
        this.rewards.push({ kind, points });
    }

    total(distance) {
        return Math.floor(distance / 10) + this.bonus;
    }
}
