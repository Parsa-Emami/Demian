import { drawHeliaRabbit } from '../../characters/HeliaRabbit.js';
import { limitedStartupBandwidth } from '../../characters/runtime/MobileNetworkPolicy.js';
import { emitHeliaContact } from '../../characters/motion/HeliaContactAudio.js';
import { drawCharacterFrame } from '../../characters/CharacterFrame.js';
import { runnerWeek, weeklyIndex, WEEKLY_VERSIONS } from '../../content/WeeklyContent.js';
import BaseGame from '../../contracts/BaseGame.js';
import DinoRunModel, { RUNNER_CONFIG } from './DinoRunModel.js';
import DinoRunEnvironment from './DinoRunEnvironment.js';
import { BUILTIN_CHARACTER_SLUGS, builtinCharacterAssetPair, characterReferenceBodyHeightRatio } from '../../characters/CharacterVisualContract.js';
import { arcadeCharacterLabel } from '../arcade/ArcadeCharacterRoster.js';
import { UI_LAYER, assignUiLayer } from '../../ui/UiLayer.js';
import RunnerReplay from './RunnerReplay.js';
import RunnerUltimateModel from './RunnerUltimateModel.js';
import RunnerUltimateReplay, { playUltimateReplay, ultimateInput } from './RunnerUltimateReplay.js';
import { ULTIMATE_BEST_KEY, ULTIMATE_RULES } from './RunnerUltimateRules.js';
import { drawUltimateTrack } from './RunnerUltimateScenery.js';
import RunnerTouchGesture from './RunnerTouchGesture.js';
import { beginnerProfileForWeek, PRACTICE_BEST_KEY, isBeginnerProfile } from './RunnerPracticeProfile.js';
import CanvasCharacterAvatar from '../../characters/CanvasCharacterAvatar.js';

const BEST_KEY = `demian.dino-run.best.${RUNNER_CONFIG.version}`;
const LESSON_KEY = 'demian.dino-run.tutorial.v1';
const scoreDigits = new Intl.NumberFormat('fa-IR', { useGrouping: false, minimumIntegerDigits: 5 });
const statDigits = new Intl.NumberFormat('fa-IR');
const OBSTACLE_LABELS = Object.freeze({
    'coffee-crate': 'جعبهٔ قهوه', chair: 'صندلی', suitcase: 'چمدان', 'traffic-cone': 'مخروط',
    'plant-pot': 'گلدان', 'book-stack': 'دستهٔ کتاب', barrel: 'بشکه', 'floor-fan': 'پنکه',
    cart: 'چرخ‌دستی کافه', swing: 'تابلوی متحرک', drop: 'فنجان افتاده',
    pendant: 'چراغ آویز', 'hanging-sign': 'تابلو آویز', 'serving-tray': 'سینی', pipe: 'لوله',
});
const ATTACKER_LABELS = Object.freeze(Object.fromEntries(BUILTIN_CHARACTER_SLUGS.map(slug => [slug, arcadeCharacterLabel(slug)])));
function readBest(key = BEST_KEY) { try { return Math.max(0, Number(localStorage.getItem(key)) || 0); } catch { return 0; } }
function saveBest(value, key = BEST_KEY) { try { localStorage.setItem(key, String(value)); } catch {} }

function collisionGuide(model) {
    if (model.endReason === 'fall') return 'داخل شکاف افتادی. پیش از لبه بپر و برای فاصلهٔ بیشتر دوباره پرش را بزن.';
    if (!model.hitObstacle) return 'زمان این دور تمام شد.';
    const { appearance, response } = model.hitObstacle;
    const name = model.hitBy ? `حملهٔ ${ATTACKER_LABELS[model.hitBy]}` : OBSTACLE_LABELS[appearance] ?? 'برخورد با مانع';
    return `${name} · ${response === 'jump' ? 'برای خطر زمینی، کمی پیش از برخورد بپر.' : 'برای خطر هوایی، اسلاید را تا عبور ادامه بده.'}`;
}

