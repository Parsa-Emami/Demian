import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../../public/assets/starlight/helia/16.19/world/contours.json' with {type:'json'};
import { decodeContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { projectArenaPose, projectWorldPose } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { dressPose } from '../../resources/js/game/rendering2d/HeliaSilhouette.js';
import { grip } from '../../resources/js/game/rendering2d/ClassicDetails.js';

test('Helia preserves support and has a continuous hem across rest, launch and either braking foot', () => {
    for (const direction of ['e','ne','n','nw','w','sw','s','se']) {
        const frame = (clip,i) => {
            const key = 'world_'+direction+'_'+clip+'-v1618-0'+i;
            const lateral = data.joints[data.world[key.replace(/^world_[a-z]+_/,'world_e_')]];
            const original = projectWorldPose(decodeContour(data.joints[data.world[key]]),key,lateral);
            const pose = dressPose(original);
            assert.deepEqual(pose.legs.map(a=>a[4][1]),original.legs.map(a=>a[4][1]));
            return pose.legs.map(a=>a[4][0]-pose.hip[0]);
        };
        const rest = frame('idle',0);
        for (const prefix of ['','run-','sprint-']) {
            assert.deepEqual(frame(prefix+'start',0),rest);
            for (const stop of ['stop','stop-b']) {
                assert.deepEqual(frame(prefix+stop,prefix==='sprint-'?7:5),rest);
            }
        }
    }
});

test('Helia guards without a collapsed elbow or displaced attack contact across both combat tables', () => {
    let frames = 0, adjusted = 0;
    for (const table of [data.combat,data.jump]) for (const side of ['left','right']) {
        for (const [key,[index]] of Object.entries(table[side])) {
            const original = projectArenaPose(decodeContour(data.joints[index]),key);
            const pose = dressPose(original);
            frames++;
            assert.deepEqual(pose.legs,original.legs);
            for (const [i,arm] of pose.arms.entries()) {
                const prior = original.arms[i];
                assert.deepEqual(arm[2],prior[2]);
                assert.deepEqual(arm[4],prior[4]);
                assert.equal(grip(pose,arm).watch,grip(original,prior).watch);
                if (arm === prior) continue;
                adjusted++;
                for (const end of [2,4]) {
                    const span = Math.hypot(arm[3][0]-arm[end][0],arm[3][1]-arm[end][1]);
                    assert.ok(span>9 && span<19,key);
                }
            }
        }
    }
    assert.equal(frames,1574);
    assert.ok(adjusted>700);
});

test('directional jump cloth follows travel, settles on contact and honors reduced motion', () => {
    const sample = (action,frame,still=false) => dressPose({action:'arena',actionKey:action,phase:frame,
        arms:[],still,follow:0,flutter:0});
    assert.ok(sample('forward',5).follow>0);
    assert.ok(sample('backward',5).follow<0);
    for (const action of ['forward','backward','vertical']) {
        assert.ok(sample(action,5).flutter>.4);
        for (const pose of [sample(action,0),sample(action,11),sample(action,5,true)]) {
            assert.ok(Math.abs(pose.follow)<1e-8 && Math.abs(pose.flutter)<1e-8);
        }
    }
});
