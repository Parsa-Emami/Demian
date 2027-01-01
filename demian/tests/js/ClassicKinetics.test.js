import assert from 'node:assert/strict';
import test from 'node:test';
import { kineticPose, impulse, twoBone } from '../../resources/js/game/rendering2d/ClassicKinetics.js';
import { classicRunnerPose } from '../../resources/js/game/characters/motion/ClassicRunnerMotion.js';
import { buildMotion } from '../../tools/qa/helia_timeline.mjs';
import { samplePose, sole } from '../../tools/qa/helia_poses.mjs';

const motion = buildMotion();

test('every runner exposure keeps its registered eyes, contact height and rooted stance', () => {
    let count = 0;
    for (const key of motion.groups.runner.keys) {
        const pose = classicRunnerPose(key);
        const still = classicRunnerPose(key,{ reducedMotion:true });
        assert.deepEqual(pose.head,still.head);
        for (const [i,leg] of pose.legs.entries()) {
            const reference = still.legs[i];
            assert.equal(sole(leg),sole(reference));
            if (reference[4][1] >= still.legs[1-i][4][1]) assert.deepEqual(leg[4],reference[4]);
        }
        if (pose.action === 'slide') {
            assert.ok(Math.abs(Math.max(...pose.arms.map(a=>a[4][1])) + 5.3) < .001);
            count++;
        }
    }
    assert.ok(count >= 16);
});

test('world and arena clips preserve limb targets, finite joints, handedness and reduced poses', () => {
    for (const {clips} of [motion.groups.world, motion.groups.combat]) {
        for (const clip of clips) for (const i of clip.frames.keys()) {
            const referencePose = samplePose(motion, clip, i);
            const p = kineticPose(referencePose);
            const still = samplePose(motion, clip, i, true);
            assert.equal(kineticPose(still),still);
            for (const side of ['arms','legs']) for (const [j,limb] of p[side].entries()) {
                const reference = referencePose[side][j];
                assert.equal(limb[1],reference[1]);
                assert.ok(limb.slice(2,5).flat().every(Number.isFinite));
                if (side==='arms') assert.deepEqual(limb[4],reference[4]);
                else assert.equal(sole(limb),sole(reference));
            }
        }
    }
});

test('the planted strike winds up, releases, rings down on hurt, and settles at rest', () => {
    assert.ok(impulse('heavy',1.5)<0 && impulse('heavy',5)>0);
    assert.ok(impulse('hit-reaction',1)<0 && impulse('hit-reaction',3)>0);
    assert.ok(impulse('hard-landing',1)>impulse('land',1));
    assert.equal(impulse('landing',4),0);
    const arm = [0,-1,[0,0],[3,4],[6,0],false];
    for (const target of [[0,0],[8,0],[12,0]]) {
        const result = twoBone(arm,[0,0],target);
        assert.equal(result[4],target);
        assert.ok(result[3].every(Number.isFinite));
        if (target[0]===8) assert.deepEqual(result[3],[4,3]);
    }
});
