import assert from 'node:assert/strict';
import test from 'node:test';
import revision from '../../docs/character-standards/cqa-01/classic-motion-353.json' with { type:'json' };
import { CLASSIC_PRACTICE_CAST } from '../../resources/js/game/characters/ReleaseCast.js';
import { buildMotion } from '../../tools/qa/helia_timeline.mjs';
import { samplePose, frameAt, frameStart } from '../../tools/qa/helia_poses.mjs';
import { details } from '../../resources/js/game/rendering2d/ClassicDetails.js';
import { eyelidClosure } from '../../resources/js/game/rendering2d/ClassicActing.js';
import { portraitPose } from '../../resources/js/ui/PlayerPortrait.js';

const motion = buildMotion();

test('the pair keeps the 3.53 reference sheets and timing', () => {
    assert.deepEqual(CLASSIC_PRACTICE_CAST, revision.characters);
    assert.deepEqual(revision.characters, ['helia', 'hannaneh']);
    assert.equal(revision.ownerApprovalTransferred, false);
});

test('every exposure keeps the registered hair, garment, secondary motion and blink clocks', () => {
    assert.equal(motion.tickRate,60);
    for (const [group,n] of Object.entries({world:376,runner:76,combat:84})) {
        const { clips } = motion.groups[group];
        assert.equal(clips.length,n);
        for (const clip of clips) {
            for (const index of clip.frames.keys()) {
                assert.equal(frameAt(clip,frameStart(clip,index)),index);
                for (const reduced of [false,true]) {
                    const pose = Object.freeze(samplePose(motion,clip,index,reduced));
                    const { hair, cloth, swing } = details(pose,reduced);
                    const lids = eyelidClosure(pose);
                    assert.ok(lids >= 0 && lids <= 1);
                    assert.equal(pose.hair, hair);
                    assert.equal(pose.fabric, cloth);
                    assert.equal(pose.swing, swing);
                    if (reduced) assert.equal(Math.abs(pose.follow) + Math.abs(pose.flutter), 0);
                }
            }
        }
    }
});

test('steering, short cues and idle blink in portrait-only games use the same head exposures', () => {
    const state = { clock:0, cue:0, turn:0 };
    const samples = new Set();
    const { world } = motion.groups;
    const keys = new Map(world.keys.map((key,i) => [key,i]));
    const hold = steering => {
        for (let tick=0; tick<300; tick++) {
            const frame = portraitPose(state,1/60,steering);
            if (!frame) continue;
            const index = keys.get(frame.name);
            const clip = world.clips.find(c => c.frames.includes(index));
            assert.ok(clip,frame.name);
            const pose = samplePose(motion,clip,clip.frames.indexOf(index));
            assert.equal(pose.key,frame.name);
            assert.ok(Number.isFinite(eyelidClosure(pose)));
            samples.add(clip.direction+'/'+clip.name);
        }
    };
    hold(1);
    hold(-1);
    for (const direction of [-1,1]) {
        Object.assign(state,{ cue:.62, direction });
        hold(null);
    }
    for (const key of ['s/blink','s/idle','se/run','sw/run','se/walk','sw/walk']) assert.ok(samples.has(key),key);
});
