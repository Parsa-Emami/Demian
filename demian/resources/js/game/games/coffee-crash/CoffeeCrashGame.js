import { bindPlayerPortrait, portraitCue, renderPlayerPortrait } from '../../../ui/PlayerPortrait.js';
import { coffeeScoreStage, COFFEE_SCORE_ATTACK, weeklyIndex, WEEKLY_VERSIONS } from '../../content/WeeklyContent.js';
import BaseGame from '../../contracts/BaseGame.js';
import { preloadFbxCafeArt } from '../../rendering2d/FbxCafeAssets.js';
import CafeCueAudio from '../../shared/cafe/CafeCueAudio.js';
import CoffeeCrashRenderer from './CoffeeCrashRenderer.js';
import CoffeeCrashModel from './CoffeeCrashModel.js';
import CoffeeCrashStore from './CoffeeCrashStore.js';
import CoffeeCrashUi from './CoffeeCrashUi.js';
import { adjacent } from './CoffeeCrashModel.js';
import { digits, LEVELS, weeklyCoffeeLevels } from './CoffeeCrashData.js';

export default class CoffeeCrashGame extends BaseGame {
    constructor() {
        super();
        this.supportsInPlaceRestart = true;
        this.contentWeek = weeklyIndex();
        this.levels = weeklyCoffeeLevels(this.contentWeek);
        this.store = new CoffeeCrashStore(undefined, { week: this.contentWeek, levels: this.levels });
        this.model = new CoffeeCrashModel(1, this.levels);
        this.audio = new CafeCueAudio({ match: [430, 650, .12, .06, 'sine'], cascade: [560, 920, .18, .065, 'triangle'],
            miss: [250, 190, .1, .035, 'sine'], win: [520, 1040, .32, .08, 'triangle'] });
        this.frames = [];
        this.wait = 0;
        this.rankRun = null;
        this.rankActions = [];
        this.rankSeconds = 0;
        this.startNonce = 0;
        this.startingRanked = false;
    }
    preload() {
        // Decorative FBX art may take up to 12 seconds to decode on a weak
        // connection. The renderer has a fallback: don't block the first
        // playable move waiting on the preview.
        void preloadFbxCafeArt();
    }
    async enter(context) {
        this.context = context;
        this.renderer = new CoffeeCrashRenderer(context);
        this.ui = new CoffeeCrashUi(context.root, {
            select: index => this.select(index), swap: (a, b) => this.swap(a, b),
            action: action => this.action(action), dialog: action => this.dialogAction(action),
        }, this.levels);
    }
    canReuseForRestart() {
        // A new weekly puzzle epoch requires new level definitions and store.
        return this.contentWeek === weeklyIndex();
    }
    startSession() {
        bindPlayerPortrait(this.ui.hud, this.context.services.characterVisuals.activeSlug);
        this.startNonce++;
        this.rankRun = null;
        this.rankActions = [];
        this.rankSeconds = 0;
        this.startingRanked = false;
        this.frames = [];
        this.wait = 0;
        this.finished = false;
        this.ui.block(false);
        this.ui.select(null);
        this.model.levels = this.levels;
        this.model.reset(this.store.unlocked);
        this.redraw();
        this.openDialog('entry');
    }
    get acceptingInput() {
        return this.context.app.sessionState === 'playing' && !this.ui.dialog.open && !this.ui.blocked && this.model.status === 'playing';
    }
    openDialog(view) {
        this.context.input.setContext('MENU');
        this.audio.stop();
        this.ui.show(view, this.store, this.model.level.id);
    }
    closeDialog() {
        this.ui.close();
        this.context.input.setContext(this.context.app.sessionState === 'playing' ? 'COFFEE_CRASH' : 'PAUSE');
    }
    dialogAction(action) {
        const view = this.ui.view;
        if (!view) return;
        const entry = view === 'entry';
        // Ignore fabricated/stale UI actions. A dialog may only begin a
        // round through an explicit visible start or skip-guide control.
        if (entry && !['start', 'skip', 'close'].includes(action)) return;
        if (!entry && action !== 'start') return;
        const level = this.ui.level;
        this.closeDialog();
        if (entry && action === 'close') { void this.context.app.exitGame().catch(() => undefined); return; }
        if (!entry) return;
        if (action === 'skip') this.store.hideGuide();
        this.audio.unlock();
        void this.beginRound(level);
    }
    async beginRound(level) {
        const nonce = ++this.startNonce;
        this.startingRanked = true;
        this.ui.block(true);
        const leaderboard = this.context?.services?.leaderboards;
        // Even if the API adapter throws rather than returning a practice
        // response, the puzzle must unblock. Never accept a malformed run
        // or an untrusted seed as an authoritative ranked attempt.
        let run = { mode: 'practice' };
        try {
            if (level === 1 && leaderboard) {
                const offered = await leaderboard.startTurnRun('coffee-crash');
                if (offered?.mode === 'ranked'
                    && offered.game_id === 'coffee-crash'
                    && (offered.rules_version === 'coffee-crash-replay-v1'
                        || ([WEEKLY_VERSIONS['coffee-crash'], COFFEE_SCORE_ATTACK.version].includes(offered.rules_version)
                            && offered.content_week === this.contentWeek && offered.seed === this.levels[0].seed))
                    && Number.isSafeInteger(offered.seed)
                    && offered.seed >= 1 && offered.seed <= 0xffffffff
                    && /^[0-9a-f-]{36}$/i.test(String(offered.run_id ?? ''))) {
                    run = offered;
                }
            }
        } catch {
            // Gameplay falls back to practice. No client score is sent.
        }
        if (!this.context || nonce !== this.startNonce) return;
        this.rankRun = run;
        this.rankActions = [];
        this.rankSeconds = 0;
        const scoreAttack = run.rules_version === COFFEE_SCORE_ATTACK.version;
        this.model.levels = scoreAttack ? [coffeeScoreStage(run.content_week)]
            : run.rules_version === 'coffee-crash-replay-v1' ? LEVELS : this.levels;
        this.model.reset(level);
        if (run.mode === 'ranked') {
            // Use the server-issued seed with the SAME model generator; the
            // PHP verifier replays each swap from this initial board.
            this.model.rng = run.seed;
            this.model.generate();
            this.context.app.shell.toast(scoreAttack
                ? `در ${digits.format(this.model.level.moves)} حرکت امتیاز بگیر. بهترین رکورد تأییدشدهٔ هفته ثبت می‌شود.`
                : 'این مرحله با بازپخش سروری امتیازدهی می‌شود.', 'info');
        }
        this.startingRanked = false;
        this.ui.block(false);
        this.redraw();
        this.ui.focus(0);
    }

