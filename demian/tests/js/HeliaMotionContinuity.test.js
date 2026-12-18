import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import CanvasCharacterAvatar from '../../resources/js/game/characters/CanvasCharacterAvatar.js';
import FrameAnimator from '../../resources/js/game/characters/FrameAnimator.js';
import { advanceCharacterAnimation } from '../../resources/js/game/characters/CharacterMotionProfile.js';
import { drawCharacterFrame } from '../../resources/js/game/characters/CharacterFrame.js';
import { characterPackVersion, dinoRunCharacterFiles, pishiAssetPath } from '../../resources/js/game/characters/CharacterVisualContract.js';
import { HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW } from '../../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { assetDecision, retainedCharacterAssets } from '../../tools/release_asset_policy.mjs';

const candidateFile = name => process.env.DEMIAN_QA_HELIA_ASSETS
    ? resolve(process.env.DEMIAN_QA_HELIA_ASSETS, name) : new URL(`../../sources/helia-v16-rebuild/runtime/${name}`, import.meta.url);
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
    advance(animator, 'run', 0);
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
            const frames = world.animations[gait].framesByDirection[to];
            for (const [index, frame] of frames.entries()) {
                const phase = index / frames.length;
                const animator = start(world, gait);
                animator.setDirection(from);
                animator.locomotionPhase = phase;
                advance(animator, gait, 0);
                animator.setDirection(to);
                advance(animator, gait, 0);
                assert.equal(animator.locomotionPhase, phase, `${gait} ${from} → ${to} at ${index}`);
                assert.equal(animator.currentFrameName(), frame);
                count++;
            }
        }
        assert.equal(count, 56 * world.animations[gait].frames.length);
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
    advance(before, 'run', 0);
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

test('Darya V16 preserves foot phase in all 56 direction changes per gait', () => {
    const atlas = JSON.parse(readFileSync(new URL('../../public/assets/characters/darya/darya-atlas-v16-runtime.json', import.meta.url)));
    for (const gait of ['walk', 'run', 'sprint']) {
        const routes = atlas.animations[gait].framesByDirection;
        for (const from of Object.keys(routes)) for (const to of Object.keys(routes)) {
            if (from === to) continue;
            for (const phase of [0, .25, .5, .75]) {
                const animator = start(atlas, gait);
                animator.setDirection(from);
                animator.locomotionPhase = phase;
                advance(animator, gait, 0);
                animator.setDirection(to);
                advance(animator, gait, 0);
                assert.equal(animator.locomotionPhase, phase, `${gait} ${from} to ${to}`);
                assert.equal(animator.currentFrameName(), routes[to][Math.floor(phase * routes[to].length)]);
            }
        }
    }
});

test('Darya V16 preview changes the runner and companion together and retains the published V15 runner', () => {
    assert.equal(characterPackVersion('darya', false), 15);
    assert.equal(characterPackVersion('darya', true), 16);
    for (const path of [...Object.values(dinoRunCharacterFiles('darya', true)), pishiAssetPath('atlas.json', true)]) {
        assert.equal(assetDecision(path.slice(7)).keep, false);
        assert.equal(assetDecision(path.slice(7), { daryaPreview: true }).keep, true);
    }
    const legacy = dinoRunCharacterFiles('darya', false).atlas.slice(7);
    assert.equal(assetDecision(legacy, { daryaPreview: true }).keep, false);
    assert.equal(assetDecision(legacy, { daryaPreview: true, retained: true }).keep, true);
    assert.match(retainedCharacterAssets(true)[legacy], /^[a-f0-9]{64}$/);
});

const darya = JSON.parse(readFileSync(new URL('../../public/assets/characters/darya/darya-atlas-v16-runtime.json', import.meta.url)));

