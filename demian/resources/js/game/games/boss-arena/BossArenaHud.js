import { assignUiLayer, UI_LAYER } from '../../ui/UiLayer.js';
import { COMBAT_TICK_RATE } from '../../combat/CombatRules.js';

const digits = new Intl.NumberFormat('fa-IR');
const PATTERNS = Object.freeze({
    escapement: 'ضربهٔ اول · گارد یا دفع',
    'boiler-slam': 'کوبش دیگ · بپر یا جاخالی بده',
    ratchet: 'یورش چرخ‌دنده · گارد یا دفع',
    governor: 'پرتابهٔ تنظیم‌گر · بپر یا دفع کن',
});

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
                    <p>حرکت با جهت‌ها یا A / D. کلید J ضربهٔ سبک، L ضربهٔ سنگین، C جاخالی، Space پرش و F ضربهٔ ویژه است. برای گارد K را نگه دار. درست پیش از برخورد K را بزن و بلافاصله J را برای ضدحمله فشار بده.</p>
                    <p>روی دسته، با استیک یا جهت‌ها حرکت کن. A پرش، B جاخالی، X ضربهٔ سبک، Y ضربهٔ سنگین، LB گارد و RB ضربهٔ ویژه است.</p>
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
                    <progress data-player-energy max="100" aria-label="انرژی ضربهٔ ویژه"></progress>
                </div>
                <p data-boss-cue role="status" aria-live="polite"></p>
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

    dispose() {
        this.root.remove();
    }
}
