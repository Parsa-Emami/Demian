import { label, leadName } from '../../characters/PracticeNames.js';
import { trials, techniques, trialCue, tactics, enemyName } from './LanternPresentation.js';
import { assignUiLayer, UI_LAYER } from '../../ui/UiLayer.js';
import { COMBAT_TICK_RATE } from '../../combat/CombatRules.js';
import { skillAvailability } from '../../combat/CombatSkillRegistry.js';
import { activeStatusEffects } from '../../combat/CombatStatusEffects.js';

import { BOSS_ARENA_BOSSES, BOSS_ARENA_MODES } from './BossArenaModes.js';

const digits = new Intl.NumberFormat('fa-IR');
const PATTERNS = Object.freeze({
    escapement: 'ضربهٔ اول · گارد یا دفع',
    'boiler-slam': 'کوبش دیگ · بپر یا جاخالی بده',
    ratchet: 'یورش چرخ‌دنده · گارد یا دفع',
    governor: 'پرتابهٔ تنظیم‌گر · بپر یا دفع کن',
    'steam-vent': 'ستون بخار · از نوار خارج شو',
    flywheel: 'دو ضربه · دفع کن یا گارد بگیر و بعد بپر',
});
const SKILL_NAMES = Object.freeze({ charged: 'شارژی', special: 'ویژه', ultimate: 'نهایی' });
const EFFECT_NAMES = Object.freeze({ focus: 'تمرکز', exposed: 'دفاع ضعیف نگهبان', exhausted: 'فرسودگی' });

function secondsLeft(ticks) {
    return digits.format(Math.ceil(ticks / (COMBAT_TICK_RATE / 10)) / 10) + ' ث';
}

function updateValue(element, text) {
    if (element.textContent !== text) element.textContent = text;
}

function setGauge(gauge, value, max) {
    if (max !== undefined && gauge.max !== max) gauge.max = max;
    if (gauge.position === -1 || gauge.value !== value) gauge.value = value;
}