test('Darya brakes from the visible pose at every stride phase and settles into her standing pose', () => {
    const stopClips = { walk: 'stop', run: 'run-stop', sprint: 'sprint-stop' };
    for (const [gait, stop] of Object.entries(stopClips)) {
        const { framesByDirection } = darya.animations[gait];
        for (const [direction, frames] of Object.entries(framesByDirection)) {
            for (const [index, departingFrame] of frames.entries()) {
                const animator = start(darya, gait);
                animator.setDirection(direction);
                animator.locomotionPhase = index / frames.length;
                advance(animator, gait, 0);
                assert.equal(animator.currentFrameName(), departingFrame);
                advance(animator, 'idle', dt);
                assert.deepEqual(darya.frames[animator.currentFrameName()], darya.frames[departingFrame],
                    `${gait}/${direction}/${index} must keep the departure pose`);
                const framesUntilContact = index <= 8 && index > 0 ? 8 - index : (16 - index) % 16;
                for (let step = 1; step <= framesUntilContact; step++) {
                    advance(animator, 'idle', dt);
                    assert.deepEqual(darya.frames[animator.currentFrameName()], darya.frames[frames[(index + step) % frames.length]]);
                }
                const wanted = index > 0 && index <= 8 ? stop + '-b' : stop;
                assert.equal(animator.animationName, wanted);
                for (let tick = 0; animator.spriteMotionTransition && tick < 30; tick++) advance(animator, 'idle', dt);
                assert.equal(animator.spriteMotionTransition, null);
                assert.deepEqual(darya.frames[animator.currentFrameName()], darya.frames[darya.animations.idle.framesByDirection[direction][0]]);
            }
        }
    }
});

test('Darya can resume from braking or jump immediately during either part of a braking transition', () => {
    for (const brakeTicks of [2, 9]) {
        const animator = start(darya, 'run');
        animator.locomotionPhase = 3 / 16;
        advance(animator, 'run', 0);
        for (let tick = 0; tick < brakeTicks; tick++) advance(animator, 'idle', dt);
        assert.ok(animator.spriteMotionTransition);
        if (brakeTicks === 2) {
            assert.equal(advance(animator, 'run', 0), 'run');
            assert.equal(animator.frameIndex, 4);
        } else {
            const frame = darya.frames[animator.currentFrameName()];
            advance(animator, 'run', 0);
            assert.deepEqual(darya.frames[animator.currentFrameName()], frame);
        }
        assert.equal(advance(animator, 'takeoff', dt, { jumpVelocity: 6.5 }), 'takeoff');
        assert.equal(animator.spriteMotionTransition, null);
    }
});

test('Darya retains the braking approach when quality changes mid-stride', () => {
    const animator = start(darya, 'run');
    animator.locomotionPhase = 2 / 16;
    advance(animator, 'run', 0);
    advance(animator, 'idle');
    const lite = JSON.parse(readFileSync(new URL('../../public/assets/characters/darya/darya-atlas-v16-lite.json', import.meta.url)));
    const copy = new FrameAnimator(lite);
    copy.adoptPlaybackFrom(animator);
    advance(copy, 'idle');
    advance(animator, 'idle');
    assert.equal(copy.currentFrameName(), animator.currentFrameName());
    assert.deepEqual(copy.spriteMotionTransition, animator.spriteMotionTransition);
});

