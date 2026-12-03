import BaseGame from '../../contracts/BaseGame.js';
import CanvasCharacterAvatar from '../../characters/CanvasCharacterAvatar.js';
import CafeCueAudio from '../../shared/cafe/CafeCueAudio.js';
import UiFrameBudget from '../../performance/UiFrameBudget.js';
import CombatSimulation, { combatDifficulty } from '../../combat/CombatSimulation.js';
import { combatInput, COMBAT_TICK_RATE } from '../../combat/CombatRules.js';
import { parseCombatReplay, recomputeCombatResult, recordCombatInput, replayCombatInputs } from '../../combat/CombatReplay.js';
import { BOSS_ARENA_ART } from '../../combat/CombatPreview.js';
import CombatReferenceAnimation, { loadCombatReference } from '../../combat/CombatReferenceAnimation.js';
import BossArenaHud from './BossArenaHud.js';
import BossArenaRenderer from './BossArenaRenderer.js';

const CUES = Object.freeze({
    telegraph: [445, 330, .13, .08, 'triangle'],
    swing: [310, 165, .11, .065, 'triangle'],
    'boss-hit': [195, 91, .13, .115, 'triangle'],
    'player-hit': [122, 64, .21, .11, 'triangle'],
    'perfect-parry': [820, 1530, .22, .09, 'sine'],
    parry: [560, 1030, .16, .08, 'triangle'],
    block: [355, 270, .10, .09, 'triangle'],
    'guard-break': [270, 95, .19, .10, 'triangle'],
    stagger: [320, 185, .2, .08, 'triangle'],
    phase: [490, 820, .34, .075, 'sine'],
    dodge: [160, 280, .08, .045, 'sine'],
    'charge-ready': [520, 670, .14, .065, 'triangle'],
    charged: [270, 125, .17, .095, 'triangle'],
    ultimate: [412, 104, .28, .10, 'triangle'],
    win: [524, 1047, .45, .09, 'sine'],
    loss: [220, 110, .40, .07, 'sine'],
});

async function loadImage(path) {
    const source = new Image();
    source.src = new URL(path, document.baseURI).href;
    await source.decode();
    return source;
}

async function loadAtlas() {
    const response = await fetch(new URL(BOSS_ARENA_ART.atlas, document.baseURI));
    if (!response.ok) throw new Error('Clockwork Guardian atlas is unavailable');
    return response.json();
}

function seedForRound(candidate) {
    return Number.isInteger(candidate) && candidate >= 0 && candidate <= 0xffffffff
        ? candidate : globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
}

export default class BossArenaGame extends BaseGame {
    constructor() {
        super();
        this.supportsInPlaceRestart = true;
        this.audio = new CafeCueAudio(CUES);
        this.uiBudget = new UiFrameBudget({ refreshHz: 15 });
        this.abort = new AbortController();
        this.generation = 0;
    }

    async loadAvatar(slug, visuals = this.context.services.characterVisuals) {
        const { image, atlas } = await visuals.loadPack(slug, 'lite');
        return new CanvasCharacterAvatar({ slug, image, atlas, player: true });
    }

    async loadFighter(slug) {
        const visuals = this.context.services.characterVisuals;
        const current = slug === this.avatar.slug;
        const [avatar, reference] = await Promise.all([
            current ? this.avatar : this.loadAvatar(slug),
            current && this.referenceAnimation ? this.referenceAnimation.pack
                : loadCombatReference(slug, visuals.runtimeVariant({ player: true, slug }), this.abort.signal),
        ]);
        return { avatar, animation: reference ? new CombatReferenceAnimation(reference) : null };
    }

    async preload(context) {
        const visuals = context.services.characterVisuals;
        const [background, atlas, sprites, avatar] = await Promise.all([
            loadImage(BOSS_ARENA_ART.background), loadAtlas(), loadImage(BOSS_ARENA_ART.sprites),
            this.loadAvatar(visuals.activeSlug, visuals),
        ]);
        if (atlas.atlasSize[0] !== sprites.naturalWidth || atlas.atlasSize[1] !== sprites.naturalHeight) {
            throw new Error('Clockwork Guardian atlas and image have different revisions');
        }
        this.avatar = avatar;
        this.art = { background, atlas, sprites };
    }

