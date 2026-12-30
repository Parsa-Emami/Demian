import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import revision from '../../docs/character-standards/cqa-01/classic-motion-353.json' with { type:'json' };
import castRevision from '../../docs/character-standards/cqa-01/classic-motion-354.json' with { type:'json' };
import turnarounds from '../../docs/character-standards/cqa-01/classic-turnaround-355.json' with { type:'json' };
import { heliaFamily, heliaWomen, heliaMen, followsHelia } from '../../tools/cast/motion-family.mjs';
import { subjects } from '../../tools/cast/subjects.mjs';
import { buildMotion } from '../../tools/cast/timeline.mjs';
import { samplePose, frameAt, frameStart } from '../../tools/cast/poses.mjs';
import { accent } from '../../tools/cast/acting.mjs';
import { details } from '../../resources/js/game/rendering2d/ClassicDetails.js';
import { eyelidClosure } from '../../resources/js/game/rendering2d/ClassicActing.js';
import { portraitPose } from '../../resources/js/ui/PlayerPortrait.js';

const motion = buildMotion();
const followers = subjects.filter(a => followsHelia(a.slug));

test('the registered sheets use one motion source without changing the 3.53 reference group', () => {
    assert.deepEqual(heliaWomen,revision.characters);
    assert.deepEqual(heliaMen,Object.keys(castRevision.sheets));
    assert.equal(heliaMen.length,13);
    assert.equal(new Set(heliaFamily).size,29);
    assert.deepEqual(new Set(['helia','hannaneh',...subjects.map(a => a.slug)]),new Set(heliaFamily));
    assert.equal(followers.length,subjects.length);
    assert.equal(followsHelia('unregistered'),false);
    const prior = readFileSync(new URL('../../docs/character-standards/cqa-01/classic-motion-353.json',import.meta.url));
    assert.equal(createHash('sha256').update(prior).digest('hex'),castRevision.priorRevisionSha256);
    const priorCast = readFileSync(new URL('../../docs/character-standards/cqa-01/classic-motion-354.json',import.meta.url));
    assert.equal(createHash('sha256').update(priorCast).digest('hex'),turnarounds.priorRevisionSha256);
    assert.deepEqual(Object.keys(turnarounds.sheets),['hossein']);
    for (const actor of followers) {
        const update = turnarounds.sheets[actor.slug];
        const registration = update ?? castRevision.sheets[actor.slug];
        if (update) {
            assert.equal(actor.master,update.master);
            const reference = readFileSync(new URL('../../'+update.master,import.meta.url));
            assert.equal(createHash('sha256').update(reference).digest('hex'),update.sheetSha256);
            assert.deepEqual(actor.quarter,{ source:'own-back-and-profile' });
        }
        assert.equal(actor.sheetSha256,registration?.sheetSha256 ?? revision.sheets[actor.slug]);
        if (registration) {
            assert.equal(actor.stripSha256,registration.stripSha256);
            assert.deepEqual(actor.gaze,registration.gaze);
            assert.equal(actor.chin,registration.chin);
        }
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
