import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { CLASSIC_PRACTICE_CAST, releasedAsset } from '../../resources/js/game/characters/ReleaseCast.js';
import { leftWrist } from '../../resources/js/game/rendering2d/ClassicDetails.js';
import { frameAt, frameStart, headPlacement, samplePose, sole } from '../../tools/cast/poses.mjs';
import { directions, subjects } from '../../tools/cast/subjects.mjs';
import { benchmarks } from '../../tools/cast/lock.mjs';
import { buildMotion } from '../../tools/cast/timeline.mjs';

const root = resolve(import.meta.dirname,'../..');
const motion = buildMotion();
const expected = 'ainaz amin amirreza arsal dandelox darya elaheh hanna hossein iman kiana marjan matin mobina mohana mojtaba mori negar pezhman rez sadro setayesh sinoo tiam uzudi yalda zohre'.split(' ');

test('the original pair, runner and shared joints are still pinned to the reviewed release',()=>{
    const { references, runner } = benchmarks(resolve(root,'../playable'));
    assert.deepEqual(references.map(a=>a.slug),['helia','hannaneh']);
    assert.ok(motion.groups.runner.keys.every(key=>runner.frames[key]));
    assert.equal(new Set([...references,...subjects].map(actor=>actor.sheetSha256)).size,29);
    assert.equal(subjects.filter(a=>a.master.endsWith('.webp') && !a.master.includes('/')).length,17);
    assert.deepEqual(subjects.filter(a=>a.wings).map(a=>[a.slug,a.wings]),
        [['mojtaba','ember'],['amirreza','ivory'],['uzudi','raven']]);
});

test('the 27 cast studies use independent sources and stay outside both release rosters',()=>{
    assert.deepEqual(subjects.map(row=>row.slug).sort(),expected);
    const sheets = new Set();
    for (const actor of subjects) {
        assert.equal(releasedAsset('characters/'+actor.slug+'/atlas.json',CLASSIC_PRACTICE_CAST),false);
        const bytes=readFileSync(resolve(root,actor.source));
        assert.equal(createHash('sha256').update(bytes).digest('hex'),actor.stripSha256);
        assert.equal(bytes.length,actor.bytes);
        assert.ok(bytes.length<=334360);
        sheets.add(actor.stripSha256);
        JSON.parse(readFileSync(resolve(root,actor.layout)));
        assert.ok(actor.chin>actor.gaze[1] && actor.gaze[0]>84 && actor.gaze[0]<168);
        assert.equal(actor.order.length,8);
        assert.ok(actor.order.every(index=>Number.isInteger(index)&&Math.abs(index)<8));
    }
    assert.equal(sheets.size,expected.length);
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
                    assert.deepEqual(a.eyes,eyes);
                    const h=headPlacement(pose,a);
                    assert.ok(Object.values(h).every(Number.isFinite));
                }
            }
        }
        assert.equal(slots.size,group.spec.frames);
    });
}

test('each selectable guest has three independent transparent sheet assets within the portrait budget', () => {
    const seen = new Set();
    let bytes = 0;
    for (const { slug } of subjects) {
        for (const [name, size] of [['face', 688], ['tile', 176], ['figure', 1230]]) {
            const data = readFileSync(resolve(root, 'tools/cast/cards', slug + '-' + name + '.webp'));
            const id = createHash('sha256').update(data).digest('hex');
            assert.ok(!seen.has(id), slug + ' ' + name);
            seen.add(id);
            assert.equal(data.toString('ascii', 8, 16), 'WEBPVP8X');
            assert.equal(data[20] & 16, 16);
            const width = data.readUIntLE(24, 3) + 1;
            assert.equal(data.readUIntLE(27, 3) + 1, size);
            if (name === 'figure') assert.ok(width > 200 && width <= size);
            else assert.equal(width, size);
            bytes += data.length;
        }
    }
    assert.equal(seen.size, 81);
    assert.ok(bytes < 8 * 1024 * 1024);
});