    enter(context, params) {
        this.context = context;
        this.fromWorld = params.source === 'combat-entrance';
        this.renderer = new BossArenaRenderer(context.renderer, this.art);
        this.difficulty = 'standard';
        this.hud = new BossArenaHud(context.root.querySelector('[data-game-hud-host]'), {
            characters: context.app.menuCharacterRoster.characters,
            slug: this.avatar.slug,
            difficulty: this.difficulty,
            onStart: (slug, difficulty) => { void this.begin(slug, difficulty); },
            fromWorld: this.fromWorld,
        });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) this.audio.stop();
        }, { signal: this.abort.signal });
    }

    async startSession(params = {}) {
        this.generation++;
        this.renderer.reset();
        this.uiBudget.reset();
        this.running = false;
        this.pending = false;
        this.roundSeed = params.seed;
        this.frames = [];
        this.replay = null;
        this.playback = null;
        this.model = new CombatSimulation({ seed: 0, difficulty: this.difficulty });
        this.referenceAnimation?.reset();
        this.syncAvatar(0);
        this.hud.showEntry();
        if (!params.replay) return;

        const slug = params.replay.character;
        if (!this.context.services.characterVisuals.rosterSlugs().includes(slug)) {
            throw new Error('Unknown combat replay character');
        }
        const data = parseCombatReplay(params.replay);
        recomputeCombatResult(data);
        const generation = this.generation;
        const { avatar, animation } = await this.loadFighter(slug);
        if (generation !== this.generation) return;
        this.avatar = avatar;
        this.referenceAnimation = animation;
        this.replay = { ...data, character: slug };
        this.playback = replayCombatInputs(this.replay);
        this.startRound(data.seed, data.difficulty);
    }

    async begin(slug, choice) {
        if (this.running || this.pending || this.context.app.sessionState !== 'playing') return;
        this.audio.unlock();
        const generation = this.generation;
        this.pending = true;
        this.hud.loading(true);
        let error = '';
        try {
            const { avatar, animation } = await this.loadFighter(slug);
            if (generation !== this.generation || this.context.app.sessionState !== 'playing') return;
            this.avatar = avatar;
            this.referenceAnimation = animation;
            this.startRound(seedForRound(this.roundSeed), combatDifficulty(choice));
        } catch {
            error = 'تصویر کاراکتر آماده نشد. دوباره تلاش کن یا کاراکتر دیگری را انتخاب کن.';
        } finally {
            if (generation === this.generation) {
                this.pending = false;
                this.hud.loading(false, error);
            }
        }
    }

    startRound(seed, difficulty) {
        this.difficulty = difficulty;
        this.model = new CombatSimulation({ seed, difficulty, version: this.replay?.version });
        this.renderer.reset();
        this.referenceAnimation?.reset();
        this.syncAvatar(0);
        this.running = true;
        this.context.input.onBlur();
        this.hud.showBattle(this.avatar.slug, Boolean(this.replay));
        this.hud.update(this.model, this.replay);
    }

    syncAvatar(dt, events = [], command = 0) {
        if (this.referenceAnimation) {
            this.referenceAnimation.sync(this.model, events, command);
            return;
        }
        const { player: p, tick, status } = this.model;
        let motionState;
        if (status === 'win') motionState = 'celebrate';
        else if (p.y === 0 && tick < p.dodgeUntil) motionState = 'dodge';
        else if (p.y === 0 && tick < p.landingUntil) motionState = 'land';
        else if (p.y === 0 && (p.attack || p.charge || p.guard || tick < p.hurtUntil || status !== 'playing')) motionState = 'idle';
        this.avatar.sync({
            position: { x: p.x / 44, z: 0 }, forward: { x: p.facing, z: 0 },
            speed: p.speed * 1.15, grounded: p.y === 0, jumpVelocity: p.vy / 2.5,
            jumpForce: 6.4, motionState,
        }, dt);
    }

    fixedUpdate(dt, input) {
        if (!this.running) return;
        const command = this.playback ? this.playback.next().value : combatInput(input);
        if (!this.playback) recordCombatInput(this.frames, command);
        const events = this.model.step(command);
        this.syncAvatar(dt, events, command);
        this.renderer.addEvents(events, this.reducedMotion);
        if (!this.replay) {
            for (const { type, move } of events) {
                this.audio.play(type === 'swing' && (move === 'charged' || move === 'ultimate') ? move : type);
            }
        }
        if (events.length || this.uiBudget.shouldRefresh(1 / COMBAT_TICK_RATE)) this.hud.update(this.model, this.replay);

        if (this.model.status !== 'playing') {
            this.running = false;
            this.render(1);
            this.complete();
        }
    }

    complete() {
        const result = this.model.result();
        const won = result.status === 'win';
        const replay = this.replay ?? {
            version: this.model.version, seed: this.model.seed, difficulty: this.model.difficultyId,
            ticks: result.tick, runs: this.frames, character: this.avatar.slug,
        };
        this.context.app.completeGame({
            title: won ? 'نگهبان کوکی از کار افتاد' : result.status === 'timeout' ? 'زمان تمرین تمام شد' : 'نگهبان میدان را حفظ کرد',
            subtitle: 'نتیجهٔ تمرینی',
            won, failed: !won, score: result.score, replay, returnToWorld: this.fromWorld, practiceOnly: true,
            stats: {
                'درجه': result.rating, 'زمان (ثانیه)': result.seconds, 'مرحله': result.phase,
                'جان باقی‌مانده': result.playerHp, 'دفع دقیق': result.perfectParries,
                'جاخالی موفق': result.dodges, 'زنجیرهٔ ضربه': result.maxCombo,
            },
        });
    }

    applySettings(settings) {
        this.reducedMotion = this.context.settings.resolvedReducedMotion();
        this.audio.setEnabled(settings.soundEnabled);
    }

    resize() { this.renderer?.resize(); }

    render(alpha) {
        if (this.renderer && this.model) {
            this.renderer.render(this.model, this.avatar, alpha, this.reducedMotion, this.referenceAnimation);
        }
    }

    pause() { this.audio.stop(); }

    dispose() {
        this.generation++;
        this.abort.abort();
        this.hud?.dispose();
        this.audio.dispose();
        this.renderer = null;
        this.avatar = null;
        this.referenceAnimation = null;
        this.art = null;
    }
}
