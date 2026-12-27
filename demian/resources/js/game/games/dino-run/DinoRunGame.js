import { finishRally } from '../../rendering2d/RallyLight.js';
import { runningFloor, stepLight } from './RallyArcade.js';
import { runnerPatch } from './ArcadeLight.js';
import { awaitBackdrop } from '../../performance/OpeningBackdrop.js';
import { runnerContact, advanceSlide, runnerFrame } from './RunnerContact.js';
import CaspianRenderer, { useCaspian } from './CaspianRenderer.js';
import { runnerView, subjectLight } from '../../rendering2d/SubjectLight.js';
import { drawHeliaRabbit } from '../../characters/HeliaRabbit.js';
import { emitHeliaContact } from '../../characters/motion/HeliaContactAudio.js';
import { drawClassicRunner } from '../../rendering2d/HeliaNocturne.js';
import BaseGame from '../../contracts/BaseGame.js';
import { RUNNER_CONFIG } from './DinoRunModel.js';
import DinoRunEnvironment, { runnerNight } from './DinoRunEnvironment.js';
import { BUILTIN_CHARACTER_SLUGS, builtinCharacterAssetPair, characterReferenceBodyHeightRatio } from '../../characters/CharacterVisualContract.js';
import { arcadeCharacterLabel } from '../arcade/ArcadeCharacterRoster.js';
import { UI_LAYER, assignUiLayer } from '../../ui/UiLayer.js';
import RunnerUltimateModel from './RunnerUltimateModel.js';
import RunnerUltimateReplay, { playUltimateReplay, ultimateInput } from './RunnerUltimateReplay.js';
import { ULTIMATE_BEST_KEY, ULTIMATE_RULES } from './RunnerUltimateRules.js';
import { drawUltimateTrack } from './RunnerUltimateScenery.js';
import RunnerTouchGesture from './RunnerTouchGesture.js';

const LESSON_KEY = 'demian.dino-run.tutorial.v1';
const scoreDigits = new Intl.NumberFormat('fa-IR', { useGrouping: false, minimumIntegerDigits: 5 });
const statDigits = new Intl.NumberFormat('fa-IR');
const OBSTACLE_LABELS = Object.freeze({
    'coffee-crate': 'جعبهٔ قهوه', chair: 'صندلی', suitcase: 'چمدان', 'traffic-cone': 'مخروط',
    'plant-pot': 'گلدان', 'book-stack': 'دستهٔ کتاب', barrel: 'بشکه', 'floor-fan': 'پنکه',
    stack: 'برج جعبه‌ها', awning: 'سایبان', shutter: 'کرکره', stride: 'دروازهٔ سبز',
    cart: 'چرخ‌دستی کافه', swing: 'تابلوی متحرک', drop: 'فنجان افتاده',
    pendant: 'چراغ آویز', 'hanging-sign': 'تابلو آویز', 'serving-tray': 'سینی', pipe: 'لوله',
});
function readBest(key = ULTIMATE_BEST_KEY) { try { return Math.max(0, Number(localStorage.getItem(key)) || 0); } catch { return 0; } }
function saveBest(value, key = ULTIMATE_BEST_KEY) { try { localStorage.setItem(key, String(value)); } catch {} }

function collisionGuide(model) {
    if (model.endReason === 'fall') return 'داخل شکاف افتادی. پیش از لبه بپر و برای فاصلهٔ بیشتر دوباره پرش را بزن.';
    if (!model.hitObstacle) return 'زمان این دور تمام شد.';
    const { appearance, response } = model.hitObstacle;
    const name = model.hitBy ? 'مانع ساعت‌ساز' : OBSTACLE_LABELS[appearance] ?? 'برخورد با مانع';
    if (response === 'run') return 'از دروازهٔ سبز با پای روی زمین رد شو. اسلاید و پرش را رها کن.';
    if (response === 'double') return 'برای رد شدن از برج، قبل از جعبه بپر و در هوا دوباره پرش را بزن.';
    if (response === 'short') return 'برای عبور از زیر سایبان، دکمهٔ پرش را سریع رها کن.';
    return `${name} · ${response === 'jump' ? 'برای خطر زمینی، کمی پیش از برخورد بپر.' : 'برای خطر هوایی، اسلاید را تا عبور ادامه بده.'}`;
}

