import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runnerSlidePose, runnerBodyPose, runnerProfile } from '../../resources/js/game/rendering2d/HeliaRunnerArms.js';
import { heliaRunnerLandmarks } from '../../resources/js/game/characters/motion/HeliaRunnerLandmarks.js';
import { advanceSlide, runnerFrame, runnerContact } from '../../resources/js/game/games/dino-run/RunnerContact.js';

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

test('the body and projected sole share one 96-unit cell on both facings of all runner actions', () => {
    let count = 0;
    for (const [name,frame] of Object.entries(atlas.frames)) {
        const rig = runnerBodyPose(name,frame);
        if (!rig) continue;
        count++;
        const { front, rear, neck, hip, near, far } = rig;
        assert.equal(front.watch,name.includes('_w_'));
        assert.notEqual(front.watch,rear.watch);
        for (const { shoulder, elbow, hand } of [front,rear]) {
            assert.ok(distance(neck,shoulder) < 4.9,name);
            assert.ok(distance(shoulder,elbow) >= 8 && distance(shoulder,elbow) < 10,name);
            assert.ok(distance(elbow,hand) > 6.8 && distance(elbow,hand) < 10.1,name);
        }
        for (const { knee, foot, angle, floor } of [near,far]) {
            assert.ok(distance(hip,knee) > 8.4 && distance(hip,knee) < 14,name);
            assert.ok(distance(knee,foot) > 8.5 && distance(knee,foot) < 17.5,name);
            const toe = angle < 0 ? -4.5 : 8;
            const bottom = foot[1] + toe * Math.sin(angle) + 4 * Math.cos(angle) + .4;
            assert.ok(Math.abs(bottom - floor) < 1e-8,name);
        }
        assert.ok(Math.abs(Math.max(near.floor,far.floor) - (.94 - runnerContact(name,true)) * 96) < 1e-8,name);
        assert.equal(runnerContact(name,false),0);
    }
    assert.equal(count,360);
});

test('both shoulder and wrist tracks stay continuous through passing, contacts and the stride seam', () => {
    for (const side of ['e','w']) {
        for (const [clip,shoulder,elbow,wrist,foot] of [
            ['walk',1.1,1.8,2.4,3], ['run',3.5,4.6,6,7], ['sprint',5.4,5.7,7,8],
        ]) {
            const keys = atlas.animations[clip].framesByDirection[side];
            let prior = runnerBodyPose(keys.at(-1),atlas.frames[keys.at(-1)]);
            for (const name of keys) {
                const current = runnerBodyPose(name,atlas.frames[name]);
                for (const key of ['front','rear']) {
                    assert.ok(distance(prior[key].shoulder,current[key].shoulder) < shoulder,name);
                    assert.ok(distance(prior[key].elbow,current[key].elbow) < elbow,name);
                    assert.ok(distance(prior[key].hand,current[key].hand) < wrist,name);
                }
                for (const key of ['near','far']) assert.ok(distance(prior[key].foot,current[key].foot) < foot,name);
                prior = current;
            }
        }
    }
});

test('flight handoffs and the slide recovery use the same connected skeleton', () => {
    for (const side of ['e','w']) {
        const route = clip => atlas.animations[clip].framesByDirection[side];
        const body = name => runnerBodyPose(name,atlas.frames[name]);
        for (const [from,to] of [['takeoff','jump'],['jump','fall'],['fall','land']]) {
            assert.deepEqual(body(route(from).at(-1)),body(route(to)[0]));
        }
        const start = body(route('run')[0]);
        for (const action of atlas.motion.slideExitClips) {
            const frames = route(action).map(pose);
            for (const [i,current] of frames.entries()) {
                const next = frames[i+1] ?? start;
                for (const key of ['near','far']) {
                    assert.ok(distance(current[key].knee,next[key].knee) < 3.2,action);
                    assert.ok(distance(current[key].foot,next[key].foot) < 3.3,action);
                    assert.ok(Math.abs(current[key].angle - next[key].angle) < .31,action);
                }
            }
        }
    }
});

test('west sprint keeps its authored profile when the hair is wider than the crown detector', () => {
    const clips = ['sprint','run-to-sprint','run-to-sprint-b'];
    for (const clip of clips) {
        const { e,w } = atlas.animations[clip].framesByDirection;
        for (const name of e) assert.equal(runnerProfile(name,atlas.frames[name]),null);
        for (const name of w) {
            const frame = atlas.frames[name];
            const [, stem, tick] = /^(.*_)(\d+)$/.exec(name);
            const { center, extra } = runnerProfile(name,frame);
            const [head] = heliaRunnerLandmarks[stem][Number(tick)];
            assert.equal(frame.trim.x + center,48 - head / 2);
            assert.ok(extra === 0 || extra === 1);
            assert.ok(frame.trim.y + frame.h + extra >= (.94 - runnerContact(name,true)) * 96 - 1e-8);
        }
    }
});
