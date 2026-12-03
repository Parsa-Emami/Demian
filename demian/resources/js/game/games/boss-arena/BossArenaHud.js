import { assignUiLayer, UI_LAYER } from '../../ui/UiLayer.js';
import { COMBAT_TICK_RATE } from '../../combat/CombatRules.js';
import { skillAvailability } from '../../combat/CombatSkillRegistry.js';
import { activeStatusEffects } from '../../combat/CombatStatusEffects.js';

const digits = new Intl.NumberFormat('fa-IR');
const PATTERNS = Object.freeze({
    escapement: 'ضربهٔ اول · گارد یا دفع',
    'boiler-slam': 'کوبش دیگ · بپر یا جاخالی بده',
    ratchet: 'یورش چرخ‌دنده · گارد یا دفع',
    governor: 'پرتابهٔ تنظیم‌گر · بپر یا دفع کن',
});
const SKILL_NAMES = Object.freeze({ charged: 'شارژی', special: 'ویژه', ultimate: 'نهایی' });
const EFFECT_NAMES = Object.freeze({ focus: 'تمرکز', exposed: 'دفاع ضعیف نگهبان', exhausted: 'فرسودگی' });

function secondsLeft(ticks) {
    return digits.format(Math.ceil(ticks / (COMBAT_TICK_RATE / 10)) / 10) + ' ث';
}

function updateValue(element, text) {
    if (element.textContent !== text) element.textContent = text;
}

