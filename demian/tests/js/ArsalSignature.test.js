import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitHeliaRunner } from '../../resources/js/game/characters/motion/HeliaRunnerFit.js';
import { buildMotion } from '../../tools/cast/timeline.mjs';
import { samplePose } from '../../tools/cast/poses.mjs';
import { accent } from '../../tools/cast/acting.mjs';
import { subjects } from '../../tools/cast/subjects.mjs';
import { arsalSlide } from '../../tools/cast/arsal-slide.mjs';
import { arsalTiePoint } from '../../tools/cast/arsal-garment.mjs';
import revision from '../../docs/character-standards/cqa-01/arsal-3.57.0.json' with { type:'json' };

const arsal = subjects.find(a => a.slug === 'arsal');
const motion = buildMotion();
function frame(name, dir, index, still) {
    const clip = motion.groups.runner.clips.find(c => c.name === name && c.direction === dir);
    const pose = accent(arsal, fitHeliaRunner(samplePose(motion, clip, index, still)));
    return arsalSlide(pose);
}

test('Arsal retains eight directional views and places both lenses over his own measured eyes', () => {
    assert.equal(revision.assets[arsal.source], arsal.stripSha256);
    assert.deepEqual(revision.identity.eyes, arsal.gaze);
    assert.equal(new Set(arsal.slotSources).size, 8);
    for (const dir of ['e','w']) {
        const p = frame('slide', dir, 0, false);
        const [[x,y],[other,level]] = arsal.lids[p.facing];
        assert.equal((other-x)*p.side, 40);
        assert.equal(y, level);
    }
});

test('Arsal layers affect the runner slide only and preserve the complete Helia skeleton', () => {
    for (const still of [false,true]) for (const clip of motion.groups.runner.clips) {
        for (const index of clip.frames.keys()) {
            const p = accent(arsal, fitHeliaRunner(samplePose(motion, clip, index, still)));
            const before = structuredClone(p);
            const next = arsalSlide(p);
            assert.deepEqual(p, before);
            if (!p.action.startsWith('slide')) {
                assert.equal(next, p);
                continue;
            }
            const { arsalSlide:amount, arsalDrift, salute, shades, reflection, ...rig } = next;
            assert.deepEqual(rig, before);
            for (const n of [amount,salute,shades,reflection]) assert.ok(n>=0 && n<=1, p.key);
            assert.ok(Math.abs(arsalDrift)<=1);
            if (still) {
                assert.equal(Math.abs(arsalDrift), 0);
                assert.equal(reflection, 0);
            }
            const [x,y] = arsalTiePoint(arsal,next);
            assert.ok(Math.abs(x)<80 && y<=-2.99 && y>-150, p.key);
        }
    }
    for (const group of ['world','combat']) {
        for (const clip of motion.groups[group].clips) {
            const p = samplePose(motion, clip, 0);
            assert.equal(arsalSlide(p), p);
        }
    }
});

test('all eight interrupted slides inherit the current tie pose and settle before running again', () => {
    for (const dir of ['e','w']) for (const still of [true,false]) {
        for (let index=0; index<8; index++) {
            const hold = frame('slide', dir, index, still);
            const exit = index===7 ? 'slide-exit' : 'slide-exit-'+index;
            const first = frame(exit, dir, 0, still);
            for (const key of ['arsalSlide','arsalDrift','salute','shades','reflection'])
                assert.equal(first[key], hold[key], exit+' '+key);
            assert.equal(hold.salute, 1);
            const [x,y] = arsalTiePoint(arsal, hold);
            assert.ok(x>hold.collar[0]+10 && y<hold.arms[1][4][1]-4);
            const end = frame(exit, dir, 9, still);
            for (const key of ['arsalSlide','arsalDrift','salute','shades','reflection'])
                assert.equal(Math.abs(end[key]), 0);
        }
    }
});