    recordRankAction(kind, data = {}) {
        if (this.rankRun?.mode !== 'ranked') return;
        const last = this.rankActions.at(-1)?.tick ?? -1;
        const tick = Math.max(Math.floor(this.rankSeconds * 60), last + 1);
        if (this.rankActions.length >= 40 || tick >= 18000) {
            this.rankRun = { mode: 'practice' };
            return;
        }
        this.rankActions.push({ tick, kind, ...data });
    }

    showGuide() { this.openDialog('help'); }
    select(index) {
        if (!this.acceptingInput) return;
        this.audio.unlock();
        const selected = this.ui.selected;
        if (selected === index) { this.ui.select(null); return; }
        if (selected !== null && adjacent(selected, index)) this.swap(selected, index);
        else this.ui.select(index);
    }
    swap(a, b) {
        if (!this.acceptingInput || !adjacent(a, b)) return;
        this.audio.unlock();
        const result = this.model.swap(a, b);
        if (result.accepted) this.recordRankAction('swap', { a, b });
        this.ui.select(null);
        if (!result.frames.length) return;
        this.frames = result.frames;
        this.wait = 0;
        this.ui.block(true);
        this.ui.say(result.accepted ? 'سفارش در حال آماده شدن…' : 'این جابه‌جایی ترکیبی نمی‌سازد؛ حرکتی کم نشد.');
        if (!result.accepted) {
            this.audio.play('miss');
            this.context.eventBus.emit('feedback:cue', { gameId: 'coffee-crash', kind: 'miss' });
        }
    }
    action(action) {
        if (!this.acceptingInput) return;
        if (action === 'help') this.openDialog('help');
        if (action === 'hint') this.ui.hint(this.model.findMove());
        if (action === 'undo' && this.model.undo()) {
            this.recordRankAction('undo');
            this.ui.select(null);
            this.redraw();
            this.ui.say('حرکت قبل برگشت. بازگشت این مرحله استفاده شد.');
        }
    }
    redraw() { this.ui.draw(this.model.frame('settled'), this.model, this.store); }
    fixedUpdate(dt) {
        if (this.startingRanked) return;
        if (this.context.app.sessionState !== 'playing' || this.ui.dialog.open || !this.ui.blocked) return;
        this.wait -= Math.max(0, dt);
        if (this.wait > 0) return;
        const frame = this.frames.shift();
        if (frame) {
            this.ui.draw(frame, this.model, this.store);
            this.wait = this.ui.motionReduced ? .015 : frame.kind === 'clear' ? .2 : frame.kind === 'swap' ? .18 : .22;
            if (frame.kind === 'clear') {
                portraitCue(this.ui.hud, frame.chain > 1 ? 1 : -1);
                this.audio.play(frame.chain > 1 ? 'cascade' : 'match');
                this.context.eventBus.emit('feedback:cue', { gameId: 'coffee-crash', kind: frame.chain > 1 ? 'cascade' : 'match' });
            }
            if (frame.kind === 'shuffle') this.ui.say('صفحه برای ادامهٔ سفارش بازچینی شد؛ حرکتی کم نشد.');
            if (frame.kind === 'settled') this.wait = 0;
            return;
        }
        this.ui.block(false);
        this.redraw();
        if (this.model.status !== 'playing') this.finish();
        else if (this.ui.nodes.feedback.textContent === 'سفارش در حال آماده شدن…') this.ui.say('ترکیب بعدی را پیدا کن.');
    }
    update(dt) {
        if (this.rankRun?.mode === 'ranked' && !this.startingRanked
            && this.context?.app?.sessionState === 'playing'
            && !this.ui.dialog.open && this.model.status === 'playing') {
            this.rankSeconds += Math.max(0, dt);
        }
    }
    render(_alpha, dt) {
        this.renderer.render(dt);
        renderPlayerPortrait(this.ui.hud, dt, this.ui.motionReduced);
    }
    resize() { this.renderer?.resize(); }
    applySettings(settings) {
        this.audio.setEnabled(settings.soundEnabled);
        if (this.ui) this.ui.motionReduced = this.context.root.dataset.motion === 'reduced';
    }
    pause() { this.audio.stop(); this.ui?.pause(); }
    resume() { this.ui?.resume(); }
    finish() {
        if (this.finished) return;
        this.finished = true;
        const scoreAttack = this.model.level.scoreAttack === true;
        if (!scoreAttack && this.rankRun?.rules_version !== 'coffee-crash-replay-v1') this.store.record(this.model);
        const won = this.model.status === 'won';
        if (won) this.audio.play('win');
        this.context.app.completeGame({
            title: scoreAttack ? 'رقابت هفتگی تمام شد' : won ? 'سفارش آماده است!' : 'این نوبت تمام شد',
            subtitle: scoreAttack ? 'بهترین امتیاز تأییدشدهٔ تو در جدول این هفته می‌ماند.' : won ? `${'★'.repeat(this.model.stars)} · مرحلهٔ ${digits.format(this.model.level.id)} کامل شد.` : 'دوباره امتحان کن؛ دنبال ترکیب‌های چهارتایی و پنج‌تایی بگرد.',
            won, score: digits.format(this.model.score),
            deviceRecord: scoreAttack ? undefined : { score: this.model.score, stage: this.model.level.id },
            ranking: this.rankRun?.mode === 'ranked'
                ? this.context.services.leaderboards.finishTurnRun(this.rankRun,
                    this.rankActions, (this.rankActions.at(-1)?.tick ?? 0) + 1)
                : { status: 'practice' },
            stats: scoreAttack
                ? { 'حرکت انجام‌شده': digits.format(this.model.level.moves - this.model.moves),
                    'بیشترین آبشار': digits.format(this.model.bestChain) }
                : { 'مرحله': digits.format(this.model.level.id), 'حرکت باقی‌مانده': digits.format(this.model.moves),
                'بیشترین آبشار': digits.format(this.model.bestChain), 'ستاره': digits.format(this.model.stars) },
        });
    }
    dispose() { this.startNonce++; this.rankRun = null; this.rankActions = []; this.frames = []; this.ui?.dispose(); this.renderer?.dispose(); this.audio.dispose(); }
}