export default class DinoRunGame extends BaseGame {
    constructor() { super(); this.supportsInPlaceRestart = true; this.model = new DinoRunModel(); this.best = readBest(); this.finished = false; this.uiTime = 0; }
    async preload(context) {
        this.environment = new DinoRunEnvironment(context.services.performanceProfile);
        const playerFirst = context.services.characterVisuals.activeSlug === 'helia' && limitedStartupBandwidth();
        if (!playerFirst) void this.environment.load();
        // Only the player is on the first-playable-frame path. Two additional
        // attacker atlases previously blocked the entire runner launch.
        this.avatar = await context.services.characterVisuals.createCanvasAvatar('player', { player: true, sideView: true });
        if (playerFirst) void this.environment.load();
        this.attackAvatars = new Map();
    }
    hydrateAttackers(context, attackers) {
        const generation = this.attackerGeneration = (this.attackerGeneration ?? 0) + 1;
        this.attackAvatars.clear();
        const schedule = globalThis.requestIdleCallback
            ? callback => globalThis.requestIdleCallback(callback, { timeout: 1200 })
            : callback => globalThis.setTimeout(callback, 0);
        schedule(() => {
            if (this.context !== context || this.disposed || generation !== this.attackerGeneration) return;
            for (const slug of attackers) {
                void context.services.characterVisuals.createCanvasAvatar(slug,
                    { variant: 'lite', background: true, sideView: true }).then(base => {
                    if (this.context !== context || this.disposed || generation !== this.attackerGeneration) return;
                    for (const response of ['jump', 'duck']) {
                        this.attackAvatars.set(`${slug}:${response}`, new CanvasCharacterAvatar({
                            slug, image: base.texture.image, atlas: base.atlas, sideView: true,
                        }));
                    }
                }).catch(() => {
                    // Gameplay and the server-validated collision model stay
                    // usable if optional attacker art fails to download.
                });
            }
        });
    }
    async enter(context) {
        this.context = context;
        this.environment.reducedMotion = context.settings.resolvedReducedMotion();
        this.actor = { position: { x: RUNNER_CONFIG.playerX, z: 0 }, forward: { x: 1, z: 0 },
            speed: 0, grounded: true, airborne: false, jumpVelocity: 0,
            jumpForce: RUNNER_CONFIG.jumpSpeed / 100, motionState: 'idle' };
        this.characterManager = { characters: [], activeRecord: null,
            select: (id) => this.selectCharacter(id), activate: (id) => this.selectCharacter(id) };
        this.refreshRoster();
        this.hud = assignUiLayer(document.createElement('section'), UI_LAYER.LOCAL_BASE);
        this.hud.className = 'runner-hud'; this.hud.dir = 'rtl';
        this.hud.innerHTML = '<div class="runner-hud__title"><small>DEMIAN / CAFÉ RUN</small><strong>DINO RUN</strong></div><div class="runner-hud__score"><span><small>امتیاز</small><b data-run-score>۰۰۰۰۰</b></span><span><small data-run-best-label>رکورد تمرینی</small><b data-run-best>۰۰۰۰۰</b></span><div class="runner-hud__session" aria-label="آمار جاری"><span>زمان: <b data-run-time>۰</b> ثانیه</span><span>موانع: <b data-run-passed>۰</b></span></div></div><button type="button" data-shell-action="leaderboard" aria-label="نمایش لیدربورد">♛</button>';
        this.threat = document.createElement('div');
        this.threat.className = 'runner-threat';
        this.threat.setAttribute('role', 'status');
        this.threat.setAttribute('aria-live', 'polite');
        this.threat.hidden = true;
        this.hud.append(this.threat);
        const stats = document.createElement('div');
        stats.className = 'runner-hud__ultimate';
        stats.hidden = true;
        stats.innerHTML = '<span>مسافت <b data-run-distance>۰</b></span><span>دانه <b data-run-pickups>۰</b></span><span>زنجیره <b data-run-combo>—</b></span><progress max="180" value="0" aria-label="زمان باقی‌ماندهٔ زنجیره"></progress><small data-run-replay-badge hidden>بازپخش</small>';
        this.hud.querySelector('.runner-hud__score').append(stats);
        this.ultimateHud = stats;
        this.distanceNode = stats.querySelector('[data-run-distance]');
        this.pickupsNode = stats.querySelector('[data-run-pickups]');
        this.comboNode = stats.querySelector('[data-run-combo]');
        this.comboTimer = stats.querySelector('progress');
        this.comboTimer.max = ULTIMATE_RULES.comboTicks;
        this.replayBadge = stats.querySelector('[data-run-replay-badge]');
        context.root.querySelector('[data-game-hud-host]')?.append(this.hud);
        this.ready = assignUiLayer(document.createElement('div'), UI_LAYER.LOCAL_BASE);
        this.ready.className = 'runner-ready'; this.ready.dir = 'rtl';
        this.ready.innerHTML = '<span>DEMIAN · CAFÉ RUN</span><h2>این بار، توی کافه بدو.</h2><p>از موانع زمینی بپر و از زیر موانع هوایی اسلاید برو. تمرین آرام شروع می‌شود و به‌تدریج سخت‌تر خواهد شد.</p><button type="button" data-input-press="jump" data-input-hold="jumpHeld">شروع و پرش <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4m-6 6 6-6 6 6"/></svg></button><small data-runner-keyboard-guide>نگه‌دار: پرش بلندتر · Space / ↑ · ↓ برای اسلاید</small><small data-runner-touch-guide>برای پرش بلندتر، دکمهٔ پرش را نگه دار.</small><p data-run-ranking-mode role="status"></p>';
        this.modeButton = document.createElement('button');
        this.modeButton.type = 'button';
        this.modeButton.className = 'runner-ready__lesson runner-ready__mode';
        this.modeButton.dataset.runnerMode = 'ranked';
        this.modeButton.textContent = 'مسابقه رسمی · لیدربورد آنلاین';
        this.modeButton.addEventListener('click', () => {
            if (this.starting || this.selecting || this.model.status !== 'ready' || this.lessonStep) return;
            this.changeMode(this.run?.mode === 'ranked' ? 'practice' : 'ranked');
        });
        const keyboardGuide = this.ready.querySelector('[data-runner-keyboard-guide]');
        this.ultimateButton = document.createElement('button');
        this.ultimateButton.type = 'button';
        this.ultimateButton.className = 'runner-ready__lesson runner-ready__mode';
        this.ultimateButton.dataset.runnerUltimate = '';
        this.ultimateButton.addEventListener('click', () => {
            if (this.starting || this.selecting || this.model.status !== 'ready' || this.lessonStep) return;
            this.changeMode(this.run?.mode === 'ultimate' ? 'practice' : 'ultimate');
        });
        keyboardGuide.before(this.ultimateButton, this.modeButton);
        const lesson = document.createElement('button');
        lesson.type = 'button';
        lesson.className = 'runner-ready__lesson';
        lesson.dataset.runnerLesson = 'true';
        try { this.lessonLearned = localStorage.getItem(LESSON_KEY) === 'done'; } catch {}
        lesson.textContent = this.lessonLearned ? 'مرور پرش و اسلاید' : 'تمرین پیشنهادی · پرش و اسلاید';
        lesson.addEventListener('click', () => this.showLesson('jump'));
        this.ready.querySelector('[data-runner-keyboard-guide]').before(lesson);
        this.lessonPanel = assignUiLayer(document.createElement('section'), UI_LAYER.LOCAL_BASE);
        this.lessonPanel.className = 'runner-ready runner-lesson';
        this.lessonPanel.dir = 'rtl';
        this.lessonPanel.hidden = true;
        this.lessonPanel.innerHTML = '<span data-lesson-step></span><h2 data-lesson-title></h2><p data-lesson-copy role="status"></p><button type="button" data-lesson-start></button><button type="button" class="runner-ready__lesson" data-lesson-exit>بازگشت به شروع</button>';
        this.lessonPanel.querySelector('[data-lesson-start]').addEventListener('click', () => {
            if (this.lessonStep === 'done') this.leaveLesson();
            else this.startLesson();
        });
        this.lessonPanel.querySelector('[data-lesson-exit]').addEventListener('click', () => this.leaveLesson());
        const wordmark = document.createElement('img');
        wordmark.className = 'runner-wordmark'; wordmark.alt = 'دمیان · DEMIAN';
        wordmark.src = new URL('assets/environments/cafe-runner-v1/wordmark.png', document.baseURI).href;
        this.ready.prepend(wordmark);
        context.root.querySelector('[data-game-hud-host]')?.append(this.ready, this.lessonPanel);
        this.scoreNode = this.hud.querySelector('[data-run-score]'); this.bestNode = this.hud.querySelector('[data-run-best]');
        this.bestLabel = this.hud.querySelector('[data-run-best-label]');
        this.timeNode = this.hud.querySelector('[data-run-time]');
        this.passedNode = this.hud.querySelector('[data-run-passed]');
        const canvas = context.renderer.canvas;
        if (canvas) this.gesture = new RunnerTouchGesture(canvas,
            () => this.run?.mode === 'ultimate' && !this.playback && this.model.status === 'running'
                && context.app.sessionState === 'playing' && !context.input.touchBlocked(),
            () => {
                if (context.input.touchControls?.touchHaptics) globalThis.navigator?.vibrate?.(12);
            });
        this.resize();
    }
    changeMode(mode) {
        this.context.input.clearTouch();
        void this.startSession({ mode }).then(() => {
            this.ready?.querySelector('[data-input-press="jump"]')?.focus({ preventScroll: true });
        }).catch(() => this.context?.app.shell.toast('شروع دور انجام نشد. دوباره تلاش کن.', 'error'));
    }
    showLesson(step, missed = false) {
        this.lessonStep = step;
        this.lessonActive = false;
        this.ready.hidden = true;
        this.threat.hidden = true;
        this.lessonPanel.hidden = false;
        const jump = step === 'jump';
        const done = step === 'done';
        this.lessonPanel.querySelector('[data-lesson-step]').textContent = done ? 'تمرین کامل شد' : `تمرین ${jump ? '۱' : '۲'} از ۲`;
        this.lessonPanel.querySelector('[data-lesson-title]').textContent = done ? 'آمادهٔ دویدن هستی' : jump ? '↑ پرش از مانع زمینی' : '↓ اسلاید زیر مانع هوایی';
        this.lessonPanel.querySelector('[data-lesson-copy]').textContent = done ? 'حالا می‌توانی یک دور امتیازی شروع کنی.'
            : missed ? collisionGuide(this.model) : jump ? 'وقتی جعبه نزدیک شد، پرش را بزن. نگه‌داشتن دکمه پرش را بلندتر می‌کند.'
                : 'وقتی چراغ نزدیک شد، اسلاید را تا رد شدن از زیر آن ادامه بده.';
        const start = this.lessonPanel.querySelector('[data-lesson-start]');
        start.textContent = done ? 'رفتن به شروع دور' : missed ? 'تلاش دوباره' : 'شروع این تمرین';
        start.focus();
        if (done) {
            try { localStorage.setItem(LESSON_KEY, 'done'); } catch {}
            this.ready.querySelector('[data-runner-lesson]').textContent = 'مرور پرش و اسلاید';
        }
    }
    startLesson() {
        this.context.input.clearTouch();
        this.model = new DinoRunModel({ width: this.trackWidth });
        this.model.reset({ width: this.trackWidth, lesson: this.lessonStep });
        this.ultimateHud.hidden = true;
        this.lessonActive = true;
        this.lessonPanel.hidden = true;
        this.updateHud();
    }
    leaveLesson() {
        this.startSession().then(() => this.ready?.querySelector('[data-input-press="jump"]')?.focus())
            .catch(() => this.context?.app.shell.toast('شروع دور انجام نشد. دوباره تلاش کن.', 'error'));
    }
    refreshRoster() {
        this.characterManager.characters = BUILTIN_CHARACTER_SLUGS.map((slug) => ({
            id: slug, slug, name: arcadeCharacterLabel(slug), is_builtin: true,
            is_active: slug === this.avatar.slug, ...{ sprite_url: builtinCharacterAssetPair(slug).spriteUrl,
                atlas_url: builtinCharacterAssetPair(slug).atlasUrl }, settings: { scale: 1 } }));
        this.characterManager.activeRecord = this.characterManager.characters.find((r) => r.is_active);
    }
    async selectCharacter(slug) {
        if (!BUILTIN_CHARACTER_SLUGS.includes(slug) || this.selecting || this.starting || this.playback) return;
        if (['ranked', 'ultimate'].includes(this.run?.mode) && this.model.status === 'running') {
            this.context.app.shell.toast('کاراکتر تا پایان این دور ثابت است.');
            return;
        }
        this.selecting = true;
        try {
            const avatar = await this.context.services.characterVisuals.createCanvasAvatar(slug, { player: true, sideView: true });
            this.avatar = avatar; avatar.sync(this.actor, 0);
            this.context.services.characterVisuals.setActiveSlug(slug);
            this.refreshRoster();
            this.context.eventBus.emit('characters:changed', this.characterManager.characters);
            this.context.eventBus.emit('character:selected', { record: this.characterManager.activeRecord });
            if (this.model.status === 'ready' && !this.lessonStep) await this.startSession({ mode: this.run?.mode });
            else if (this.run?.mode === 'ranked') this.run.mode = 'practice';
        } finally { this.selecting = false; }
    }
    async startSession({ seed, restart = false, mode = restart ? this.run?.mode : 'practice', replay } = {}) {
        if (this.starting) return;
        const context = this.context;
        this.playback = replay && BUILTIN_CHARACTER_SLUGS.includes(replay.character) ? playUltimateReplay(replay) : null;
        const ultimate = mode === 'ultimate' || Boolean(this.playback);
        const ranked = mode === 'ranked' && seed === undefined && !ultimate;
        this.starting = true; this.finished = false;
        this.ready.hidden = true;
        this.lessonStep = null; this.lessonActive = false;
        this.lessonPanel.hidden = true;
        this.gesture?.clear();
        this.run = null;
        const width = Math.round(Math.min(RUNNER_CONFIG.maxWidth, Math.max(RUNNER_CONFIG.minWidth, this.trackWidth)));
        if (ultimate) {
            if (this.playback && this.avatar.slug !== replay.character) {
                const avatar = await context.services.characterVisuals.createCanvasAvatar(replay.character, { player: true, sideView: true });
                if (this.disposed || this.context !== context) return;
                this.avatar = avatar;
                this.refreshRoster();
            }
            const courseSeed = (this.playback ? replay.seed : seed ?? Date.now()) >>> 0;
            this.run = { mode: 'ultimate', seed: courseSeed };
            this.model = new RunnerUltimateModel(courseSeed);
            this.replay = this.playback ? null : new RunnerUltimateReplay(courseSeed, this.avatar.slug);
            this.bestKey = ULTIMATE_BEST_KEY;
            this.hydrateAttackers(context, []);
        } else {
            try {
                const run = context.services.leaderboards
                    ? await context.services.leaderboards.start({ width, character: this.avatar.slug, seed, practice: !ranked })
                    : { mode: 'practice', seed: seed ?? Date.now(), track_width: width };
                if (this.disposed || this.context !== context) return;
                if (context.app.nativeRunner && ranked && run.mode === 'ranked' && (run.rules_version !== RUNNER_CONFIG.version
                    && (run.rules_version !== WEEKLY_VERSIONS['dino-run'] || !Number.isSafeInteger(run.content_week) || run.content_week < 0))) {
                    throw new Error('Unsupported ranked runner rules.');
                }
                this.run = ranked && run.mode === 'ranked' ? run
                    : { mode: 'practice', seed: run.seed ?? seed ?? Date.now(), track_width: width, reason: run.reason };
            } catch {
                if (this.disposed || this.context !== context) return;
                this.run = { mode: 'practice', seed: seed ?? Date.now(), track_width: width,
                    reason: 'اتصال برقرار نشد؛ حالت تمرینی بدون جایزه فعال است.' };
            }
            const profile = this.run.mode === 'ranked'
                ? (this.run.rules_version === WEEKLY_VERSIONS['dino-run']
                    ? runnerWeek(RUNNER_CONFIG, this.run.content_week, this.avatar.slug) : RUNNER_CONFIG)
                : beginnerProfileForWeek(weeklyIndex(), this.avatar.slug);
            this.bestKey = isBeginnerProfile(profile) ? PRACTICE_BEST_KEY : BEST_KEY;
            this.model = new DinoRunModel({ seed: this.run.seed, width: this.run.track_width });
            this.model.reset({ seed: this.run.seed, width: this.run.track_width, profile });
            this.replay = new RunnerReplay();
            this.hydrateAttackers(this.context, profile.attackers);
        }
        this.best = context.app.nativeRunner ? 0 : readBest(this.bestKey);
        this.ultimateHud.hidden = !ultimate;
        this.replayBadge.hidden = !this.playback;
        this.actor.speed = 0; this.actor.airborne = false; this.actor.grounded = true; this.actor.motionState = 'idle';
        this.actor.jumpVelocity = 0;
        this.actor.jumpForce = RUNNER_CONFIG.jumpSpeed / 100;
        this.avatar.sync(this.actor, 0);
        const status = this.ready.querySelector('[data-run-ranking-mode]');
        if (status) status.textContent = this.run.mode === 'ranked'
            ? 'مسابقه رسمی · سختی ۶ تا ۱۰ · ثبت رکورد پس از تأیید سرور.'
            : ultimate ? 'Ultimate · بازی محلی با رکورد مستقل و بازپخش.'
                : [this.run.reason, 'تمرین · سختی ۲ تا ۶ · رکورد جداگانه روی دستگاه؛ بدون جایزه.'].filter(Boolean).join(' ');
        if (this.modeButton) {
            this.modeButton.dataset.runnerMode = this.run.mode === 'ranked' ? 'practice' : 'ranked';
            this.modeButton.textContent = this.run.mode === 'ranked' ? 'بازگشت به تمرین'
                : context.services.leaderboards?.connected ? 'مسابقه رسمی · لیدربورد آنلاین' : 'مسابقه رسمی · نیازمند اتصال API';
            this.modeButton.disabled = this.run.mode !== 'ranked' && !context.services.leaderboards?.connected;
        }
        this.ultimateButton.textContent = ultimate ? 'بازگشت به تمرین کلاسیک' : 'Ultimate · مسیر چالشی';
        if (this.bestLabel) this.bestLabel.textContent = this.run.mode === 'ranked' ? 'رکورد قواعد رسمی' : ultimate ? 'رکورد Ultimate' : 'رکورد تمرینی';
        this.ready.querySelector('p').textContent = ultimate
            ? 'از شکاف‌ها بپر، زیر موانع هوایی اسلاید برو و با جمع‌کردن دانه‌های قهوه زنجیره بساز.'
            : 'از موانع زمینی بپر و از زیر موانع هوایی اسلاید برو. تمرین آرام شروع می‌شود و به‌تدریج سخت‌تر خواهد شد.';
        this.ready.querySelector('[data-runner-keyboard-guide]').textContent = ultimate
            ? 'Space یا ↑ برای پرش، دوباره برای پرش دوم · ↓ برای اسلاید یا فرود سریع'
            : 'نگه‌دار: پرش بلندتر · Space / ↑ · ↓ برای اسلاید';
        this.ready.querySelector('[data-runner-touch-guide]').textContent = ultimate
            ? 'پرش را دوباره بزن تا در هوا بپری. برای فرود سریع اسلاید را بزن یا روی صحنه به پایین بکش.'
            : 'برای پرش بلندتر، دکمهٔ پرش را نگه دار.';
        this.ready.querySelector('[data-input-press="jump"]').firstChild.textContent = this.run.mode === 'ranked'
            ? 'شروع مسابقه ' : ultimate ? 'شروع Ultimate ' : 'شروع تمرین ';
        this.starting = false; this.updateHud();
    }
    fixedUpdate(dt, input = {}) {
        if (!this.context || this.context.app.sessionState !== 'playing' || this.finished || this.starting) return;
        if (this.context.root.dataset.sidebarState === 'expanded') {
            this.gesture?.clear();
            return;
        }
        if (this.lessonStep && !this.lessonActive) return;
        const model = this.model;
        if (model.scoring) input = this.playback
            ? this.playback.inputAt(model.tick)
            : ultimateInput(input, model.grounded, this.gesture?.consume());
        if (!this.lessonStep && this.replay && (model.status !== 'ready' || input.jump)) this.replay.record(input);
        const passedBefore = model.passed;
        model.step(dt, input);
        if (this.playback && ((model.status === 'over') !== (model.tick === this.playback.ticks))) {
            this.finish(false);
            return;
        }
        if (!this.lessonStep) {
            const rewards = model.scoring?.rewards ?? [];
            const cue = rewards.some(reward => reward.kind === 'pickups') ? 'pickup'
                : rewards.length ? 'combo' : model.passed > passedBefore ? 'passed'
                    : model.body?.launched && model.body.jumps > 1 ? 'jumped' : null;
            if (cue) this.context.eventBus.emit('feedback:cue', { gameId: 'dino-run', kind: cue });
        }
        const referenceSpeed = this.avatar.atlas?.render?.paceByTrackProfile ? model.profile.startSpeed : RUNNER_CONFIG.startSpeed;
        this.actor.speed = model.status === 'ready' ? 0 : Math.min(8.4, 6 * model.speed / referenceSpeed);
        this.actor.travelledDistance = this.actor.speed * dt;
        this.actor.airborne = model.scoring ? !model.grounded : model.y > 0 || model.vy > 0;
        this.actor.grounded = !this.actor.airborne;
        this.actor.jumpVelocity = model.vy / 100;
        this.actor.jumpForce = RUNNER_CONFIG.jumpSpeed / 100 * (model.body?.jumps === 2 ? ULTIMATE_RULES.airJumpFactor : 1);
        const sprintThreshold = this.avatar.state === 'sprint' ? 6 : 6.6;
        const gait = this.actor.speed === 0 ? 'idle' : this.actor.speed > sprintThreshold ? 'sprint' : 'run';
        this.actor.motionState = this.runnerMotionState(model, gait);
        this.avatar.sync(this.actor, dt);
        emitHeliaContact(this.context, 'dino-run', this.avatar,
            this.actor.grounded, !this.playback && model.status === 'running');
        for (const [key, avatar] of this.attackAvatars ?? []) {
            const airborne = key.endsWith(':duck');
            avatar.sync({ position: { x: 0, z: 0 }, forward: { x: -1, z: 0 }, speed: 7.2,
                travelledDistance: 7.2 * dt, grounded: !airborne, airborne,
                jumpVelocity: airborne ? -1 : 0, jumpForce: RUNNER_CONFIG.jumpSpeed / 100 }, dt);
        }
        if (this.lessonActive) {
            if (model.status === 'over') this.showLesson(this.lessonStep, true);
            else if (model.passed) this.showLesson(this.lessonStep === 'jump' ? 'duck' : 'done');
        } else if (model.status === 'over') this.finish();
    }
    runnerMotionState(model, gait) {
        const { animator, state, stateTime } = this.avatar;
        const supports = name => animator?.has(name) === true;
        const continuing = name => state === name && stateTime < animator.duration(name);
        if (model.status === 'over') {
            const terminal = model.hitObstacle ? 'obstacle-hit' : model.score > this.best ? 'record-break' : 'defeat';
            if (supports(terminal)) return terminal;
        }
        if (model.duck) {
            const enteringSlide = state !== 'slide' && state !== 'slide-enter';
            return supports('slide-enter') && (enteringSlide || continuing('slide-enter')) ? 'slide-enter' : 'slide';
        }
        if (model.landingTime > 0 && !this.actor.airborne) {
            if (model.landingTime > .16 && supports('hard-landing')) return 'hard-landing';
            if (model.scoring && continuing('hard-landing') && supports('hard-landing')) return 'hard-landing';
            return 'land';
        }
        if (supports('slide-exit') && (state === 'slide' || state === 'slide-enter' || continuing('slide-exit'))) {
            return 'slide-exit';
        }
        if (gait !== 'idle' && supports('run-start') && (state === 'idle' || continuing('run-start'))) {
            return 'run-start';
        }
        return gait;
    }
    update(dt = 0) {
        this.uiTime += dt;
        if (this.uiTime >= .1) { this.uiTime = 0; this.updateHud(); }
    }
    updateHud() {
        if (!this.hud) return;
        const score = this.lessonStep ? 0 : this.model.score;
        this.scoreNode.textContent = scoreDigits.format(score);
        this.bestNode.textContent = scoreDigits.format(Math.max(this.best, score));
        if (this.timeNode) this.timeNode.textContent = statDigits.format(Math.floor(this.model.time));
        if (this.passedNode) this.passedNode.textContent = statDigits.format(this.lessonStep ? 0 : this.model.passed);
        this.ready.hidden = this.starting || Boolean(this.lessonStep) || Boolean(this.playback) || this.model.status !== 'ready';
        const model = this.model;
        if (model.scoring) {
            this.distanceNode.textContent = statDigits.format(Math.floor(model.distance / 10));
            this.pickupsNode.textContent = statDigits.format(model.scoring.pickups);
            this.comboNode.textContent = model.scoring.combo ? `×${statDigits.format(model.scoring.combo)}` : '—';
            this.comboTimer.value = Math.max(0, model.scoring.expires - model.tick);
        }
        const obstacle = model.status === 'running' && (!this.lessonStep || this.lessonActive)
            ? model.obstacles.find((entry) => !entry.scored && entry.x + entry.w >= RUNNER_CONFIG.playerX
                && entry.x - RUNNER_CONFIG.playerX < model.speed * 1.4)
            : null;
        this.threat.hidden = !obstacle;
        if (obstacle) {
            const cue = obstacle.type === 'gap' ? '↑ شکاف مسیر · پرش'
                : obstacle.appearance === 'drop' ? '↑ فنجان در حال سقوط · پرش'
                    : obstacle.response === 'jump' ? '↑ زمینی · پرش' : '↓ هوایی · اسلاید';
            this.threat.dataset.response = obstacle.response;
            if (this.threat.textContent !== cue) this.threat.textContent = cue;
        }
    }
    finish(replayValid = true) {
        if (this.finished) return;
        this.finished = true;
        this.gesture?.clear();
        const model = this.model;
        const previousBest = this.best;
        if (!this.playback) {
            this.best = Math.max(this.best, model.score);
            if (!this.context.app.nativeRunner) saveBest(this.best, this.bestKey);
        }
        this.updateHud();
        const ultimate = Boolean(model.scoring);
        const stats = { 'حالت': this.playback ? 'بازپخش Ultimate' : ultimate ? 'Ultimate · محلی'
            : isBeginnerProfile(model.profile) ? 'تمرینی · بدون جایزه' : this.run?.mode === 'ranked' ? 'مسابقه رسمی' : 'دور غیررقابتی',
        'رکورد': statDigits.format(this.best), 'موانع ردشده': statDigits.format(model.passed),
        'زمان': `${statDigits.format(Math.floor(model.time))} ثانیه`, 'کاراکتر': arcadeCharacterLabel(this.avatar.slug) };
        if (ultimate) Object.assign(stats, {
            'امتیاز مسافت': Math.floor(model.distance / 10), 'امتیاز مهارت': model.scoring.bonus,
            'دانه‌های قهوه': model.scoring.pickups, 'بیشترین زنجیره': model.scoring.peak,
            'عبورهای نزدیک': model.scoring.nearMisses, 'جا‌خالی‌های دقیق': model.scoring.perfectDodges,
            'فرودهای دقیق': model.scoring.perfectLandings,
        });
        this.context.app.completeGame({
            title: this.playback ? (replayValid ? 'بازپخش تمام شد' : 'بازپخش ناسازگار است')
                : model.score > previousBest ? 'رکورد تازه!' : 'یک بار دیگر؟',
            subtitle: replayValid ? collisionGuide(model) : 'این بازپخش با نتیجهٔ شبیه‌سازی سازگار نیست.',
            score: replayValid ? model.score : undefined,
            won: false,
            ranking: ultimate ? { status: 'practice' }
                : this.context.services?.leaderboards?.finish(this.run, model, this.replay, this.avatar.slug),
            replay: ultimate && !this.playback ? this.replay?.payload() : null,
            stats,
        });
    }
    resize() {
        if (!this.context) return;
        this.environment.tier = this.context.renderer.quality?.quality ?? 'balanced';
        this.context.renderer.resizeSmooth();
        const { width, height } = this.context.renderer.logicalDimensions();
        this.width = width; this.height = height;
        this.scale = Math.min(height / 430, width / 420);
        this.trackWidth = Math.round(Math.min(RUNNER_CONFIG.maxWidth, Math.max(RUNNER_CONFIG.minWidth, width / this.scale)));
        if (!this.run) this.model.setWidth?.(this.trackWidth);
        const portrait = width < height;
        this.ground = portrait ? height * .67 : height * .74;
    }
    render(alpha) {
        if (!this.context) return;
        const ctx = this.context.renderer.beginFrame('#eee9dc');
        const { width: w, height: h, scale: s, ground: ground } = this;
        const frame = this.model.snapshot(alpha); const distance = frame.distance;
        const light = this.environment.draw(ctx, { width: w, height: h, ground, scale: s, distance, time: this.model.time });
        if (frame.gaps) drawUltimateTrack(ctx, frame, { ground, height: h, width: w, scale: s, night: light.night });
        this.environment.drawObstacles(ctx, frame.obstacles, { ground, scale: s, time: this.model.time, night: light.night });
        this.drawAttackers(ctx, frame.obstacles, alpha);
        const onPlatform = frame.platforms?.find(platform => platform.anchor === this.model.body.surface);
        const surface = ground - (onPlatform?.y ?? 0) * s;
        const gapBelow = frame.gaps?.some(gap => RUNNER_CONFIG.playerX >= gap.x && RUNNER_CONFIG.playerX < gap.x + gap.w);
        this.environment.drawDust(ctx, { x: RUNNER_CONFIG.playerX * s, ground: surface, scale: s, time: this.model.time,
            sliding: this.model.duck, running: this.model.status === 'running' && (this.model.grounded ?? this.model.y === 0) });
        const avatar = this.avatar, sample = avatar.animator.sample(alpha);
        const sprite = avatar.atlas.frames[sample.frameName];
        if (sprite) {
            const ratio = characterReferenceBodyHeightRatio(avatar.atlas, { sideView: true, fallback: .9 });
            const spriteSize = RUNNER_CONFIG.bodyHeight / ratio * s;
            const x = RUNNER_CONFIG.playerX * s, y = ground - frame.y * s;
            const lift = Math.max(0, Math.min(1, (frame.y - (onPlatform?.y ?? 0)) / 120));
            if ((!gapBelow || onPlatform) && frame.y >= 0) {
                ctx.fillStyle = `rgba(35,48,32,${.18 * (1 - lift * .65)})`;
                ctx.beginPath(); ctx.ellipse(x, surface, (25 - lift * 7) * s, (3 + lift) * s, 0, 0, Math.PI * 2); ctx.fill();
            }
            if (avatar.slug === 'helia' && frame.y >= 0) {
                drawHeliaRabbit(ctx, x - RUNNER_CONFIG.bodyHeight * .64 * s, y,
                    RUNNER_CONFIG.bodyHeight * .35 * s, 1, this.model.time, this.model.status === 'running',
                    this.environment.reducedMotion);
            }
            ctx.save(); ctx.translate(x, y);
            ctx.imageSmoothingEnabled = avatar.atlas.render?.smoothSampling !== false;
            ctx.imageSmoothingQuality = 'high';
            drawCharacterFrame(ctx, avatar.texture.image, sprite,
                -spriteSize * (avatar.atlas.pivot?.x ?? .5), -spriteSize * (avatar.atlas.pivot?.y ?? .965), spriteSize, spriteSize);
            ctx.restore();
        }
        this.context.renderer.present();
    }
    drawAttackers(ctx, obstacles, alpha) {
        const s = this.scale;
        for (const obstacle of obstacles) {
            if (!obstacle.attacker || obstacle.x > this.width / s + 80 || obstacle.x + obstacle.w < 0) continue;
            const avatar = this.attackAvatars?.get(`${obstacle.attacker}:${obstacle.response}`);
            const sprite = avatar?.atlas.frames[avatar.animator.sample(alpha).frameName];
            if (!sprite) {
                // Preserve a visible hazard before its optional atlas loads:
                // scoring, collision geometry and response cues are unchanged.
                const x = (obstacle.x + obstacle.w / 2) * s, y = this.ground - obstacle.y * s;
                ctx.save();
                ctx.fillStyle = '#a84c37';
                ctx.strokeStyle = '#ffe0ad';
                ctx.lineWidth = 2 * s;
                ctx.beginPath();
                ctx.arc(x, y - 34 * s, 20 * s, 0, Math.PI * 2);
                ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#fff5d8';
                ctx.font = `700 ${12 * s}px Vazirmatn, sans-serif`;
                ctx.textAlign = 'center';
                ctx.fillText(ATTACKER_LABELS[obstacle.attacker] ?? '!', x, y - 61 * s);
                ctx.restore();
                continue;
            }
            const ratio = characterReferenceBodyHeightRatio(avatar.atlas, { sideView: true, fallback: .9 });
            const size = RUNNER_CONFIG.bodyHeight / ratio * s;
            const x = (obstacle.x + obstacle.w / 2) * s, y = this.ground - obstacle.y * s;
            ctx.save();
            ctx.fillStyle = 'rgba(55,20,15,.25)'; ctx.beginPath();
            ctx.ellipse(x, this.ground, 25 * s, 3 * s, 0, 0, Math.PI * 2); ctx.fill();
            if (!this.environment.reducedMotion) {
                ctx.strokeStyle = 'rgba(255,139,94,.65)'; ctx.lineWidth = 2 * s;
                for (let i = 0; i < 3; i++) {
                    ctx.beginPath(); ctx.moveTo(x + 25 * s, y - (14 + 12 * i) * s);
                    ctx.lineTo(x + (42 + 9 * i) * s, y - (14 + 12 * i) * s); ctx.stroke();
                }
            }
            ctx.imageSmoothingEnabled = avatar.atlas.render?.smoothSampling !== false;
            ctx.imageSmoothingQuality = 'high';
            drawCharacterFrame(ctx, avatar.texture.image, sprite,
                x - size * (avatar.atlas.pivot?.x ?? .5), y - size * (avatar.atlas.pivot?.y ?? .965), size, size);
            const label = `← ${ATTACKER_LABELS[obstacle.attacker]}`;
            ctx.direction = 'rtl';
            ctx.font = `700 ${12 * s}px Vazirmatn, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            const labelWidth = ctx.measureText(label).width + 16 * s;
            const labelX = Math.min(this.width - labelWidth / 2 - 6 * s, Math.max(labelWidth / 2 + 6 * s, x));
            ctx.fillStyle = '#722f28'; ctx.fillRect(labelX - labelWidth / 2, y - 82 * s, labelWidth, 20 * s);
            ctx.fillStyle = '#fff1d7'; ctx.fillText(label, labelX, y - 72 * s);
            ctx.restore();
        }
    }
    pause() { this.gesture?.clear(); }
    resume() {}
    applySettings() {
        if (this.environment && this.context) this.environment.reducedMotion = this.context.settings.resolvedReducedMotion();
    }
    async exit() {}
    dispose() { this.gesture?.dispose(); this.disposed = true; this.hud?.remove(); this.ready?.remove(); this.lessonPanel?.remove(); this.environment?.dispose(); this.attackAvatars?.clear(); this.environment = null; this.hud = null; this.context = null; this.avatar = null; }
}
