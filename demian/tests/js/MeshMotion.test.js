import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMotion } from '../../tools/qa/helia_timeline.mjs';
import { samplePose } from '../../tools/qa/helia_poses.mjs';
import { ascent } from './fixtures/lantern-replay.mjs';
import { roofPose } from '../../resources/js/game/games/roofline/RoofPose.js';
import { motionTime, retargetHelia, sampleClip } from '../../resources/js/game/rendering2d/MeshMotion.js';
import library from '../../resources/js/game/rendering2d/MeshClips.js';
import revision from '../../docs/character-standards/cqa-01/helia-mesh2motion.json' with {type:'json'};
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const motion = buildMotion();
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const check = (name, source) => {
    const timing = motionTime(source);
    assert.ok(timing && library.clips[timing.clip],name);
    const still = { ...source, still:true };
    assert.equal(retargetHelia(still),still);
    const pose = retargetHelia(source);
    const floor = Math.max(...source.legs.map(limb=>limb[4][1]));
    assert.ok(Number.isFinite(pose.angle) && pose.axis>0 && Number.isFinite(pose.nod),name);
    assert.equal(pose.collar,source.collar);
    assert.ok(distance(pose.hip,source.hip)<2.3,name);
    for (const [key,limbs] of [['legs',pose.legs],['arms',pose.arms]]) {
        for (const [i,limb] of limbs.entries()) {
            const before = source[key][i];
            assert.equal(limb[1],before[1]);
            for (let j=2;j<=4;j++) assert.ok(distance(limb[j],before[j])<=5.501,name);
            if (source.action==='climb' || source.action==='arena' || (key==='legs' && before[4][1]===floor)) {
                assert.deepEqual(limb[4],before[4],name);
            }
        }
    }
    return pose;
};

test('all 536 Classic clips use pinned curves without moving support, arena targets or the collar',()=>{
    let exposures=0, clips=0;
    for (const group of Object.values(motion.groups)) {
        for (const clip of group.clips) {
            clips++;
            for (const [i,slot] of clip.frames.entries()) {
                const source=samplePose(motion,clip,i);
                if (source.runner) source.phase=Number(/\d+$/.exec(group.keys[slot])[0]);
                check(group.keys[slot],source);
                exposures++;
            }
        }
    }
    assert.equal(clips,536);
    assert.equal(exposures,6604);
});

test('world and combat keep separate limb tracks with an omitted runner flag',()=>{
    for (const [key,name] of [['world','run'],['combat','light-1']]) {
        const group = motion.groups[key];
        for (const clip of group.clips.filter(item=>item.name===name)) {
            const source = samplePose(motion,clip,3);
            assert.deepEqual({...retargetHelia(source),runner:false},retargetHelia({...source,runner:false}));
        }
    }
    const run = motion.groups.world.clips.find(clip=>clip.name==='run' && clip.direction==='e');
    const pose = samplePose(motion,run,0);
    const pair = limb=>[1,-1].map(side=>[limb[0],side,...limb.slice(2)]);
    const result = retargetHelia({...pose,arms:pair(pose.arms[0]),legs:pair(pose.legs[0])});
    for (const [a,b] of [result.arms,result.legs]) assert.ok(distance(a[3],b[3])>.1);
});

test('Lantern reaches the finish with unmodified grips and foot targets',()=>{
    const {state} = ascent(course=>{
        const source=roofPose(course,'helia');
        source.meshMode=source.action==='climb'?course.mode:source.action;
        source.meshTime=course.mode==='mantle'?course.age/32:course.phase;
        check(course.mode,source);
    });
    assert.equal(state.mode,'finish');
    for (const mode of ['ladder','wall','hang','mantle','descend','driving']) {
        assert.ok(library.clips[motionTime({meshMode:mode,meshTime:.5}).clip]);
    }
});

test('Mesh2Motion sampling closes all loops without a last-frame snap or unbounded interpolation',()=>{
    for (const key of Object.keys(library.clips)) {
        const start=sampleClip(key,0,true);
        assert.deepEqual(sampleClip(key,1,true),start);
        assert.deepEqual(sampleClip(key,-1,true),start);
        assert.deepEqual(sampleClip(key,2,false),library.clips[key].frames.at(-1));
        assert.ok(sampleClip(key,.999999,true).every((v,i)=>Math.abs(v-start[i])<.1));
    }
});

test('identity and new masters retain their independent digests and no approvals transfer',()=>{
    assert.equal(revision.ownerApprovalTransferred,false);
    const hash=file=>createHash('sha256').update(readFileSync(new URL('../../'+file,import.meta.url))).digest('hex');
    assert.equal(hash('sources/helia-v1615/helia.webp'),revision.sourceSheetSha256);
    for (const [name, expected] of Object.entries(revision.masters)) assert.equal(hash(name),expected,name);
    for (const [name, expected] of Object.entries(revision.runtime)) assert.equal(hash('resources/js/game/'+name+'.js'),expected,name);
    for (const [name, meta] of Object.entries(revision.textures)) {
        assert.equal(hash('public/assets/classic/helia/17.0/'+name+'.webp'),meta[3]);
    }
});