export default class BossArenaHud {
    constructor(host, { characters, slug, difficulty, onStart, fromWorld }) {
        this.root = assignUiLayer(document.createElement('section'), UI_LAYER.LOCAL_BASE);
        this.root.className = 'boss-arena';
        this.root.dir = 'rtl';
        this.root.setAttribute('aria-label', 'میدان تمرینی دمیان');
        this.root.innerHTML = `
            <form class="boss-arena__entry" data-boss-entry>
                <span class="boss-arena__mode">تمرین مبارزه</span>
                <h2>نگهبان کوکی</h2>
                <p>نشانهٔ هر ضربه را بخوان، به‌موقع دفاع کن و در فرصت بازیابی حمله کن.</p>
                <div class="boss-arena__choices">
                    <label>کاراکتر <select name="character"></select></label>
                    <label>سختی <select name="difficulty">
                        <option value="story">آسان</option>
                        <option value="standard">استاندارد</option>
                        <option value="expert">حرفه‌ای</option>
                    </select></label>
                </div>
                <div class="boss-arena__actions">
                    <button class="boss-arena__primary" type="submit" data-boss-start>شروع مبارزه</button>
                    <button class="boss-arena__secondary" type="button" data-shell-action="exit-game">لابی</button>
                    <button class="boss-arena__secondary" type="button" data-shell-action="return-to-world" data-boss-world hidden>بازگشت به کافه</button>
                </div>
                <details>
                    <summary>کنترل‌ها و روش دفاع</summary>
                    <p>حرکت با جهت‌ها یا A / D. کلید J ضربهٔ سبک، L سنگین، C جاخالی، Space پرش، F ویژه و U ضربهٔ نهایی است. برای گارد K را نگه دار. درست پیش از برخورد K را بزن و بعد با J ضدحمله کن.</p>
                    <p>برای ضربهٔ شارژی G را نگه دار و وقتی «رها کن» را دیدی، کلید را رها کن. ضربهٔ نهایی به نوار انرژی کامل نیاز دارد.</p>
                    <p>روی دسته، با استیک یا جهت‌ها حرکت کن. A پرش، B جاخالی، X سبک، Y سنگین، LB گارد، RB ویژه، LT شارژی و RT ضربهٔ نهایی است.</p>
                </details>
                <p role="status" data-boss-error hidden></p>
            </form>
            <div class="boss-arena__status" data-boss-status hidden>
                <div class="boss-arena__bar boss-arena__bar--boss">
                    <div><strong>نگهبان کوکی</strong><span data-boss-phase></span></div>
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
                <div class="boss-arena__skills" data-boss-skills hidden aria-label="آمادگی مهارت‌ها">
                    <span data-skill="charged"></span>
                    <span data-skill="special"></span>
                    <span data-skill="ultimate"></span>
                    <span data-boss-effects hidden></span>
                </div>
            </div>
            <div class="boss-arena__touch" data-boss-touch data-control-surface dir="ltr" hidden>
                <div class="boss-arena__movement">
                    <button type="button" aria-label="حرکت چپ" data-input-hold="left">←</button>
                    <button type="button" aria-label="حرکت راست" data-input-hold="right">→</button>
                    <button type="button" aria-label="پرش" data-input-press="jump">↑</button>
                </div>
                <div class="boss-arena__combat" dir="rtl">
                    <button type="button" data-input-press="light">ضربه</button>
                    <button type="button" data-input-press="heavy">سنگین</button>
                    <button type="button" data-input-press="special">ویژه</button>
                    <button type="button" data-input-press="parry" data-input-hold="guard">گارد</button>
                    <button type="button" data-input-press="dodge">جاخالی</button>
                    <button type="button" data-input-hold="charge" data-input-release="chargeRelease">شارژی</button>
                    <button type="button" data-input-press="ultimate">نهایی</button>
                </div>
            </div>`;
        this.form = this.root.querySelector('form');
        this.start = this.form.querySelector('[data-boss-start]');
        this.error = this.form.querySelector('[data-boss-error]');
        this.status = this.root.querySelector('[data-boss-status]');
        this.touch = this.root.querySelector('[data-boss-touch]');
        this.cue = this.status.querySelector('[data-boss-cue]');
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
        this.difficulty = this.form.elements.namedItem('difficulty');
        for (const character of characters) {
            this.character.add(new Option(character.name, character.slug, false, slug === character.slug));
        }
        this.difficulty.value = difficulty;
        this.form.querySelector('[data-boss-world]').hidden = !fromWorld;
        this.form.addEventListener('submit', event => {
            event.preventDefault();
            onStart(this.character.value, this.difficulty.value);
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

    loading(active, error = '') {
        this.start.disabled = active;
        this.character.disabled = active;
        this.difficulty.disabled = active;
        this.error.hidden = !error;
        this.error.textContent = error;
    }

    showBattle(slug, replay) {
        this.form.hidden = true;
        this.form.removeAttribute('data-gamepad-scope');
        this.status.hidden = false;
        this.touch.hidden = replay;
        this.player.textContent = [...this.character.options].find(option => option.value === slug)?.text ?? slug;
    }

    update(model, replay) {
        const { player, boss, difficulty, tick } = model;
        this.bossHealth.max = difficulty.bossHealth;
        this.bossHealth.value = boss.hp;
        this.bossPosture.value = boss.posture;
        this.playerHealth.value = player.hp;
        this.stamina.value = player.stamina;
        this.energy.value = player.energy;
        this.updateSkills(model);
        updateValue(this.phase, `مرحلهٔ ${digits.format(boss.phase)} از ۳`);
        updateValue(this.time, `${digits.format(Math.floor(tick / COMBAT_TICK_RATE))} ثانیه`);
        const attack = boss.attack;
        let cue = '';
        if (tick < boss.phaseUntil) cue = 'نگهبان دوباره نیرو می‌گیرد';
        else if (tick < boss.staggerUntil || player.counterUntil > 0 && tick <= player.counterUntil) cue = 'فرصت ضدحمله';
        else if (attack && tick < attack.startedAt + attack.windup + attack.pattern.active) cue = PATTERNS[attack.pattern.id];
        else if (model.projectile) cue = PATTERNS.governor;
        updateValue(this.cue, replay ? ['بازپخش', cue].filter(Boolean).join(' · ') : cue);
    }

    updateSkills({ player, boss, rules, tick }) {
        this.skills.hidden = !rules.charge;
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
        this.effects.hidden = effects.length === 0;
        updateValue(this.effects, effects.join(' · '));
    }

    dispose() {
        this.root.remove();
    }
}