if (process.env.DEMIAN_QA_HELIA_ASSETS) test('Helia phase-aware braking starts on every actual gait frame and leaves the jump responsive', () => {
    assert.ok(['16.4', '16.5', '16.6', HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(world.meta.artRevision));
    assert.equal(world.motion.phaseAwareGroundStops, true);
    for (const gait of ['walk', 'run', 'sprint']) {
        for (const [direction, frames] of Object.entries(world.animations[gait].framesByDirection)) {
            for (const [index, name] of frames.entries()) {
                const animator = start(world, gait);
                animator.setDirection(direction);
                animator.locomotionPhase = index / frames.length;
                advance(animator, gait, 0);
                advance(animator, 'idle');
                assert.deepEqual(world.frames[animator.currentFrameName()], world.frames[name], `${gait}/${direction}/${index}`);
                assert.equal(advance(animator, 'takeoff', dt, { jumpVelocity: 6 }), 'takeoff');
                assert.equal(animator.spriteMotionTransition, null);
            }
        }
    }
});

if (['16.5', '16.6', HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(world.meta.artRevision)) test('Helia world sprint transitions share their exact source and target key poses', () => {
    const poses = (clip, direction) => world.animations[clip].framesByDirection[direction].map(name => world.frames[name]);
    for (const direction of Object.keys(world.animations.sprint.framesByDirection)) {
        const sprint = poses('sprint', direction);
        const idle = poses('idle', direction);
        assert.equal(new Set(sprint.map(frame => JSON.stringify(frame))).size,
            [HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(world.meta.artRevision) ? 32 : 16, direction);
        assert.equal(poses('crawl', direction).length, 8, direction);
        for (const [suffix, index] of [['', 0], ['-b', sprint.length / 2]]) {
            for (const state of ['walk', 'run']) {
                const route = poses(state + '-to-sprint' + suffix, direction);
                assert.deepEqual(route[0], poses(state, direction)[index]);
                assert.deepEqual(route.at(-1), sprint[index]);
            }
            const stop = poses('sprint-stop' + suffix, direction);
            assert.deepEqual(stop[0], sprint[index]);
            assert.deepEqual(stop.at(-1), idle[0]);
        }
        assert.deepEqual(poses('sprint-start', direction).at(-1), sprint[0]);
        assert.deepEqual(poses('land-sprint', direction).at(-1), sprint[0]);
    }
});

if (['16.6', HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(world.meta.artRevision)) test('V16.6 action routes are distinct across the shipped quality profiles', () => {
    const targets = { turn: 6, crouch: 6, 'crawl-idle': 4, slide: 8, dodge: 8, wave: 8, celebrate: 12, win: 12 };
    for (const profile of ['lite', 'compact', 'runtime', 'mobile', 'detail']) {
        const atlas = JSON.parse(readFileSync(candidateFile(`helia-atlas-v16-${profile}.json`)));
        assert.equal(atlas.meta.artRevision, world.meta.artRevision);
        for (const [state, expected] of Object.entries(targets)) {
            const routes = Object.entries(atlas.animations[state].framesByDirection);
            assert.equal(routes.length, 8);
            for (const [direction, frames] of routes) {
                assert.equal(frames.length, expected, `${profile}/${direction}/${state}`);
                assert.equal(new Set(frames.map(name => JSON.stringify(atlas.frames[name]))).size, expected);
            }
        }
        for (const direction of Object.keys(atlas.animations.slide.framesByDirection)) {
            assert.notDeepEqual(atlas.animations.slide.framesByDirection[direction].map(name => atlas.frames[name]),
                atlas.animations.dodge.framesByDirection[direction].map(name => atlas.frames[name]));
            assert.notDeepEqual(atlas.animations.celebrate.framesByDirection[direction].map(name => atlas.frames[name]),
                atlas.animations.win.framesByDirection[direction].map(name => atlas.frames[name]));
        }
    }
    for (const [state, expected] of Object.entries({ turn: 6, 'obstacle-hit': 8, defeat: 12, 'record-break': 16 })) {
        const routes = Object.values(runner.animations[state].framesByDirection);
        assert.equal(routes.length, 2);
        for (const frames of routes) {
            assert.equal(frames.length, expected, state);
            assert.equal(new Set(frames.map(name => JSON.stringify(runner.frames[name]))).size, expected, state);
        }
    }
});

test('Helia has a slide exit from every visible slide pose in both runner directions', () => {
    for (const [direction, frames] of Object.entries(runner.animations.slide.framesByDirection)) {
        for (const [index, frame] of frames.entries()) {
            const animator = start(runner, 'slide');
            animator.setDirection(direction);
            animator.seekLoop(index / frames.length);
            assert.equal(animator.currentFrameName(), frame);
            const clip = runner.motion.slideExitClips[index];
            assert.equal(advance(animator, 'slide-exit', dt, { previousFrameIndex: index }), clip);
            assert.deepEqual(runner.frames[animator.currentFrameName()], runner.frames[frame]);
        }
    }
});

if (process.env.DEMIAN_QA_HELIA_ASSETS) test('Helia starts each gait handoff from the currently displayed stride pose', () => {
    assert.equal(world.motion.phaseAwareGaitTransitions, true);
    for (const before of ['walk', 'run', 'sprint']) {
        for (const [direction, frames] of Object.entries(world.animations[before].framesByDirection)) {
            for (const after of ['walk', 'run', 'sprint'].filter(state => state !== before)) {
                for (const [index, frame] of frames.entries()) {
                    const animator = start(world, before);
                    animator.setDirection(direction);
                    animator.locomotionPhase = index / frames.length;
                    advance(animator, before, 0);
                    advance(animator, after);
                    assert.deepEqual(world.frames[animator.currentFrameName()], world.frames[frame],
                        `${before} → ${after}/${direction}/${index}`);
                    finishTransition(animator, after);
                    assert.equal(animator.animationName, after);
                }
            }
        }
    }
});

if ([HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(runner.meta.artRevision)) test('Helia Runner preserves both feet through all 128 speed changes without delaying jumps', () => {
    assert.equal(runner.motion.phaseAwareGaitTransitions, true);
    for (const [from, to] of [['run', 'sprint'], ['sprint', 'run']]) {
        for (const [direction, frames] of Object.entries(runner.animations[from].framesByDirection)) {
            assert.equal(frames.length, 32);
            for (const [index, frame] of frames.entries()) {
                const animator = start(runner, from);
                animator.setDirection(direction);
                animator.locomotionPhase = index / frames.length;
                animator.seekLoop(animator.locomotionPhase);
                const contact = index > 0 && index <= 16 ? 16 : 0;
                const steps = (contact - index + frames.length) % frames.length;
                for (let tick = 0; tick <= steps; tick++) {
                    advance(animator, to);
                    const expected = tick === 0 ? frame : frames[(index + tick) % frames.length];
                    assert.deepEqual(runner.frames[animator.currentFrameName()], runner.frames[expected],
                        `${direction}/${from}/${index} + ${tick}`);
                    if (tick === 0) {
                        const jump = new FrameAnimator(runner);
                        jump.adoptPlaybackFrom(animator);
                        assert.equal(advance(jump, 'takeoff', dt, { jumpVelocity: 6.5 }), 'takeoff');
                        assert.equal(jump.spriteMotionTransition, null);
                    }
                }
                assert.equal(animator.animationName, contact ? 'run-to-sprint-b' : 'run-to-sprint');
                const reversed = new FrameAnimator(runner);
                reversed.adoptPlaybackFrom(animator);
                advance(reversed, to);
                advance(reversed, to);
                const pose = reversed.currentFrameName();
                advance(reversed, from);
                assert.equal(reversed.currentFrameName(), pose);
                finishTransition(animator, to);
                assert.equal(animator.animationName, to);
                assert.equal(animator.direction, direction);
            }
        }
    }
});

if ([HELIA_DIRECTIONAL_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(runner.meta.artRevision)) {
    function player(direction, state, index) {
        const avatar = new CanvasCharacterAvatar({ slug: 'helia', atlas: runner, sideView: true, player: true, image: {} });
        const actor = { grounded: true, forward: { x: direction === 'e' ? 1 : -1, z: 0 }, speed: 6, travelledDistance: 0 };
        const step = (motionState, time = dt) => avatar.sync({ ...actor, motionState }, time);
        step(state, 0);
        const animator = avatar.animator;
        animator.locomotionPhase = index / animator.currentFrames().length;
        animator.seekLoop(animator.locomotionPhase);
        assert.equal(animator.currentFrameName(), runner.animations[state].framesByDirection[direction][index]);
        return { animator, step, pose: () => runner.frames[animator.currentFrameName()] };
    }

    test('Dino Run retains the displayed pose before changing speed through CanvasCharacterAvatar', () => {
        for (const d of ['e', 'w']) {
            for (const [from, to] of [['run', 'sprint'], ['sprint', 'run']]) {
                for (let index = 0; index < 32; index++) {
                    const { step, pose, animator } = player(d, from, index);
                    const departure = pose();
                    step(to);
                    assert.deepEqual(pose(), departure, d + '/' + from + '/' + index);
                    for (let tick = 0; tick < 30 && animator.animationName !== to; tick++) step(to);
                    assert.equal(animator.animationName, to);
                    step('slide-enter');
                    assert.equal(animator.animationName, 'slide-enter');
                    assert.equal(animator.spriteMotionTransition, null);
                }
            }
        }
    });

    test('Dino Run can leave any entry or held slide on its actual pose and reach the original run contact', () => {
        for (const d of ['e', 'w']) {
            for (const from of ['slide-enter', 'slide']) {
                for (const index of runner.animations[from].framesByDirection[d].keys()) {
                    const { step, pose, animator } = player(d, from, index);
                    const departure = pose();
                    const route = runner.motion.slideExitClips[index];
                    const keys = runner.animations[route].framesByDirection[d];
                    assert.equal(keys.length, 10);
                    assert.equal(animator.duration(route), 1 / 6);
                    step('slide-exit');
                    assert.equal(animator.animationName, route);
                    assert.deepEqual(pose(), departure);
                    for (let tick = 1; tick < 10; tick++) {
                        step('slide-exit');
                        assert.deepEqual(pose(), runner.frames[keys[tick]]);
                    }
                    step('run');
                    assert.deepEqual(pose(), runner.frames[runner.animations.run.framesByDirection[d][0]]);
                }
            }
        }
    });
}

test('Helia world avatars use all three analog gaits without changing either café simulation or Dino Run', async () => {
    const atlas = world.meta.artRevision === HELIA_GOLDEN_PREVIEW ? world
        : JSON.parse(readFileSync(new URL('../../../playable/assets/characters/helia/helia-atlas-v16-runtime.json', import.meta.url)));
    const { default: AfterHoursModel } = await import('../../resources/js/game/games/after-hours/AfterHoursModel.js');
    const { default: CafeRushModel } = await import('../../resources/js/game/games/cafe-rush/CafeRushModel.js');
    for (const model of [new AfterHoursModel(), new CafeRushModel()]) {
        const avatar = new CanvasCharacterAvatar({ slug: 'helia', atlas, player: true, image: {} });
        for (const [x, run, expected] of [[1, false, 'walk'], [.75, true, 'run'], [.83, true, 'run'],
            [1, true, 'sprint'], [.8, true, 'sprint'], [.73, true, 'run'], [.4, true, 'walk'], [0, false, 'idle']]) {
            const controls = Object.freeze({ x, z: 0, run });
            if (model instanceof AfterHoursModel) model.movePlayer(dt, controls);
            else model.move(dt, controls);
            const actor = structuredClone(model.player);
            for (let i = 0; i < 40; i++) avatar.sync(model.player, dt, controls);
            assert.equal(avatar.animator.animationName, expected, model.constructor.name + '/' + x);
            assert.deepEqual(model.player, actor);
        }
        const diagonal = { x: .7, z: .7, run: true };
        assert.equal(avatar.chooseLocomotionState({ motionState: 'sprint' }, 10, diagonal), 'sprint');
        assert.equal(avatar.chooseLocomotionState({ grounded: false, jumpVelocity: 6 }, 10, diagonal), 'takeoff');
    }
    const input = { x: .7, z: 0, run: true };
    for (const [slug, sideView] of [['helia', true], ['darya', false]]) {
        const avatar = new CanvasCharacterAvatar({ slug, atlas, sideView, image: {} });
        assert.equal(avatar.chooseLocomotionState({ motionState: 'sprint' }, 8, input), 'sprint');
    }
});
