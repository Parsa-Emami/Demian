import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runnerSlidePose } from '../../resources/js/game/rendering2d/HeliaRunnerArms.js';
import { heliaRunnerLandmarks } from '../../resources/js/game/characters/motion/HeliaRunnerLandmarks.js';
import { runnerFrame } from '../../resources/js/game/games/dino-run/RunnerContact.js';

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
