import assert from 'node:assert/strict';
import test from 'node:test';
import { ascent } from './fixtures/lantern-replay.mjs';
import { roofPose } from '../../resources/js/game/games/roofline/RoofPose.js';
import { turnaroundPose } from '../../resources/js/game/rendering2d/HeliaTurnaround.js';
import { cuts, sheetUnit } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { heliaHeadPitch, heliaWrist } from '../../resources/js/game/rendering2d/HeliaLandmarks.js';
import { paintClassicRunner } from '../../resources/js/game/characters/motion/ClassicRunnerMotion.js';
import { accent } from '../../tools/cast/acting.mjs';
import { paint } from '../../tools/cast/paint.mjs';
import { climberPose, headPlacement, samplePose } from '../../tools/cast/poses.mjs';
import { subjects } from '../../tools/cast/subjects.mjs';
import { buildMotion } from '../../tools/cast/timeline.mjs';

const motion = buildMotion();
const close = (x,y) => Math.abs(x-y) < 1e-8;

test('new looks inherit the Helia head, gaze, blink and follow-through before registration', () => {
    const actor = subjects[0];
    const next = { ...actor, slug:'next' };
    for (const group of Object.values(motion.groups)) for (const clip of group.clips) {
        const pose = samplePose(motion,clip,Math.floor(clip.frames.length/2));
        assert.deepEqual(headPlacement(pose,next),headPlacement(pose,actor));
        assert.deepEqual(accent(next,pose),accent(actor,pose));
    }
});

test('every Lantern tick uses the Helia turnaround joints, grip targets and head pitch on all guest strips', () => {
    const modes = new Set();
    function check(state) {
        modes.add(state.mode);
        for (const still of [false,true]) {
            const raw = roofPose(state,'helia',still);
            const expected = turnaroundPose(raw,{naturalWidth:1920});
            const h = cuts[expected.view].cy * sheetUnit;
            for (const actor of subjects) {
                const pose = climberPose(roofPose(state,actor.slug,still));
                const head = headPlacement(pose,actor);
                assert.deepEqual(pose.arms,expected.arms);
                assert.deepEqual(pose.legs,expected.legs);
                assert.deepEqual(pose.hip,expected.hip);
                assert.equal(pose.angle,expected.angle);
                assert.equal(pose.side,expected.mirror ? -1 : 1);
                assert.equal(head.h,h);
                assert.equal(head.x,expected.collar[0]);
                assert.equal(head.y,expected.collar[1]-h);
                assert.equal(head.pitch,heliaHeadPitch(expected,raw.follow));
            }
        }
    }
    const {state} = ascent(check);
    assert.equal(state.mode,'finish');
    for (let age=0; age<=32; age++) check({ ...state, facing:-1, mode:'descend', age });
    assert.deepEqual(modes,new Set(['ground','air','coil','hang','mantle','wall','ladder','descend','finish']));
});

function runnerDraw(actor,pose) {
    const noop = () => {};
    const gradient = () => ({ addColorStop:noop });
    const parts = [];
    let depth = 0;
    const ctx = new Proxy({
        globalAlpha:1, createLinearGradient:gradient, createRadialGradient:gradient,
        getTransform:() => ({a:2,b:0,c:0,d:2}),
        save() { if (++depth===2) parts.push({}); },
        restore() { depth--; },
        translate(x,y) { if (depth===2) parts.at(-1).point ??= [x,y]; },
        rotate(angle) { if (depth===2) parts.at(-1).angle ??= angle; },
        scale(x,y) { if (depth===2) parts.at(-1).scale ??= [x,y]; },
        drawImage() { if (depth===2) parts.at(-1).face = true; },
    }, {get:(obj,key)=>obj[key] ?? noop});
    paint(ctx,actor,{},pose);
    assert.equal(depth,0);
    return parts;
}

test('guest draw calls use the live runner wrist, brace, gaze and foot contacts in both directions', t => {
    const original = globalThis.Path2D;
    globalThis.Path2D = class { constructor() { return new Proxy({}, {get:()=>()=>{}}); } };
    t.after(() => original ? globalThis.Path2D = original : delete globalThis.Path2D);
    const noop = () => {};
    const context = {save:noop,restore:noop,translate:noop,scale:noop};
    const seen = new Set();
    for (const clip of motion.groups.runner.clips) for (const index of clip.frames.keys()) {
        for (const reducedMotion of [false,true]) {
            const sample = samplePose(motion,clip,index,reducedMotion);
            seen.add(sample.key);
            let reference;
            paintClassicRunner(context,{},sample.key,0,0,160,160,(_,p)=>{reference=p;},{state:clip.name,reducedMotion});
            const actors = index===Math.floor(clip.frames.length/2) ? subjects : [subjects[sample.slot%subjects.length]];
            for (const actor of actors) {
                const parts = runnerDraw(actor,sample);
                const label = actor.slug+' '+sample.key;
                const at = ([x,y],angle,match=()=>true) => assert.ok(parts.some(p => p.point
                    && close(p.point[0],x) && close(p.point[1],y) && close(p.angle,angle) && match(p)),label);
                for (const arm of reference.arms) {
                    const wrist = heliaWrist(reference,arm);
                    const open = arm[0]>=0 && reference.runnerPalm;
                    if (open) at(arm[4],wrist.angle*(1-.8*open));
                    else at(arm[4],wrist.angle,p=>p.scale?.[0]===wrist.width && p.scale[1]===wrist.size);
                }
                for (const leg of reference.legs) at(leg[4],leg[5]/1000);
                const head = headPlacement(reference,actor);
                at([head.x,head.y+head.h],head.pitch,p=>p.face);
            }
        }
    }
    assert.equal(seen.size,motion.groups.runner.spec.frames);
});
