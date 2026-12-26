import { LanternTrial, Trial } from './LanternTrial.js';
import { renderTrial, syncTrial, trials, techniques } from './LanternPresentation.js';
import { followsClassicMotion } from '../../characters/motion/HeliaWorldMotion.js';
import { hasClassicSubject } from '../../characters/ClassicSubject.js';
import { heliaContact } from '../../characters/motion/HeliaContactAudio.js';
import { openingArenaArt } from '../../performance/GameAssetWarmup.js';
import { HELIA_CLASSIC_PRESENTATION, HELIA_PRESENTATION } from '../../characters/HeliaStarlight.js';
import BaseGame from '../../contracts/BaseGame.js';
import CanvasCharacterAvatar from '../../characters/CanvasCharacterAvatar.js';
import UiFrameBudget from '../../performance/UiFrameBudget.js';
import CombatSimulation, { combatDifficulty } from '../../combat/CombatSimulation.js';
import { combatInput, COMBAT_TICK_RATE, INPUT, PLAYER } from '../../combat/CombatRules.js';
import { parseCombatReplay, recomputeCombatResult, recordCombatInput, replayCombatInputs } from '../../combat/CombatReplay.js';
import { BOSS_ARENA_ART, BOSS_ARENA_ID } from '../../combat/CombatPreview.js';
import CombatReferenceAnimation, { loadClassicCombatReference, loadCombatReference } from '../../combat/CombatReferenceAnimation.js';
import { BOSS_ARENA_BOSSES, BOSS_ARENA_MODES, BossArenaObjectives } from './BossArenaModes.js';
import BossArenaHud from './BossArenaHud.js';
import BossArenaRenderer from './BossArenaRenderer.js';
import GuardianAudio from './GuardianAudio.js';
import { GUARDIAN_OUTRO_TICKS } from './GuardianPresentation.js';
import { combatFallbackClip, combatFallbackPose, heliaArenaPose, sampleCombatFallback } from '../../combat/CombatFallbackAnimation.js';
import CombatAirMotion from '../../combat/CombatAirMotion.js';
import ArenaLightTouches from '../../quality/ArenaLightTouches.js';

async function loadImage(path) {
    const source = new Image();
    source.src = new URL(path, document.baseURI).href;
    await source.decode();
    return source;
}

async function loadAtlas(path) {
    const response = await fetch(new URL(path, document.baseURI));
    if (!response.ok) throw new Error('Clockwork Guardian atlas is unavailable');
    return response.json();
}

async function loadGuardian(atlasPath, spritePath, direction) {
    const [atlas, sprites] = await Promise.all([loadAtlas(atlasPath), loadImage(spritePath)]);
    if (atlas.direction !== direction || atlas.atlasSize[0] !== sprites.naturalWidth
        || atlas.atlasSize[1] !== sprites.naturalHeight) {
        throw new Error('Clockwork Guardian atlas and image have different revisions');
    }
    return { atlas, sprites };
}

function seedForRound(candidate) {
    return Number.isInteger(candidate) && candidate >= 0 && candidate <= 0xffffffff
        ? candidate : globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
}

export default class BossArenaGame extends BaseGame {
    constructor() {
        super();
        this.supportsInPlaceRestart = true;
        this.audio = new GuardianAudio();
        this.uiBudget = new UiFrameBudget({ refreshHz: 15 });
        this.abort = new AbortController();
        this.generation = 0;
        this.airMotion = new CombatAirMotion();
        this.travelGait = 'walk';
        this.gaitTicks = 0;
    }

    async loadAvatar(slug, visuals = this.context.services.characterVisuals) {
        const floor = (hasClassicSubject(slug) || slug === 'mojtaba') ? 'runtime' : 'lite';
        const detail = hasClassicSubject(slug) && visuals.openingVariant?.(slug) === 'detail';
        const { image, atlas } = await visuals.loadPack(slug, detail ? 'detail' : floor);
        const arena = followsClassicMotion(atlas) && atlas.arenaAnimations;
        const fighter = arena ? {
            ...atlas,
            animations: { ...atlas.animations, ...arena },
            get contours() { return atlas.contours; },
        } : atlas;
        return new CanvasCharacterAvatar({ slug, image, atlas: fighter, player: true, sideView: Boolean(arena) });
    }

    async loadFighter(slug) {
        const visuals = this.context.services.characterVisuals;
        const current = slug === this.avatar.slug;
        if (!current && hasClassicSubject(slug)) return this.openingFighter(visuals, null, slug);
        const [avatar, reference] = await Promise.all([
            current ? this.avatar : this.loadAvatar(slug),
            current && this.referenceAnimation ? this.referenceAnimation.pack
                : loadCombatReference(slug, visuals.runtimeVariant({ player: true, slug }), this.abort.signal),
        ]);
        return { avatar, animation: reference ? new CombatReferenceAnimation(reference) : null };
    }

