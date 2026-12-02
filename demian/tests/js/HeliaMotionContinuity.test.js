import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import FrameAnimator from '../../resources/js/game/characters/FrameAnimator.js';
import { advanceCharacterAnimation } from '../../resources/js/game/characters/CharacterMotionProfile.js';
import { drawCharacterFrame } from '../../resources/js/game/characters/CharacterFrame.js';

const candidateFile = name => new URL(`../../sources/helia-v16-rebuild/runtime/${name}`, import.meta.url);
const world = JSON.parse(readFileSync(candidateFile('helia-atlas-v16-mobile.json')));
const runner = JSON.parse(readFileSync(candidateFile('dino-run-v16/atlas.json')));
const dt = 1 / 60;

function advance(animator, state, time = dt, options = {}) {
    animator.captureStep();
    advanceCharacterAnimation(animator, { state, deltaTime: time, movementSpeed: 3.4,
        travelledDistance: time * 3.4, movementRatio: .65, physicsOwnsJumpHeight: true, ...options });
    return animator.animationName;
}

function start(atlas, clip = 'idle') {
    const animator = new FrameAnimator(atlas);
    animator.play(clip);
    advance(animator, clip, 0);
    return animator;
}

function finishTransition(animator, state) {
    const observed = [];
    for (let ticks = 0; ticks < 32; ticks++) {
        observed.push(advance(animator, state));
        if (!animator.spriteMotionTransition && animator.requestedAnimationName === state) return observed;
    }
    assert.fail(`Transition did not finish in ${state}`);
}

test('Helia starts moving with a bridge and a second gait change waits for its exit pose', () => {
    const animator = start(world);
    assert.equal(advance(animator, 'walk'), 'start');
    assert.equal(animator.frameIndex, 0);
    assert.equal(advance(animator, 'sprint'), 'start');
    const clips = finishTransition(animator, 'sprint');
    assert.ok(clips.includes('walk-to-sprint'));
    assert.equal(clips.at(-1), 'sprint');
});

test('Helia selects the matching contact on gait changes and plays the same arc backward on deceleration', () => {
    const animator = start(world, 'run');
    animator.locomotionPhase = .5;
    assert.equal(advance(animator, 'sprint'), 'run-to-sprint-b');
    assert.equal(animator.frameIndex, 0);
    finishTransition(animator, 'sprint');
    assert.equal(advance(animator, 'run'), 'run-to-sprint-b');
    assert.equal(animator.frameIndex, 5);
    finishTransition(animator, 'run');
    assert.equal(advance(animator, 'idle'), 'run-stop-b');
    assert.equal(finishTransition(animator, 'idle').at(-1), 'idle');
});

test('Helia cancels an active ground bridge for a physics-driven jump and uses a running landing', () => {
    const animator = start(world);
    assert.equal(advance(animator, 'walk'), 'start');
    assert.equal(advance(animator, 'takeoff', dt, { jumpVelocity: 6 }), 'takeoff');
    assert.equal(animator.spriteMotionTransition, null);
    assert.equal(advance(animator, 'jump', dt, { jumpVelocity: 0 }), 'jump');
    assert.equal(advance(animator, 'fall', dt, { jumpVelocity: -4 }), 'fall');
    assert.equal(advance(animator, 'run'), 'land-run');
    finishTransition(animator, 'run');
    assert.equal(animator.animationName, 'run');
});

test('Helia keeps stride phase over all 56 directed changes for each ground gait', () => {
    const directions = Object.keys(world.animations.walk.framesByDirection);
    for (const gait of ['walk', 'run', 'sprint']) {
        let count = 0;
        for (const from of directions) for (const to of directions) {
            if (from === to) continue;
            const animator = start(world, gait);
            animator.setDirection(from);
            animator.locomotionPhase = .3125;
            advance(animator, gait, 0);
            animator.setDirection(to);
            advance(animator, gait, 0);
            assert.equal(animator.locomotionPhase, .3125, `${gait} ${from} → ${to}`);
            assert.equal(animator.currentFrameName(), world.animations[gait].framesByDirection[to][5]);
            count++;
        }
        assert.equal(count, 56);
    }
});

test('Helia stays on the right-facing runner atlas through slide, recovery and sprint', () => {
    const animator = start(runner, 'run');
    advance(animator, 'slide-enter');
    assert.equal(advance(animator, 'slide', 0), 'slide');
    assert.match(animator.currentFrameName(), /^side_slide_e_/);
    const slideFrame = animator.frameIndex;
    assert.equal(advance(animator, 'slide-exit', dt, { previousFrameIndex: slideFrame }), `slide-exit-${slideFrame}`);
    assert.equal(animator.frameIndex, 0);
    const clips = finishTransition(animator, 'sprint');
    assert.ok(clips.includes('run-to-sprint'));
    assert.equal(finishTransition(animator, 'sprint').at(-1), 'sprint');
    assert.match(animator.currentFrameName(), /^side_sprint_e_/);
});

test('Helia picks the same contact after a quality change during a bridge', () => {
    const before = start(world, 'run');
    before.locomotionPhase = .5;
    advance(before, 'sprint');
    advance(before, 'sprint');
    const lite = JSON.parse(readFileSync(candidateFile('helia-atlas-v16-lite.json')));
    const after = new FrameAnimator(lite);
    after.adoptPlaybackFrom(before);
    assert.deepEqual(after.spriteMotionTransition, before.spriteMotionTransition);
    assert.equal(advance(after, 'sprint'), advance(before, 'sprint'));
    assert.equal(after.currentFrameName(), before.currentFrameName());
});

test('Helia fixed-step pose stays independent of 30, 60 and 120 Hz render sampling', () => {
    const evaluate = hz => {
        const animator = start(world);
        const samples = [];
        const end = 120;
        let renders = 0;
        for (let ticks = 0; ticks < end; ticks++) {
            const state = ticks < 18 ? 'walk' : ticks < 48 ? 'run' : ticks < 86 ? 'sprint' : 'idle';
            advance(animator, state);
            while (renders * 60 < (ticks + 1) * hz) {
                assert.ok(world.frames[animator.sample(renders * 60 / hz - ticks).frameName]);
                renders++;
            }
            samples.push(animator.currentFrameName());
        }
        assert.equal(renders, end * hz / 60);
        return samples;
    };
    const baseline = evaluate(60);
    assert.deepEqual(evaluate(30), baseline);
    assert.deepEqual(evaluate(120), baseline);
});

test('trimmed sprites draw with the original logical crop, scale and grounded pivot', () => {
    const draws = [];
    const ctx = { drawImage: (...args) => draws.push(args) };
    const image = {};
    drawCharacterFrame(ctx, image, { x: 100, y: 30, w: 42, h: 69,
        trim: { x: 35, y: 23, w: 100, h: 100 } }, -50, -94, 100, 100);
    drawCharacterFrame(ctx, image, { x: 100, y: 30, w: 100, h: 100 }, -50, -94, 100, 100);
    assert.deepEqual(draws, [[image, 100, 30, 42, 69, -15, -71, 42, 69],
        [image, 100, 30, 100, 100, -50, -94, 100, 100]]);
});