const prompts = { run: 'بدَو', short: 'پرش کوتاه', double: 'دو پرش', duck: 'اسلاید', jump: 'پرش' };

export function runnerCue(obstacles, body) {
    const [first] = obstacles;
    if (first.double) return '↑↑ شکاف بلند · دو بار بپر';
    if (first.type === 'gap') return '↑ شکاف مسیر · پرش';
    const steps = [];
    for (const obstacle of obstacles) {
        if (obstacle.type === 'gap' || steps.length === 3) break;
        if (obstacle.response !== steps.at(-1)) steps.push(obstacle.response);
    }
    const labels = steps.map(key => prompts[key]);
    if (steps[0] === 'duck' && body?.surface === null) labels[0] = 'فرود سریع';
    if (labels.length > 1) return labels.join(' ← ');
    if (first.response === 'run') return '⇥ ایستاده بدَو';
    if (first.response === 'short') return '↥ پرش کوتاه';
    if (first.response === 'double') return '↑↑ برج · دو بار بپر';
    if (first.appearance === 'drop') return '↑ فنجان در حال سقوط · پرش';
    return first.response === 'jump' ? '↑ زمینی · پرش' : body?.surface === null ? '↓ فرود سریع و اسلاید' : '↓ هوایی · اسلاید';
}