export default class BossArenaHud {
    constructor(host, { characters, slug, difficulty, onStart, fromWorld }) {
        this.root = assignUiLayer(document.createElement('section'), UI_LAYER.LOCAL_BASE);
        this.root.className = 'boss-arena';
        this.root.dir = 'rtl';
        this.root.setAttribute('aria-label', 'میدان تمرینی دمیان');
        this.root.innerHTML = `
            <form class="boss-arena__entry" data-boss-entry>
                <h2>میدان مبارزه</h2>
                <p id="boss-arena-description" data-boss-description></p>
                <div class="boss-arena__choices">
                    <label>باس <select name="boss" aria-describedby="boss-arena-description"></select></label>
                    <label>حالت <select name="mode" aria-describedby="boss-arena-mode-help"></select></label>
                    <label>کاراکتر <select name="character"></select></label>
                    <label>سختی <select name="difficulty">
                        <option value="story">آسان</option>
                        <option value="standard">استاندارد</option>
                        <option value="expert">حرفه‌ای</option>
                    </select></label>
                </div>
                <p id="boss-arena-mode-help" data-boss-mode-help></p>
                <div class="boss-arena__actions">
                    <button class="boss-arena__primary" type="submit" data-boss-start>شروع مبارزه</button>
                    <button class="boss-arena__secondary" type="button" data-shell-action="exit-game">لابی</button>
                    <button class="boss-arena__secondary" type="button" data-shell-action="return-to-world" data-boss-world hidden>بازگشت به کافه</button>
                </div>
                <details>
                    <summary>کنترل‌ها و روش دفاع</summary>
                    <p>روی موبایل با جوی‌استیک چپ و راست حرکت کن. استیک را بالا ببر تا عمودی بپری؛ بالا-چپ و بالا-راست برای پرش جهت‌دار هستند. استیک را پایین بیاور تا پرش بعدی آماده شود. دکمهٔ پرش نیز فعال است. روی کیبورد با جهت‌ها یا A / D حرکت کن و با W / ↑ / Space بپر. کلید J ضربهٔ سبک، L سنگین، C جاخالی، Space پرش، F ویژه و U ضربهٔ نهایی است. برای گارد K را نگه دار. درست پیش از برخورد K را بزن و بعد با J ضدحمله کن.</p>
                    <p>برای ضربهٔ شارژی G را نگه دار و وقتی «رها کن» را دیدی، کلید را رها کن. ضربهٔ نهایی به نوار انرژی کامل نیاز دارد.</p>
                    <p>در تمرین‌های فانوس، فشار دوبارهٔ پرش در هوا شخصیت را برای لحظه‌ای شناور نگه می‌دارد. برای بازگشت به مبارزهٔ اصلی «مبارزهٔ آزاد» را برگزین.</p>
                    <p>روی دسته نیز با استیک یا جهت‌ها حرکت کن و برای پرش استیک یا جهت بالا را بزن. A پرش، B جاخالی، X سبک، Y سنگین، LB گارد، RB ویژه، LT شارژی و RT ضربهٔ نهایی است.</p>
                </details>
                <p role="status" data-boss-error hidden></p>
            </form>
            <div class="boss-arena__status" data-boss-status hidden>
                <div class="boss-arena__bar boss-arena__bar--boss">
                    <div><strong data-enemy-name>نگهبان کوکی</strong><span data-boss-phase></span></div>
                    <progress data-boss-hp aria-label="جان نگهبان"></progress>
                    <progress data-boss-posture max="100" aria-label="فشار دفاع نگهبان"></progress>
                </div>
                <button type="button" class="boss-arena__pause" aria-label="توقف مبارزه" data-shell-action="pause"><i aria-hidden="true"></i></button>
                <div class="boss-arena__bar">
                    <div><strong data-boss-player></strong><span data-boss-time></span></div>
                    <progress data-player-hp max="100" aria-label="جان بازیکن"></progress>
                    <progress data-player-stamina max="100" aria-label="توان بازیکن"></progress>
                    <progress data-player-energy max="100" aria-label="انرژی مهارت‌ها"></progress>
                </div>
                <p data-boss-cue role="status" aria-live="polite"></p>
                <p data-boss-objective hidden></p>
                <div class="boss-arena__skills" data-boss-skills hidden aria-label="آمادگی مهارت‌ها">
                    <span data-skill="charged"></span>
                    <span data-skill="special"></span>
                    <span data-skill="ultimate"></span>
                    <span data-boss-effects hidden></span>
                </div>
            </div>
            <div class="boss-arena__touch" data-boss-touch data-control-surface dir="ltr" hidden>
                <div class="boss-arena__movement">
                    <div class="boss-arena__stick-zone" data-boss-stick-zone role="group" aria-label="جوی‌استیک حرکت چپ و راست و پرش عمودی یا جهت‌دار">
                        <div class="boss-arena__stick" data-virtual-stick aria-hidden="true">
                            <span class="boss-arena__stick-arrows">‹　›</span>
                            <span class="boss-arena__stick-up">↑</span>
                            <span class="boss-arena__knob" data-virtual-stick-knob></span>
                        </div>
                    </div>
                </div>
                <div class="boss-arena__combat" dir="rtl">
                    <button type="button" data-input-press="light">ضربه</button>
                    <button type="button" data-input-press="heavy">سنگین</button>
                    <button type="button" data-input-press="special">ویژه</button>
                    <button type="button" data-input-press="parry" data-input-hold="guard">گارد</button>
                    <button type="button" data-input-press="dodge">جاخالی</button>
                    <button type="button" data-input-press="jump">پرش</button>
                    <button type="button" data-input-hold="charge" data-input-release="chargeRelease">شارژی</button>
                    <button type="button" data-input-press="ultimate">نهایی</button>
                </div>
            </div>`;
        this.form = this.root.querySelector('form');
        this.start = this.form.querySelector('[data-boss-start]');
        this.error = this.form.querySelector('[data-boss-error]');
        this.status = this.root.querySelector('[data-boss-status]');
        this.touch = this.root.querySelector('[data-boss-touch]');
        this.stickZone = this.touch.querySelector('[data-boss-stick-zone]');
        this.cue = this.status.querySelector('[data-boss-cue]');
        this.objective = this.status.querySelector('[data-boss-objective]');
        this.boss = this.form.elements.namedItem('boss');
        this.mode = this.form.elements.namedItem('mode');
        const description = this.form.querySelector('[data-boss-description]');
        for (const boss of BOSS_ARENA_BOSSES) this.boss.add(new Option(boss.title, boss.id));
        const updateBoss = () => {
            description.textContent = this.mode.value === 'lantern-arena' ? tactics[this.boss.selectedIndex]
                : this.mode.value.startsWith('lantern-') ? 'تمرین دوبعدی · بدون رتبه و جایزه'
                : BOSS_ARENA_BOSSES.find(boss => boss.id === this.boss.value)?.description ?? '';
        };
        this.boss.addEventListener('change', updateBoss);
        updateBoss();
        this.modeHelp = this.form.querySelector('[data-boss-mode-help]');
        for (const [id, mode] of Object.entries(BOSS_ARENA_MODES)) this.mode.add(new Option(mode.label, id));
        for (const trial of trials) this.mode.add(new Option('تمرین · ' + trial.title, trial.id));
        this.mode.addEventListener('change', () => {
            const selectable = this.mode.value === 'lantern-arena';
            this.boss.replaceChildren();
            if (selectable) techniques.forEach((name, i) => this.boss.add(new Option(name, 'style-' + i, false, i === 1)));
            else for (const boss of BOSS_ARENA_BOSSES) this.boss.add(new Option(boss.title, boss.id));
            updateBoss();
            this.updateMode();
        });
        this.player = this.status.querySelector('[data-boss-player]');
        this.phase = this.status.querySelector('[data-boss-phase]');
        this.time = this.status.querySelector('[data-boss-time]');
        this.bossHealth = this.status.querySelector('[data-boss-hp]');
        this.bossPosture = this.status.querySelector('[data-boss-posture]');
        this.playerHealth = this.status.querySelector('[data-player-hp]');
        this.stamina = this.status.querySelector('[data-player-stamina]');
        this.energy = this.status.querySelector('[data-player-energy]');
        this.skills = this.status.querySelector('[data-boss-skills]');
        this.skillLabels = [...this.skills.querySelectorAll('[data-skill]')];
        this.effects = this.skills.querySelector('[data-boss-effects]');
        this.character = this.form.elements.namedItem('character');
        this.character.addEventListener('change', () => this.updateMode());
        this.difficulty = this.form.elements.namedItem('difficulty');
        for (const character of characters) {
            this.character.add(new Option(character.slug === 'helia' && label ? label : character.name, character.slug, false, slug === character.slug));
        }
        this.difficulty.value = difficulty;
        this.form.querySelector('[data-boss-world]').hidden = !fromWorld;
        this.form.addEventListener('submit', event => {
            event.preventDefault();
            onStart({
                slug: this.character.value, choice: this.difficulty.value, mode: this.mode.value, bossId: this.boss.value,
            });
        });
        host.append(this.root);
        this.showEntry();
    }