    async openingFighter(visuals, openingArt, slug = visuals.activeSlug) {
        const { signal } = this.abort;
        const art = openingArt ?? openingArenaArt(BOSS_ARENA_ID, slug, signal);
        if (!art) return { avatar: await this.loadAvatar(slug, visuals), animation: null };
        const profile = visuals.runtimeVariant({ player: true, slug });
        const pack = await loadClassicCombatReference(slug, profile, signal, art);
        signal.throwIfAborted();
        const animation = pack ? new CombatReferenceAnimation(pack) : null;
        const contours = pack?.classicContours;
        if (!contours) return { avatar: await this.loadAvatar(slug, visuals), animation };
        const imageRevision = Array.from(atob(contours.integrity.slice(7)),
            c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
        const meta = { slug, variant: pack.profile, imageRevision,
            classicRevision: HELIA_CLASSIC_PRESENTATION, presentationRevision: HELIA_PRESENTATION };
        const avatar = { slug, atlas: { meta, contours }, texture: { image: contours.turnaround } };
        return { avatar, animation };
    }

    async preload(context, openingArt) {
        const visuals = context.services.characterVisuals;
        const [background, left, right, fighter] = await Promise.all([
            loadImage(BOSS_ARENA_ART.background),
            loadGuardian(BOSS_ARENA_ART.atlas, BOSS_ARENA_ART.sprites, 'left'),
            loadGuardian(BOSS_ARENA_ART.rightAtlas, BOSS_ARENA_ART.rightSprites, 'right'),
            this.openingFighter(visuals, openingArt),
        ]);
        this.abort.signal.throwIfAborted();
        this.avatar = fighter.avatar;
        this.referenceAnimation = fighter.animation;
        this.art = { background, left, right };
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
            onStart: choices => { void this.begin(choices); },
            fromWorld: this.fromWorld,
        });
        this.unmountStick = context.input.mountContextStick('BOSS_ARENA', this.hud.stickZone);
        document.addEventListener('visibilitychange', () => {
            this.audio.setHidden(document.hidden);
        }, { signal: this.abort.signal });
        this.audio.setHidden(document.hidden);
    }

    async startSession(params = {}) {
        this.detachLightTrace();
        this.generation++;
        this.renderer.reset();
        this.uiBudget.reset();
        this.audio.setGame(null, { paused: true });
        this.running = false;
        this.outro = null;
        this.pending = false;
        this.objectives = new BossArenaObjectives('practice');
        this.trial = this.trialActors = null;
        this.roundSeed = params.seed;
        this.frames = [];
        this.replay = null;
        this.playback = null;
        this.model = new CombatSimulation({ seed: 0, difficulty: this.difficulty });
        this.referenceAnimation?.reset();
        this.airMotion.reset();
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

    async loadCourt() {
        if (this.art.court && this.art.rooms) return;
        const [court, rooms] = await Promise.all([loadImage(BOSS_ARENA_ART.court), loadImage(BOSS_ARENA_ART.rooms)]);
        this.abort.signal.throwIfAborted();
        if (court.naturalWidth !== 2592 || court.naturalHeight !== 2916 || rooms.naturalWidth !== 1536 || rooms.naturalHeight !== 1024) {
            throw Error('Invalid Lantern Court art');
        }
        Object.assign(this.art, { court, rooms });
    }

    async begin({ slug, choice, mode, bossId }) {
        if (!this.context.services.characterVisuals.rosterSlugs().includes(slug)) return;
        const trial = trials.find(item => item.id === mode);
        const style = techniques.findIndex((_, index) => bossId === 'style-' + index);
        if (trial?.index === Trial.Arena ? style < 0 : !BOSS_ARENA_BOSSES.some(boss => boss.id === bossId)) return;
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
            if (trial) {
                if (trial.index !== Trial.Arena || style !== 1) await this.loadCourt();
                const partner = trial.index === Trial.Echo ? await this.loadFighter(slug === 'helia' ? 'hannaneh' : 'helia') : null;
                if (generation !== this.generation || this.context.app.sessionState !== 'playing') return;
                if (!animation?.pack.classicContours || (partner && !partner.animation?.pack.classicContours)) throw Error('Classic combat art required');
                const state = new LanternTrial();
                state.start(trial.index, Number(slug === 'hannaneh'), choice === 'story' ? 0 : choice === 'expert' ? 2 : 1,
                    seedForRound(this.roundSeed), Math.max(0, style));
                if (this.resumePoint?.key === [mode,slug,choice].join('/')) {
                    state.round = this.resumePoint.room;
                    state.room();
                } else this.resumePoint = null;
                this.trialKey = [mode,slug,choice].join('/');
                this.trial = state;
                this.trialActors = [animation, partner?.animation];
                for (const actor of this.trialActors) actor?.reset();
                syncTrial(animation, state);
                this.hud.showBattle(slug, false);
                this.hud.updateTrial(state);
                this.context.input.onBlur();
                this.running = true;
                this.audio.start(false);
                return;
            }
            this.resumePoint = null;
            this.objectives = new BossArenaObjectives(mode);
            const difficulty = this.objectives.mode === 'tutorial' ? 'story' : combatDifficulty(choice);
            this.startRound(seedForRound(this.roundSeed), difficulty);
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
        this.model = new CombatSimulation({ seed, difficulty, character: this.avatar.slug, version: this.replay?.version });
        this.renderer.reset();
        this.referenceAnimation?.reset();
        this.airMotion.reset();
        this.syncAvatar(0);
        this.running = true;
        this.audio.start(Boolean(this.replay));
        this.context.input.onBlur();
        const qa = this.context.app?.gameplayQuality;
        if (qa && !this.replay) {
            this.lightTrace = qa.arenaLight ??= new ArenaLightTouches(qa.clock);
            this.lightTrace.reset();
            this.context.input.arenaLight = this.lightTrace;
        }
        this.hud.showBattle(this.avatar.slug, Boolean(this.replay));
        this.hud.update(this.model, this.replay, this.objectives);
    }

    syncAvatar(dt, events = [], command = 0) {
        if (this.referenceAnimation) {
            this.referenceAnimation.sync(this.model, events, command);
            return;
        }
        const { player: p } = this.model;
        this.air = this.airMotion.sync(this.model, events, command);
        const unified = Boolean(this.avatar.atlas.arenaAnimations);
        const pose = unified ? heliaArenaPose(this.model, this.air) : combatFallbackPose(this.model);
        const travelling = unified && dt > 0 && !pose && !this.air && p.speed >= PLAYER.speed;
        if (!travelling) {
            this.travelGait = 'walk';
            this.gaitTicks = 0;
        }
        const gait = travelling ? this.travelGait : undefined;
        this.avatar.sync({
            position: { x: p.x / 44, z: 0 }, forward: { x: p.attack?.direction ?? this.air?.facing ?? p.facing, z: 0 },
            speed: p.speed * 1.15, grounded: p.y === 0, jumpVelocity: p.vy / 2.5,
            jumpForce: 6.4, motionState: gait ?? combatFallbackClip(this.avatar.animator, pose),
            travelledDistance: travelling ? p.speed * this.avatar.visualHeight() / p.bodyHeight : undefined,
        }, dt);
        sampleCombatFallback(this.avatar.animator, pose);
        const animator = this.avatar.animator;
        if (gait && gait !== 'sprint' && animator.animationName === gait && animator.locomotionFrequency > 0) {
            this.gaitTicks++;
            if (this.gaitTicks >= COMBAT_TICK_RATE / 10) {
                this.travelGait = gait === 'walk' ? 'run' : 'sprint';
                this.gaitTicks = 0;
            }
        }
        if (unified) {
            const contact = heliaContact(this.avatar, !this.air, dt > 0 && !this.replay && this.model.status === 'playing');
            if (contact) this.audio.playContact(contact);
        }
    }

    updateTrial(input) {
        const t = this.trial;
        t.step(combatInput(input));
        syncTrial(this.trialActors[t.ally], t);
        if (!t.pauseTicks && t.warning && t.warning === t.windup) this.audio.play(['escapement','boiler-slam','ratchet','governor','boiler-slam','governor'][t.pattern]);
        if (t.event) this.audio.play(['', 'boss-hit', 'perfect-parry', 'block', 'player-hit'][t.event]);
        if (t.event || this.uiBudget.shouldRefresh(1 / COMBAT_TICK_RATE)) this.hud.updateTrial(t);
        if (!t.result) return;
        if (this.outro === null) this.outro = 0;
        if (++this.outro < 45) return;
        this.running = false;
        this.audio.setGame(null);
        const won = t.result === 1;
        this.resumePoint = !won && t.checkpoint ? { key: this.trialKey, room: t.checkpoint } : null;
        this.context.app.completeGame({
            title: won ? 'تمرین کامل شد' : 'دوباره تلاش کن',
            subtitle: t.mode === Trial.Arena ? techniques[t.technique] : trials[t.mode].title,
            score: t.score, won, failed: !won, practiceOnly: true, returnToWorld: this.fromWorld,
            stats: { 'اتاق': t.round + 1, 'ضربه': t.hits, 'آسیب': t.damage, 'زمان (ثانیه)': Math.floor(t.tick / 60) },
        });
    }

    fixedUpdate(dt, input) {
        if (!this.running) return;
        if (this.trial) return this.updateTrial(input);
        if (this.outro !== null) {
            this.outro++;
            if (this.outro >= GUARDIAN_OUTRO_TICKS) this.finishRound();
            return;
        }
        const command = this.playback ? this.playback.next().value : combatInput(input);
        if (!this.playback && this.objectives.mode !== 'tutorial') recordCombatInput(this.frames, command);
        const previousX = this.model.player.x;
        const events = this.model.step(command);
        this.lightTrace?.stepped(this.model, events, command);
        if (this.objectives.mode === 'tutorial') {
            const moved = Boolean(command & (INPUT.left | INPUT.right)) && this.model.player.x !== previousX;
            this.objectives.observe({ moved, events });
        }
        this.syncAvatar(dt, events, command);
        this.renderer.addEvents(events, this.reducedMotion);
        if (!this.replay) this.audio.react(events, this.model);
        if (events.length || this.uiBudget.shouldRefresh(1 / COMBAT_TICK_RATE)) {
            this.hud.update(this.model, this.replay, this.objectives);
        }

        if (this.objectives.tutorialComplete) this.finishRound();
        else if (this.model.status === 'win' || this.model.status === 'loss') {
            this.outro = 0;
            this.audio.setGame(null);
        } else if (this.model.status !== 'playing') this.finishRound();
    }

    finishRound() {
        this.running = false;
        this.render(1);
        this.detachLightTrace();
        this.complete();
    }

    detachLightTrace() {
        if (!this.lightTrace) return;
        this.lightTrace.reset();
        this.context.input.arenaLight = this.lightTrace = null;
    }

    complete() {
        const result = this.model.result();
        const { mode } = this.objectives;
        const won = this.objectives.outcome(result);
        if (mode === 'tutorial') {
            this.context.app.completeGame({
                title: won ? 'آموزش مبارزه کامل شد' : 'آموزش را دوباره تمرین کن',
                subtitle: BOSS_ARENA_MODES.tutorial.label,
                won, failed: !won, score: this.objectives.lesson, resultMetricLabel: 'گام‌های کامل‌شده', returnToWorld: this.fromWorld, practiceOnly: true,
            });
            return;
        }
        const replay = this.replay ?? {
            version: this.model.version, seed: this.model.seed, difficulty: this.model.difficultyId,
            ticks: result.tick, runs: this.frames, character: this.avatar.slug,
        };
        this.context.app.completeGame({
            title: mode === 'practice'
                ? (won ? 'نگهبان کوکی از کار افتاد' : result.status === 'timeout' ? 'زمان تمرین تمام شد' : 'نگهبان میدان را حفظ کرد')
                : (won ? 'چالش کامل شد' : 'هدف چالش کامل نشد'),
            subtitle: BOSS_ARENA_MODES[mode].label,
            practiceGoal: mode !== 'practice' ? undefined : result.perfectParries === 0
                ? 'نزدیک لحظهٔ برخورد، یک ضربهٔ نگهبان را دفع کن.'
                : 'پس از دفع دقیق، با ضدحمله زنجیرهٔ ضربه را ادامه بده.',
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
        this.audio.configure(settings);
        if (this.running && !this.replay) this.audio.unlock();
    }

    resize() { this.renderer?.resize(); }

    render(alpha) {
        if (this.renderer && this.trial) return renderTrial(this.renderer, this.trial, this.trialActors[this.trial.ally], this.reducedMotion);
        if (this.renderer && this.model) {
            this.renderer.render(this.model, this.avatar, alpha, this.reducedMotion, this.referenceAnimation, this.outro ?? 0);
            this.lightTrace?.rendered(this.model);
        }
    }

    pause() { this.audio.setPaused(true); }

    resume() { if (this.running) this.audio.setPaused(false); }

    dispose() {
        this.detachLightTrace();
        this.generation++;
        this.abort.abort();
        this.unmountStick?.();
        this.hud?.dispose();
        this.audio.dispose();
        this.trialActors = this.trial = null;
        this.renderer = null;
        this.avatar = null;
        this.referenceAnimation = null;
        this.art = null;
    }
}
