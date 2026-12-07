import { COMBAT_TICK_RATE } from '../../combat/CombatRules.js';

export const BOSS_ARENA_BOSSES = Object.freeze([
    Object.freeze({ id: 'clockwork-guardian', title: 'نگهبان کوکی', description: 'سه مرحله و چهار الگوی حمله در کارگاه قهوه.' }),
]);

const SPEED_LIMIT = 90 * COMBAT_TICK_RATE;
const TUTORIAL_STEPS = [
    { hint: 'با کلیدهای جهت، استیک یا فلش‌های لمسی حرکت کن.', reached: ({ moved }) => moved },
    { hint: 'نزدیک شو و با ضربهٔ سبک یا سنگین به نگهبان آسیب بزن.', reached: ({ events }) => events.some(event => event.type === 'boss-hit') },
    { hint: 'هنگام حملهٔ نگهبان گارد بگیر، ضربه را دفع کن یا جاخالی موفق بزن.', reached: ({ events }) => events.some(event =>
        ['block', 'parry', 'perfect-parry', 'evade'].includes(event.type)) },
    { hint: 'بعد از دفاع، دوباره ضربه‌ات را به نگهبان برسان.', reached: ({ events }) => events.some(event => event.type === 'boss-hit') },
];

export const BOSS_ARENA_MODES = Object.freeze({
    practice: Object.freeze({ label: 'مبارزهٔ آزاد', help: 'هر سه مرحلهٔ نگهبان را پشت سر بگذار.' }),
    tutorial: Object.freeze({ label: 'آموزش هدایت‌شده', help: 'حرکت، حمله، دفاع و پاسخ به حمله را در چهار گام تمرین کن.' }),
    speed: Object.freeze({ label: 'چالش سرعت', help: 'نگهبان را در ۹۰ ثانیه یا کمتر شکست بده.' }),
    flawless: Object.freeze({ label: 'چالش بدون آسیب', help: 'نگهبان را بدون دریافت آسیب شکست بده.' }),
});

export class BossArenaObjectives {
    constructor(mode) {
        this.mode = Object.hasOwn(BOSS_ARENA_MODES, mode) ? mode : 'practice';
        this.lesson = 0;
    }

    observe(frame) {
        if (this.mode === 'tutorial' && TUTORIAL_STEPS[this.lesson]?.reached(frame)) this.lesson++;
    }

    get tutorialComplete() {
        return this.mode === 'tutorial' && this.lesson === TUTORIAL_STEPS.length;
    }

    cue({ tick, stats }) {
        if (this.mode === 'tutorial') {
            const step = TUTORIAL_STEPS[this.lesson];
            return step && `گام ${this.lesson + 1} از ${TUTORIAL_STEPS.length} · ${step.hint}`;
        }
        if (this.mode === 'speed') {
            const seconds = Math.ceil((SPEED_LIMIT - tick) / COMBAT_TICK_RATE);
            return tick <= SPEED_LIMIT ? `زمان تا پایان چالش · ${seconds} ثانیه` : 'مهلت چالش سرعت تمام شد.';
        }
        if (this.mode === 'flawless') {
            return stats.damageTaken === 0 ? BOSS_ARENA_MODES.flawless.help : 'با دریافت آسیب، هدف این چالش از دست رفت.';
        }
        return '';
    }

    outcome(result) {
        if (this.mode === 'tutorial') return this.tutorialComplete;
        if (this.mode === 'speed') return result.status === 'win' && result.tick <= SPEED_LIMIT;
        if (this.mode === 'flawless') return result.status === 'win' && result.damageTaken === 0;
        return result.status === 'win';
    }
}
