import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heliaContact } from '../../resources/js/game/characters/motion/HeliaContactAudio.js';
import { footfallBuffer } from '../../resources/js/game/services/FootfallSound.js';
import FeedbackAudioEngine from '../../resources/js/game/services/FeedbackAudioEngine.js';
import BossArenaGame from '../../resources/js/game/games/boss-arena/BossArenaGame.js';
import CombatSimulation from '../../resources/js/game/combat/CombatSimulation.js';
import { INPUT } from '../../resources/js/game/combat/CombatRules.js';
import { heliaArenaPose } from '../../resources/js/game/combat/CombatFallbackAnimation.js';

const atlas = JSON.parse(readFileSync(new URL('../../../playable/assets/characters/helia/helia-atlas-v16-runtime.json', import.meta.url)));
const dt = 1 / 60;

test('Helia steps once per crossed contact, including wrap, and never during a stop or in flight', () => {
    const animator = { atlas, animation: atlas.animations.run, animationName: 'run', locomotionFrequency: 1 };
    const actor = { animator };
    const sample = (frame, grounded = true) => {
        animator.frameIndex = frame;
        return heliaContact(actor, grounded);
    };
    assert.deepEqual([2, 15, 17, 17, 31, 1, 1].map(f => sample(f)), [null, null, 'run', null, null, 'run', null]);
    animator.locomotionFrequency = 0;
    assert.equal(sample(16), null);
    assert.deepEqual([false, false, false, true, true].map(g => sample(0, g)), ['launch', null, null, 'land', null]);
    animator.locomotionFrequency = 1;
    actor.animator = { ...animator, frameIndex: 16 };
    assert.equal(heliaContact(actor, true), null);
    assert.equal(heliaContact(actor, false, false), null);
    actor.animator.atlas = { meta: { ...atlas.meta, slug: 'unknown' } };
    assert.equal(heliaContact(actor, false), null);
});

test('Five contact sounds have bounded peaks, finite envelopes and three distinct variations', () => {
    for (const sampleRate of [44100, 48000]) {
        const ctx = { sampleRate };
        ctx.createBuffer = (_, n) => {
            const data = new Float32Array(n);
            return { getChannelData: () => data };
        };
        for (const kind of ['walk', 'run', 'sprint', 'launch', 'land']) {
            const sounds = [0, 1, 2].map(v => footfallBuffer(ctx, kind, v).getChannelData(0));
            assert.equal(new Set(sounds.map(data => data[100])).size, 3);
            for (const data of sounds) {
                const peak = Math.max(...data.map(Math.abs));
                assert.ok(peak > .01 && peak < .3);
                assert.ok(Math.abs(data[0]) === 0 && Math.abs(data.at(-1)) < .0001);
            }
        }
    }
});

test('Footfalls use the existing effects bus, leave a voice free and honor pause, visibility and mute', () => {
    let time = 0;
    const target = {};
    const engine = new FeedbackAudioEngine({ now: () => time });
    engine.context = {
        state: 'running', sampleRate: 44100,
        createBuffer: (_, n) => ({ getChannelData: () => new Float32Array(n) }),
        createBufferSource: () => ({ connect: node => assert.equal(node, target), start() {}, stop() {} }),
    };
    engine.sfxBus = target;
    target.gain = {};
    assert.equal(engine.playContact('run'), false);
    engine.setPaused(false);
    for (let i = 0; i < 3; i++) {
        assert.equal(engine.playContact('walk'), true);
        assert.equal(engine.playContact('run'), false);
        time += 150;
    }
    assert.equal(engine.playContact('land'), false);
    engine.setHidden(true);
    assert.equal(engine.voices.size, 0);
    assert.equal(engine.playContact('land'), false);
    engine.setHidden(false);
    engine.configure({ soundEnabled: false });
    assert.equal(engine.playContact('walk'), false);
    engine.dispose();
    assert.equal(engine.contactBuffers.size, 0);
});

test('Arena adopts late character detail while keeping its own animation map', async () => {
    const source = { ...atlas };
    const game = new BossArenaGame();
    const avatar = await game.loadAvatar('helia', { loadPack: async () => ({ atlas: source, image: {} }) });
    assert.notEqual(avatar.atlas.animations, source.animations);
    assert.equal(avatar.atlas.contours, undefined);
    source.contours = { turnaround: { naturalWidth: 1920 } };
    assert.equal(avatar.atlas.contours, source.contours);
    assert.equal(avatar.atlas.animations['arena-jab'], source.arenaAnimations['arena-jab']);
});

