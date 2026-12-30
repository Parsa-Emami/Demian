import test from 'node:test';
import assert from 'node:assert/strict';
import { REFERENCE_CLIPS } from '../../resources/js/game/combat/CombatReferenceContract.js';
import { subjects } from '../../tools/cast/subjects.mjs';
import { accent, strikeWindow } from '../../tools/cast/acting.mjs';
import { samplePose } from '../../tools/cast/poses.mjs';
import { buildMotion } from '../../tools/cast/timeline.mjs';

const motion=buildMotion();
const channels=['sway','hem','lift','shine','force','hair','swing','fabric'];

test('Cast strike cues align with the enabled contact and recovery frames on both sides',()=>{
    for(const clip of motion.groups.combat.clips) {
        const contact=REFERENCE_CLIPS[clip.name]?.hitboxTimeline?.[0];
        if(!contact) continue;
        const [start,end]=strikeWindow(clip.name);
        let tick=0;
        for(const [index,duration] of clip.ticks.entries()) {
            const {progress}=samplePose(motion,clip,index);
            assert.equal(progress>=start&&progress<end,tick>=contact.from&&tick<contact.until,clip.name+' @ '+tick);
            tick+=duration;
        }
    }
});

test('Cast cloth and hair respond to the pose without changing the registered joints or reduced-motion holds',()=>{
    for(const [mode,action] of [['runner','hard-landing'],['world','run'],['world','turn'],['combat','heavy'],['combat','victory']]) {
        for(const clip of motion.groups[mode].clips.filter(row=>row.name===action)) {
            const frames=clip.frames.map((_,i)=>samplePose(motion,clip,i));
            for(const actor of subjects) {
                const flow=new Set();
                for(const pose of frames) {
                    const moving=accent(actor,pose);
                    const still=accent(actor,{...pose,still:true});
                    assert.equal(moving.legs,pose.legs);
                    assert.equal(moving.arms,pose.arms);
                    assert.equal(moving.collar,pose.collar);
                    for(const name of channels) {
                        assert.ok(Number.isFinite(moving[name]),name+' '+pose.key);
                        assert.equal(still[name],0);
                    }
                    flow.add(moving.sway);
                }
                assert.ok(flow.size>1);
                if(clip.loop) {
                    const first=accent(actor,frames[0]);
                    const last=accent(actor,{...frames[0],progress:1});
                    for(const name of channels) assert.ok(Math.abs(first[name]-last[name])<1e-8);
                }
            }
        }
    }
});