export default class DinoRunGame extends BaseGame {
    constructor() { super(); this.supportsInPlaceRestart = true; this.model = new RunnerUltimateModel(0); this.best = readBest(); this.finished = false; this.uiTime = 0; }
    async preload(context) {
        this.environment = new DinoRunEnvironment(context.services.performanceProfile);
        const { characterVisuals } = context.services;
        const player = characterVisuals.createCanvasAvatar('player', { player: true, sideView: true });
        const prioritizeActor = characterVisuals.activeSlug === 'helia';
        if (!prioritizeActor) void this.environment.load();
        const avatar = await player;
        if (this.disposed) return;
        this.avatar = avatar;
        const interior = prioritizeActor ? this.environment.load() : null;
        if (useCaspian()) {
            const mount = () => {
                if (this.disposed) return;
                this.caspian = new CaspianRenderer();
                void this.caspian.select(this.avatar);
            };
            if (interior) void awaitBackdrop(interior, 160).then(mount);
            else mount();
        }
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
        this.hud.innerHTML = '<div class="runner-hud__title"><small>DEMIAN / ULTIMATE</small><strong>DINO RUN</strong></div><div class="runner-hud__score"><span><small>امتیاز</small><b data-run-score>۰۰۰۰۰</b></span><span><small data-run-best-label>بهترین رکورد</small><b data-run-best>۰۰۰۰۰</b></span><div class="runner-hud__session" aria-label="آمار جاری"><span>زمان: <b data-run-time>۰</b> ثانیه</span><span>موج <b data-run-wave>۱</b></span><span>موانع: <b data-run-passed>۰</b></span></div></div>';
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
        this.ready.innerHTML = `
            <span dir="ltr">DINO RUN · ULTIMATE</span>
            <h2>از شکاف‌ها بپر، زیر تابلوها سُر بخور.</h2>
            <p>از دروازهٔ سبز ایستاده رد شو، زیر کرکره سُر بخور و برای برج‌ها دو بار بپر. زیر سایبان پرش رو زود رها کن.</p>
            <button type="button" data-input-press="jump" data-input-hold="jumpHeld">شروع Ultimate <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4m-6 6 6-6 6 6"/></svg></button>
            <small data-runner-keyboard-guide>Space یا ↑ برای پرش، دوباره برای پرش دوم · ↓ برای اسلاید یا فرود سریع</small>
            <small data-runner-touch-guide>پرش رو نگه دار و برای پرش دوم دوباره بزن. برای فرود سریع انگشتت رو به پایین بکش.</small>
            <p data-run-ranking-mode role="status">رکورد روی این دستگاه ذخیره می‌شه. بعد از هر دور می‌تونی بازپخش رو ببینی.</p>`;
        const lesson = document.createElement('button');
        lesson.type = 'button';
        lesson.className = 'runner-ready__lesson';
        lesson.dataset.runnerLesson = 'true';
        try { this.lessonLearned = localStorage.getItem(LESSON_KEY) === 'done'; } catch {}
        lesson.textContent = this.lessonLearned ? 'مرور پرش و اسلاید' : 'آموزش پرش و اسلاید';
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
        if (document.querySelector('meta[name="demian-caspian"]') && !context.app.nativeRunner) {
            const preview = document.createElement('a');
            preview.className = 'runner-caspian-link';
            preview.textContent = 'تمرین کلاسیک کاسپین';
            preview.href = new URL('caspian/index.html', document.baseURI).href;
            preview.target = '_blank';
            preview.rel = 'noopener';
            preview.addEventListener('click', event => {
                event.stopPropagation();
                const link = new URL('caspian/index.html', document.baseURI);
                link.searchParams.set('hero', this.avatar.slug);
                preview.href = link.href;
            });
            this.ready.querySelector('span').replaceWith(preview);
        }
        context.root.querySelector('[data-game-hud-host]')?.append(this.ready, this.lessonPanel);
        this.scoreNode = this.hud.querySelector('[data-run-score]'); this.bestNode = this.hud.querySelector('[data-run-best]');
        this.timeNode = this.hud.querySelector('[data-run-time]');
        this.waveNode = this.hud.querySelector('[data-run-wave]');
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
        this.model = new RunnerUltimateModel(0, this.lessonStep);
        this.lastSlide = this.slideDepth = 0;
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
        if (this.model.status === 'running') {
            this.context.app.shell.toast('کاراکتر تا پایان این دور ثابت است.');
            return;
        }
        this.selecting = true;
        try {
            const avatar = await this.context.services.characterVisuals.createCanvasAvatar(slug, { player: true, sideView: true });
            if (this.disposed) return;
            this.avatar = avatar;
            void this.caspian?.select(avatar);
            avatar.sync(this.actor, 0);
            this.context.services.characterVisuals.setActiveSlug(slug);
            this.refreshRoster();
            this.context.eventBus.emit('characters:changed', this.characterManager.characters);
            this.context.eventBus.emit('character:selected', { record: this.characterManager.activeRecord });
            if (this.model.status === 'ready' && !this.lessonStep) await this.startSession();
        } finally { this.selecting = false; }
    }
    async startSession({ seed, replay } = {}) {
        if (this.starting) return;
        this.starting = true;
        const context = this.context;
        try {
            const playback = replay && BUILTIN_CHARACTER_SLUGS.includes(replay.character) ? playUltimateReplay(replay) : null;
            if (replay && !playback) throw Error('Unsupported Ultimate replay');
            if (playback && this.avatar.slug !== replay.character) {
                const avatar = await context.services.characterVisuals.createCanvasAvatar(replay.character, { player: true, sideView: true });
                if (this.disposed || this.context !== context) return;
                this.avatar = avatar;
                void this.caspian?.select(avatar);
                this.refreshRoster();
            }
            this.finished = false;
            this.lessonStep = null;
            this.lessonActive = false;
            this.lessonPanel.hidden = true;
            this.gesture?.clear();
            this.playback = playback;
            const courseSeed = (playback ? replay.seed : seed ?? Date.now()) >>> 0;
            this.run = { mode: 'ultimate', seed: courseSeed };
            this.model = new RunnerUltimateModel(courseSeed);
            this.lastSlide = this.slideDepth = 0;
            this.replay = playback ? null : new RunnerUltimateReplay(courseSeed, this.avatar.slug);
            this.bestKey = ULTIMATE_BEST_KEY;
            this.best = context.app.nativeRunner ? 0 : readBest(this.bestKey);
            this.ultimateHud.hidden = false;
            this.replayBadge.hidden = !playback;
            this.actor.speed = 0;
            this.actor.airborne = false;
            this.actor.grounded = true;
            this.actor.motionState = 'idle';
            this.terminalExpression = null;
            this.actor.jumpVelocity = 0;
            this.actor.jumpForce = RUNNER_CONFIG.jumpSpeed / 100;
            this.avatar.sync(this.actor, 0);
        } finally {
            this.starting = false;
        }
        this.updateHud();
    }
    fixedUpdate(dt, input = {}) {
        if (!this.context || this.context.app.sessionState !== 'playing' || this.finished || this.starting) return;
        if (this.context.root.dataset.sidebarState === 'expanded') {
            this.gesture?.clear();
            return;
        }
        if (this.lessonStep && !this.lessonActive) return;
        const model = this.model;
        input = this.playback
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
        this.actor.airborne = !model.grounded;
        this.actor.grounded = !this.actor.airborne;
        this.actor.jumpVelocity = model.vy / 100;
        this.actor.jumpForce = RUNNER_CONFIG.jumpSpeed / 100 * (model.body?.jumps === 2 ? ULTIMATE_RULES.airJumpFactor : 1);
        const sprintThreshold = this.avatar.state === 'sprint' ? 6 : 6.6;
        const gait = this.actor.speed === 0 ? 'idle' : this.actor.speed > sprintThreshold ? 'sprint' : 'run';
        this.actor.motionState = this.runnerMotionState(model, gait);
        this.avatar.sync(this.actor, dt);
        if (this.avatar.slug === 'helia') {
            this.lastSlide = this.slideDepth ?? 0;
            this.slideDepth = advanceSlide(this.lastSlide, model, dt);
        }
        emitHeliaContact(this.context, 'dino-run', this.avatar,
            this.actor.grounded, !this.playback && model.status === 'running');
        if (this.lessonActive) {
            if (model.status === 'over') this.showLesson(this.lessonStep, true);
            else if (model.passed) this.showLesson(this.lessonStep === 'jump' ? 'duck' : 'done');
        } else if (model.status === 'over') {
            this.render(1);
            this.finish();
        }
    }
    runnerMotionState(model, gait) {
        const { animator, state, stateTime } = this.avatar;
        const supports = name => animator?.has(name) === true;
        const continuing = name => state === name && stateTime < animator.duration(name);
        if (model.status === 'over') {
            const terminal = model.hitObstacle ? 'obstacle-hit' : model.score > this.best ? 'record-break' : 'defeat';
            this.terminalExpression = terminal;
            if (supports(terminal)) return terminal;
        }
        if (model.duck) {
            const enteringSlide = state !== 'slide' && state !== 'slide-enter';
            return supports('slide-enter') && (enteringSlide || continuing('slide-enter')) ? 'slide-enter' : 'slide';
        }
        if (model.landingTime > 0 && !this.actor.airborne) {
            if (model.landingTime > .16 && supports('hard-landing')) return 'hard-landing';
            if (continuing('hard-landing') && supports('hard-landing')) return 'hard-landing';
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
        this.hud.hidden = !this.ready.hidden;
        const model = this.model;
        if (this.ultimateHud) {
            this.waveNode.textContent = statDigits.format(model.difficulty.level);
            this.distanceNode.textContent = statDigits.format(Math.floor(model.distance / 10));
            this.pickupsNode.textContent = statDigits.format(model.scoring.pickups);
            this.comboNode.textContent = model.scoring.combo ? `×${statDigits.format(model.scoring.combo)}` : '—';
            this.comboTimer.value = Math.max(0, model.scoring.expires - model.tick);
        }
        const upcoming = model.status === 'running' && (!this.lessonStep || this.lessonActive)
            ? model.obstacles.filter(entry => !entry.scored && entry.x + entry.w >= RUNNER_CONFIG.playerX
                && entry.x - RUNNER_CONFIG.playerX < model.speed * 1.4)
            : [];
        const [obstacle] = upcoming;
        this.threat.hidden = !obstacle;
        if (obstacle) {
            const cue = runnerCue(upcoming, model.body);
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
        const stats = { 'حالت': this.playback ? 'بازپخش Ultimate' : 'Ultimate · محلی',
            'موج': statDigits.format(model.difficulty.level),
            'رکورد': statDigits.format(this.best), 'موانع ردشده': statDigits.format(model.passed),
            'زمان': `${statDigits.format(Math.floor(model.time))} ثانیه`, 'کاراکتر': arcadeCharacterLabel(this.avatar.slug),
            'امتیاز مسافت': Math.floor(model.distance / 10), 'امتیاز مهارت': model.scoring.bonus,
            'دانه‌های قهوه': model.scoring.pickups, 'بیشترین زنجیره': model.scoring.peak,
            'عبورهای نزدیک': model.scoring.nearMisses, 'جا‌خالی‌های دقیق': model.scoring.perfectDodges,
            'فرودهای دقیق': model.scoring.perfectLandings,
        };
        this.context.app.completeGame({
            title: this.playback ? (replayValid ? 'بازپخش تمام شد' : 'بازپخش ناسازگار است')
                : model.score > previousBest ? 'رکورد تازه!' : 'یک بار دیگر؟',
            subtitle: replayValid ? collisionGuide(model) : 'این بازپخش با نتیجهٔ شبیه‌سازی سازگار نیست.',
            score: replayValid ? model.score : undefined,
            won: false,
            practiceGoal: this.playback ? undefined : `این بار از ${statDigits.format(model.passed + 1)} مانع عبور کن.`,
            ranking: { status: 'practice' },
            replay: !this.playback ? this.replay?.payload() : null,
            stats,
        });
    }
    resize() {
        if (!this.context) return;
        this.environment.tier = this.context.renderer.quality?.quality ?? 'balanced';
        this.context.renderer.resizeSmooth();
        const { width, height } = this.context.renderer.logicalDimensions();
        this.width = width; this.height = height;
        const { scale, shift, ground, trackWidth } = runnerView(width, height);
        this.scale = scale;
        this.shift = shift;
        this.ground = ground;
        this.trackWidth = Math.round(Math.min(RUNNER_CONFIG.maxWidth, Math.max(RUNNER_CONFIG.minWidth, trackWidth)));
    }
    runnerFrameAt(alpha = 1) {
        const depth = (this.lastSlide ?? 0) * (1 - alpha) + (this.slideDepth ?? 0) * alpha;
        return runnerFrame(this.avatar, this.avatar.animator.sample(alpha), depth, this.environment.reducedMotion);
    }
    render(alpha) {
        if (!this.context) return;
        const ctx = this.context.renderer.beginFrame('#eee9dc', { direct: this.avatar.slug === 'helia' });
        const { width: w, height: h, scale: s, ground: ground } = this;
        const frame = this.model.snapshot(alpha); const distance = frame.distance;
        ctx.save();
        ctx.translate(this.shift, 0);
        const avatar = this.avatar, frameName = this.runnerFrameAt(alpha);
        if (this.caspian?.draw(ctx, this, frame, frameName)) {
            ctx.restore();
            finishRally(ctx,w,h,this.model.time,runnerNight(this.model.time)>.5,this.environment.reducedMotion,this.environment.tier);
            this.context.renderer.present();
            return;
        }
        const light = this.environment.draw(ctx, { width: w - this.shift, height: h, ground, scale: s, distance, time: this.model.time });
        runningFloor(ctx,this,frame,ground,w-this.shift,s);
        if (frame.gaps) drawUltimateTrack(ctx, frame, { ground, height: h, width: w - this.shift, scale: s, night: light.night });
        this.environment.drawObstacles(ctx, frame.obstacles, { ground, scale: s, time: this.model.time, night: light.night });
        this.drawClockworks(ctx, frame.obstacles);
        const onPlatform = frame.platforms?.find(platform => platform.anchor === this.model.body.surface);
        const surface = ground - (onPlatform?.y ?? 0) * s;
        const gapBelow = frame.gaps?.some(gap => RUNNER_CONFIG.playerX >= gap.x && RUNNER_CONFIG.playerX < gap.x + gap.w);
        this.environment.drawDust(ctx, { x: RUNNER_CONFIG.playerX * s, ground: surface, scale: s, time: this.model.time,
            sliding: this.model.duck, running: this.model.status === 'running' && (this.model.grounded ?? this.model.y === 0) });
        const sprite = avatar.atlas.frames[frameName];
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
            const contact = avatar.slug === 'helia' ? runnerContact(frameName, this.model.grounded) : 0;
            stepLight(ctx,this.model,this.environment,x,surface,spriteSize,this.model.grounded && (!gapBelow || onPlatform));
            runnerPatch(ctx, avatar, frameName, x, surface, spriteSize, this.model.grounded && (!gapBelow || onPlatform));
            ctx.save(); ctx.translate(x, y + contact * spriteSize);
            if (light.night) subjectLight(ctx, 0, -spriteSize * .45, spriteSize * .6, '#ffeac454');
            ctx.imageSmoothingEnabled = avatar.atlas.render?.smoothSampling !== false;
            ctx.imageSmoothingQuality = 'high';
            drawClassicRunner(ctx, avatar, sprite, frameName,
                -spriteSize * (avatar.atlas.pivot?.x ?? .5), -spriteSize * (avatar.atlas.pivot?.y ?? .965), spriteSize, spriteSize, this.terminalExpression ?? avatar.state, this.environment.reducedMotion);
            ctx.restore();
        }
        ctx.restore();
        finishRally(ctx,w,h,this.model.time,light.night>.5,this.environment.reducedMotion,this.environment.tier);
        this.context.renderer.present();
    }
    drawClockworks(ctx, obstacles) {
        const s = this.scale;
        for (const { attacker, x, y, w, h, response } of obstacles) {
            if (!attacker || x * s + this.shift > this.width || (x + w) * s + this.shift < 0) continue;
            ctx.save();
            ctx.translate((x + w*.5)*s, this.ground - y*s);
            ctx.scale(s,s);
            ctx.fillStyle = '#20142688';
            ctx.beginPath();
            ctx.ellipse(0,y,w*.64,3,0,0,Math.PI*2);
            ctx.fill();
            const brass = ctx.createLinearGradient(-w/2,0,w/2,0);
            for (const [f,tint] of [[0,'#70321f'],[.2,'#f7bf68'],[.35,'#ffedb9'],[.7,'#bd7032'],[1,'#813f22']]) brass.addColorStop(f,tint);
            ctx.lineWidth = 2;
            ctx.fillStyle = '#702d29';
            ctx.strokeStyle = brass;
            ctx.beginPath();
            ctx.roundRect(1-w*.5,1-h,w-2,h-2,6);
            ctx.fill();
            ctx.stroke();
            const r = Math.min(w*.41,h*.36);
            ctx.translate(0,-h*.5);
            ctx.fillStyle = '#122e34';
            ctx.beginPath();
            ctx.arc(0,0,r,0,Math.PI*2);
            ctx.fill();
            ctx.stroke();
            ctx.save();
            if (!this.environment.reducedMotion) ctx.rotate(-x/r);
            ctx.fillStyle = brass;
            for(let tooth=0;tooth<12;tooth++){
                ctx.rotate(Math.PI/6);
                ctx.fillRect(-1.5,r*.77,3,r*.22);
            }
            ctx.restore();
            const d = response === 'duck' ? 1 : -1;
            ctx.strokeStyle = '#fff2bd';
            ctx.lineJoin = ctx.lineCap = 'round';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(-r*.45,0);
            ctx.lineTo(0,d*r*.45);
            ctx.lineTo(r*.45,0);
            ctx.moveTo(0,d*r*.4);
            ctx.lineTo(0,-d*r*.42);
            ctx.stroke();
            ctx.restore();
        }
    }
    pause() { this.gesture?.clear(); }
    resume() {}
    applySettings() {
        if (this.environment && this.context) this.environment.reducedMotion = this.context.settings.resolvedReducedMotion();
    }
    async exit() {}
    dispose() { this.caspian?.dispose(); this.gesture?.dispose(); this.disposed = true; this.hud?.remove(); this.ready?.remove(); this.lessonPanel?.remove(); this.environment?.dispose(); this.environment = null; this.hud = null; this.context = null; this.avatar = null; }
}