    showEntry() {
        this.form.hidden = false;
        this.form.setAttribute('data-gamepad-scope', '');
        this.status.hidden = true;
        this.touch.hidden = true;
        this.loading(false);
    }

    updateMode(active = false) {
        const mode = this.mode.value;
        this.difficulty.disabled = active || mode === 'tutorial';
        const trial = trials.find(item => item.id === mode);
        if (trial) {
            this.boss.disabled = active || trial.index !== 0;
            this.modeHelp.textContent = trial.help;
            this.start.textContent = 'شروع تمرین';
            return;
        }
        this.boss.disabled = active;
        this.modeHelp.textContent = (BOSS_ARENA_MODES[mode] ?? BOSS_ARENA_MODES.practice).help;
        if (this.character.value === 'hannaneh') {
            this.modeHelp.textContent += ' بینش حنانه زمان باقی‌مانده تا ضربهٔ نگهبان را با حلقهٔ طلایی نشان می‌دهد. پیش از خالی شدن حلقه جاخالی بده.';
        }
        if (this.character.value === 'helia') {
            this.modeHelp.textContent += ' با جاخالی، ' + leadName + ' ۱٫۵ ثانیه از دید نگهبان پنهان می‌شود. هر ۸ ثانیه یک بار. حمله، شارژ، گارد یا ضربه‌خوردن او را آشکار می‌کند. حمله‌های قبلی هنوز خطر دارند.';
        }
        this.start.textContent = mode === 'tutorial' ? 'شروع آموزش' : 'شروع مبارزه';
    }

    loading(active, error = '') {
        this.start.disabled = active;
        this.character.disabled = active;
        this.boss.disabled = active;
        this.mode.disabled = active;
        this.updateMode(active);
        this.error.hidden = !error;
        this.error.textContent = error;
    }

    showBattle(slug) {
        this.form.hidden = true;
        this.form.removeAttribute('data-gamepad-scope');
        this.status.hidden = false;
        this.touch.hidden = false;
        this.status.querySelector('[data-enemy-name]').textContent = 'نگهبان کوکی';
        this.player.textContent = [...this.character.options].find(option => option.value === slug)?.text ?? slug;
    }