async function fighter() {
    const game = new BossArenaGame();
    game.avatar = await game.loadAvatar('helia', { loadPack: async () => ({ atlas, image: {} }) });
    game.model = new CombatSimulation({ seed: 271, difficulty: 'story' });
    game.syncAvatar(0);
    return game;
}

test('Arena bridges finish before each gait advances and either support foot can sound on entry', async () => {
    for (const direction of [INPUT.right, INPUT.left]) {
        const game = await fighter();
        game.model.player.x = direction === INPUT.right ? 110 : 470;
        const poses = new Map(), sounds = [];
        game.audio.playContact = kind => sounds.push(kind);
        for (let i = 0; i < 60; i++) {
            game.syncAvatar(dt, game.model.step(direction), direction);
            const animator = game.avatar.animator;
            if (animator.locomotionFrequency > 0) {
                const key = animator.animationName;
                if (!poses.has(key)) poses.set(key, new Set());
                poses.get(key).add(animator.currentFrameName());
            }
        }
        assert.deepEqual([...poses.keys()], ['walk', 'run', 'sprint']);
        assert.ok([...poses.values()].every(frames => frames.size >= 4));
        assert.deepEqual(sounds, ['walk', 'run', 'sprint']);
        game.syncAvatar(dt, game.model.step(INPUT.jump), INPUT.jump);
        assert.equal(sounds.at(-1), 'launch');
        assert.equal(game.avatar.animator.animationName, 'arena-vertical');
    }
});

test('Helia Arena samples distinct jump directions, retains facing and keeps rendered strikes on the damage tick', async () => {
    for (const [command, clip] of [[INPUT.left, 'arena-backward'], [INPUT.right, 'takeoff'], [0, 'arena-vertical']]) {
        const game = await fighter();
        const keys = new Set();
        for (let i = 0; i < 32; i++) {
            const mask = command | (i === 0 ? INPUT.jump : 0);
            game.syncAvatar(dt, game.model.step(mask), mask);
            const animator = game.avatar.animator;
            if (i === 0) assert.equal(animator.animationName, clip);
            assert.equal(animator.direction, 'e');
            keys.add(animator.currentFrameName());
        }
        assert.ok(keys.size >= 12);
    }
    for (const [name, clip] of [['light', 'arena-jab'], ['heavy', 'arena-power']]) {
        for (const facing of [-1, 1]) {
            const game = await fighter();
            game.model.player.x = game.model.boss.x - facing * 56;
            for (let i = 0; i <= game.model.rules.moves[name].windup; i++) {
                const mask = i ? 0 : INPUT[name];
                const events = game.model.step(mask);
                game.syncAvatar(dt, events, mask);
                assert.equal(game.avatar.animator.animationName, clip);
                assert.equal(game.avatar.animator.direction, facing > 0 ? 'e' : 'w');
                assert.equal(game.avatar.animator.frameIndex === 4, events.some(e => e.type === 'boss-hit'));
            }
        }
    }
});

test('Each Practice attack holds its authored extension through its active window and returns to guard', () => {
    const model = new CombatSimulation({ seed: 271, difficulty: 'story' });
    for (const move of Object.values(model.rules.moves)) {
        const frames = [];
        for (let i = 0; i < move.windup + move.active + move.recovery; i++) {
            model.player.attack = { move, startedAt: -i };
            const { clip, progress } = heliaArenaPose(model, null);
            assert.ok(atlas.arenaAnimations[clip]);
            frames.push(Math.floor(progress * 9));
        }
        assert.equal(frames[0], 0);
        assert.equal(frames.at(-1), 9);
        assert.equal(frames.indexOf(4), move.windup);
        assert.equal(frames.lastIndexOf(4), move.windup + move.active - 1);
    }
});

test('Original 16.9 Runner contacts survive the split Practice version and a suspended tab', () => {
    const runner = JSON.parse(readFileSync(new URL('../../../playable/assets/characters/helia/dino-run-v16/atlas.json', import.meta.url)));
    assert.equal(runner.meta.artRevision, '16.9');
    const animator = { atlas: runner, animation: runner.animations.run, animationName: 'run', locomotionFrequency: 1 };
    const actor = { animator };
    function sample(index, active = true) {
        animator.frameIndex = index;
        return heliaContact(actor, true, active);
    }
    assert.deepEqual([15, 16, 16, 31, 0, 0].map(index => sample(index)), [null, 'run', null, null, 'run', null]);
    assert.equal(sample(1, false), null);
    assert.equal(sample(16), null);
    animator.atlas = { meta: { ...runner.meta, variant: 'mobile' } };
    assert.equal(sample(0), null);
});
