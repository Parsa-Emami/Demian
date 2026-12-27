import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runnerSlidePose } from '../../resources/js/game/rendering2d/HeliaRunnerArms.js';
import { heliaRunnerLandmarks } from '../../resources/js/game/characters/motion/HeliaRunnerLandmarks.js';
import { advanceSlide, runnerFrame } from '../../resources/js/game/games/dino-run/RunnerContact.js';

const atlas = JSON.parse(readFileSync(new URL('../../../playable/assets/characters/helia/dino-run-v16/atlas.json', import.meta.url)));
const distance = (a,b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function pose(name) {
    const frame = atlas.frames[name];
    const [, stem, tick] = /^(.*_)(\d+)$/.exec(name);
    const facing = stem.includes('_w_') ? -1 : 1;
    const [crown] = heliaRunnerLandmarks[stem][Number(tick)];
    return runnerSlidePose(name,frame,48 + facing * crown / 2 - frame.trim.x);
}

test('Helia keeps the slide collar, elbows and left watch attached at all 184 directional exposures', () => {
    let count = 0;
    for (const [action, clip] of Object.entries(atlas.animations)) {
        if (!action.startsWith('slide')) continue;
        for (const side of ['e','w']) {
            const poses = clip.framesByDirection[side].map(pose);
            for (const [index, current] of poses.entries()) {
                count++;
                assert.equal(current.rear.watch, side === 'e');
                assert.equal(current.front.watch, side === 'w');
                for (const key of ['front','rear']) {
                    const { shoulder, elbow, hand } = current[key];
                    const proximal = distance(shoulder, elbow);
                    const distal = distance(elbow, hand);
                    assert.ok(proximal >= 5.9 && proximal < 10.2);
                    assert.ok(Math.abs(proximal - distal) < 1e-6);
                    assert.ok(distance(current.neck,shoulder) < 4.9);
                    const prior = index ? poses[index - 1] : clip.loop ? poses.at(-1) : null;
                    if (!prior) continue;
                    assert.ok(distance(prior[key].shoulder,shoulder) <= 5.1);
                    assert.ok(distance(prior[key].elbow,elbow) < 5);
                    assert.ok(distance(prior[key].hand,hand) < 5.8);
                }
            }
        }
    }
    assert.equal(count,184);
});

test('every release begins on the held slide and unfolds the planted hand without a wrist swap', () => {
    for (const side of ['e','w']) {
        const held = atlas.animations.slide.framesByDirection[side];
        for (const [i,name] of held.entries()) {
            const exit = atlas.motion.slideExitClips[i];
            const poses = atlas.animations[exit].framesByDirection[side].map(pose);
            assert.deepEqual(poses[0],pose(name));
            assert.equal(poses[0].open,1);
            assert.equal(poses.at(-1).open,0);
            for (let j=1; j<poses.length; ++j) {
                assert.ok(poses[j].open <= poses[j-1].open);
                assert.ok(poses[j].front.hand[1] <= poses[j-1].front.hand[1]);
            }
        }
    }
    const sample = { frameName: atlas.animations.slide.framesByDirection.e[0] };
    const actor = { slug: 'helia', animator: { animationName: 'slide-enter' }, atlas };
    const enter = Array.from({length:61}, (_, i) => runnerFrame(actor,sample,i/60,false));
    actor.animator.animationName = 'slide-exit';
    assert.deepEqual(enter,Array.from({length:61}, (_, i) => runnerFrame(actor,sample,i/60,false)));
    assert.equal(runnerFrame(actor,sample,.1,true), sample.frameName);
    assert.equal(runnerSlidePose(sample.frameName,atlas.frames[sample.frameName],null),null);
    assert.equal(runnerSlidePose('side_run_e_000',atlas.frames[sample.frameName],4),null);
});

test('each entry exposure reverses along the same shoulder arc at either facing and any depth', () => {
    for (const direction of ['e', 'w']) {
        const animator = { direction };
        const actor = { slug: 'helia', animator, atlas };
        const entries = atlas.animations['slide-enter'].framesByDirection[direction];
        for (const [index, frameName] of entries.entries()) {
            const exit = atlas.motion.slideExitClips[index];
            const path = atlas.animations[exit].framesByDirection[direction];
            for (let step = 0; step <= 60; step++) {
                animator.animationName = 'slide-enter';
                const down = runnerFrame(actor, { frameName }, step / 60, false);
                animator.animationName = exit;
                const up = runnerFrame(actor, { frameName: path[0] }, step / 60, false);
                assert.ok(path.includes(up));
                assert.equal(down, up);
                if (step === 60) assert.deepEqual(pose(down), pose(frameName));
            }
        }
    }
});

test('the sampled arm arc bounds shoulder, elbow and wrist travel on entry and every release', () => {
    for (const [hz, shoulder, elbow, hand] of [[30, 9, 10, 13], [60, 6, 6, 8], [120, 5.1, 5, 5.8]]) {
        for (const direction of ['e', 'w']) {
            for (const animationName of ['slide-enter', ...atlas.motion.slideExitClips]) {
                const actor = { slug: 'helia', animator: { animationName, direction }, atlas };
                const clip = atlas.animations[animationName];
                const duck = animationName === 'slide-enter';
                const model = { grounded: true, status: 'running', duck };
                let depth = duck ? 0 : 1;
                let previous;
                for (let tick = 0; tick <= Math.ceil(hz / 6); ++tick) {
                    const frames = clip.framesByDirection[direction];
                    const frameName = frames[Math.min(frames.length - 1, Math.floor(tick * clip.fps / hz))];
                    const current = pose(runnerFrame(actor, { frameName }, depth, false));
                    if (previous) for (const key of ['front', 'rear']) {
                        assert.ok(distance(previous[key].shoulder, current[key].shoulder) < shoulder);
                        assert.ok(distance(previous[key].elbow, current[key].elbow) < elbow);
                        assert.ok(distance(previous[key].hand, current[key].hand) < hand);
                    }
                    previous = current;
                    depth = advanceSlide(depth, model, 1 / hz);
                }
            }
        }
    }
});