    updateTrial(t) {
        updateValue(this.status.querySelector('[data-enemy-name]'), enemyName(t));
        updateValue(this.player, (t.hero ^ t.ally) ? 'حنانه' : leadName);
        updateValue(this.phase, t.mode === 0 ? digits.format(t.phase) + ' / ' + digits.format(t.phases)
            : digits.format(t.round+1) + ' / ' + digits.format(t.rooms));
        updateValue(this.time, digits.format(t.mode === 8 ? Math.ceil((1800-t.tick)/60) : Math.floor(t.tick/60)) + ' ثانیه');
        setGauge(this.playerHealth, t.hp);
        setGauge(this.bossHealth, t.life, t.capacity || 1);
        setGauge(this.bossPosture, t.warning ? 100 * (1-t.warning/t.windup) : t.shield * 50);
        setGauge(this.energy, t.energy);
        setGauge(this.stamina, t.stamina);
        if (!this.skills.hidden) this.skills.hidden = true;
        if (!this.objective.hidden) this.objective.hidden = true;
        updateValue(this.cue, trialCue(t));
    }

    update(model, objectives) {
        const objective = objectives.cue(model) ?? '';
        const tutorial = objectives.mode === 'tutorial';
        if (this.objective.hidden !== (!objective)) this.objective.hidden = !objective;
        if (this.objective.hasAttribute('aria-live') !== tutorial) {
            if (tutorial) this.objective.setAttribute('aria-live', 'polite');
            else this.objective.removeAttribute('aria-live');
        }
        updateValue(this.objective, objective);
        const { player, boss, difficulty, tick } = model;
        setGauge(this.bossHealth, boss.hp, difficulty.bossHealth);
        setGauge(this.bossPosture, boss.posture);
        setGauge(this.playerHealth, player.hp);
        setGauge(this.stamina, player.stamina);
        setGauge(this.energy, player.energy);
        this.updateSkills(model);
        updateValue(this.phase, `مرحلهٔ ${digits.format(boss.phase)} از ۳`);
        updateValue(this.time, `${digits.format(Math.floor(tick / COMBAT_TICK_RATE))} ثانیه`);
        const attack = boss.attack;
        let cue = '';
        if (tick < boss.phaseUntil) cue = 'نگهبان دوباره نیرو می‌گیرد';
        else if (tick < boss.staggerUntil || player.counterUntil > 0 && tick <= player.counterUntil) cue = 'فرصت ضدحمله';
        else if (attack && tick < attack.startedAt + attack.windup + attack.pattern.active) cue = PATTERNS[attack.pattern.id];
        else if (model.projectile) cue = PATTERNS.governor;
        updateValue(this.cue, cue);
    }

    updateSkills({ player, boss, rules, tick }) {
        if (this.skills.hidden !== (!rules.charge)) this.skills.hidden = !rules.charge;
        if (!rules.charge) return;
        for (const element of this.skillLabels) {
            const id = element.dataset.skill;
            const move = rules.moves[id];
            const { reason, cooldown } = skillAvailability(player, move, tick);
            let label = 'آماده';
            if (id === 'charged' && player.charge) {
                const remaining = rules.charge.minimumTicks - (tick - player.charge.startedAt + 1);
                label = remaining > 0 ? secondsLeft(remaining) : 'رها کن';
            } else if (reason === 'cooldown') label = secondsLeft(cooldown);
            else if (reason === 'energy') label = digits.format(move.energy) + ' انرژی';
            else if (reason === 'stamina') label = digits.format(move.stamina) + ' توان';
            const state = reason ?? 'ready';
            if (element.dataset.state !== state) element.dataset.state = state;
            updateValue(element, SKILL_NAMES[id] + ' · ' + label);
        }
        const effects = [...activeStatusEffects(player, tick), ...activeStatusEffects(boss, tick)]
            .map(({ effect, expiresAt }) => (EFFECT_NAMES[effect.id] ?? effect.id) + ' ' + secondsLeft(expiresAt - tick));
        if (player.veil) {
            const { until, readyAt } = player.veil;
            if (tick < until) effects.unshift('نامرئی ' + secondsLeft(until - tick));
            else if (tick < readyAt) effects.push('پنهان‌کاری ' + secondsLeft(readyAt - tick));
            else effects.push('جاخالی نامرئی آماده');
        }
        if (this.effects.hidden !== (effects.length === 0)) this.effects.hidden = effects.length === 0;
        updateValue(this.effects, effects.join(' · '));
    }

    dispose() {
        this.root.remove();
    }
}
