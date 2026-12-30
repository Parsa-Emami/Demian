import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import revision from '../../docs/character-standards/cqa-01/classic-motion-353.json' with { type:'json' };
import { heliaFamily, followsHelia } from '../../tools/cast/motion-family.mjs';
import { subjects } from '../../tools/cast/subjects.mjs';
import { buildMotion } from '../../tools/cast/timeline.mjs';
import { samplePose, frameAt, frameStart } from '../../tools/cast/poses.mjs';
import { accent } from '../../tools/cast/acting.mjs';
import { details } from '../../resources/js/game/rendering2d/ClassicDetails.js';
import { eyelidClosure } from '../../resources/js/game/rendering2d/ClassicActing.js';
import { portraitPose } from '../../resources/js/ui/PlayerPortrait.js';

const motion = buildMotion();
const followers = subjects.filter(a => followsHelia(a.slug));

test('the two original rigs and fourteen individually registered sheets use Helia motion', () => {
    assert.deepEqual(heliaFamily,revision.characters);
    assert.deepEqual(['helia','hannaneh',...followers.map(a => a.slug)],heliaFamily);
    assert.equal(new Set(heliaFamily).size,16);
    assert.equal(subjects.length - followers.length,13);
    for (const actor of followers) {
        assert.equal(actor.sheetSha256,revision.sheets[actor.slug]);
        const bytes = readFileSync(new URL('../../'+actor.source,import.meta.url));
        assert.equal(createHash('sha256').update(bytes).digest('hex'),actor.stripSha256);
    }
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
                    for (const actor of followers) {
                        const result = accent(actor,pose);
                        assert.equal(result.hair,hair);
                        assert.equal(result.fabric,cloth);
                        assert.equal(result.swing,swing);
                        assert.equal(result.eyeClosure,lids);
                        if (reduced) assert.equal(Math.abs(result.sway)+Math.abs(result.hem)+Math.abs(result.shine),0);
                    }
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
            for (const actor of followers) {
                const result = accent(actor,pose);
                assert.equal(result.eyeClosure,eyelidClosure(pose));
                assert.equal(result.key,frame.name);
            }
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
