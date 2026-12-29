import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { CLASSIC_PRACTICE_CAST, releasedAsset } from '../../resources/js/game/characters/ReleaseCast.js';
import { leftWrist } from '../../resources/js/game/rendering2d/ClassicDetails.js';
import { frameAt, frameStart, headPlacement, samplePose, sole } from '../../tools/cast/poses.mjs';
import { directions, subjects } from '../../tools/cast/subjects.mjs';
import { buildMotion } from '../../tools/cast/timeline.mjs';

const root = resolve(import.meta.dirname,'../..');
const motion = buildMotion();
const expected = 'ainaz amin amirreza arsal dandelox darya elaheh hanna hossein iman kiana marjan mobina mohana mojtaba mori negar rez sadro setayesh tiam uzudi yalda zohre'.split(' ');

test('the 24 cast studies use independent sources and stay outside both release rosters',()=>{
    assert.deepEqual(subjects.map(row=>row.slug).sort(),expected);
    const sheets = new Set();
    for (const actor of subjects) {
        assert.equal(releasedAsset('characters/'+actor.slug+'/atlas.json',CLASSIC_PRACTICE_CAST),false);
        const bytes=readFileSync(resolve(root,actor.source));
        sheets.add(createHash('sha256').update(bytes).digest('hex'));
        JSON.parse(readFileSync(resolve(root,actor.layout)));
        assert.ok(actor.chin>actor.gaze[1] && actor.gaze[0]>84 && actor.gaze[0]<168);
        assert.equal(actor.order.length,8);
        assert.ok(actor.order.every(index=>Number.isInteger(index)&&Math.abs(index)<8));
    }
    assert.equal(sheets.size,24);
});

for (const [mode,group] of Object.entries(motion.groups)) {
    test(mode+' matches every reference exposure with valid head placement, left wrist and timing',()=>{
        const slots = new Set();
        for (const clip of group.clips) {
            assert.equal(frameAt(clip,frameStart(clip,clip.frames.length)),0);
            for (let i=0;i<clip.frames.length;i++) {
                const pose=samplePose(motion,clip,i);
                const still=samplePose(motion,clip,i,true);
                slots.add(pose.slot);
                assert.equal(frameAt(clip,frameStart(clip,i)),i);
                assert.equal(pose.arms.filter(row=>leftWrist(pose,row)).length,1);
                assert.equal(still.follow,0);
                assert.equal(still.flutter,0);
                for (const row of [...pose.legs,...pose.arms]) assert.ok(row.slice(0,5).flat().every(Number.isFinite));
                assert.ok(directions.includes(pose.heading));
                if (mode==='world') assert.equal(pose.heading,clip.direction);
                if (/^(idle|walk|run|sprint|slide)$/.test(clip.name)) {
                    const support=pose.y+Math.max(...pose.legs.map(sole));
                    assert.ok(support<.001 && support>=-1.67,pose.key+' '+support);
                }
                for (const a of subjects) {
                    const eyes=[(168-a.gaze[0])*384/168,a.gaze[1]*276/a.chin];
                    const h=headPlacement(pose,{...a,eyes});
                    assert.ok(Object.values(h).every(Number.isFinite));
                }
            }
        }
        assert.equal(slots.size,group.spec.frames);
    });
}
