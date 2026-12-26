import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import data from '../../public/assets/starlight/helia/16.19/world/contours.json' with { type: 'json' };
import { sampleHeliaFlight, runnerLift, combatLift } from '../../resources/js/game/rendering2d/HeliaFlight.js';
import { refineAirPose } from '../../resources/js/game/rendering2d/HeliaAirPose.js';
import { projectWorldPose } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { decodeContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { grip } from '../../resources/js/game/rendering2d/ClassicDetails.js';

const views = ['s','se','e','ne','n','nw','w','sw'];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function getPose(name) {
    const side = name.replace(/^world_[a-z]+_/, 'world_e_');
    return projectWorldPose(decodeContour(data.joints[data.world[name]]), name, data.joints[data.world[side]]);
}

test('classic travel interpolates connected limbs around each stride including the wrap in eight directions', () => {
    const before = JSON.stringify(data.joints);
    let count = 0;
    for (const action of ['walk','run','sprint','takeoff','jump','hover','fall','land','turn','run-start','run-stop','dash']) {
        const looping = ['walk','run','sprint'].includes(action);
        for (const view of views) {
            const frames = Object.keys(data.world).filter(key => key.startsWith('world_' + view + '_' + action + '-v')).sort();
            assert.ok(frames.length > 0);
            if (looping) assert.equal(frames.length, 64);
            let last;
            for (let i = 0; i < frames.length + Number(looping); i++) {
                const name = frames[i % frames.length];
                const next = frames[i + 1] ?? (looping ? frames[(i + 1) % frames.length] : name);
                for (const t of [0, .25, .5, .75]) {
                    const pose = getPose(name);
                    const phase = (i + t) / frames.length;
                    refineAirPose(pose, getPose(next), t, { amount: 1, clock: phase, drift: Math.sin(2 * Math.PI * phase) }, false);
                    const watches = pose.arms.filter(arm => grip(pose, arm).watch);
                    assert.equal(watches.length, 1, name);
                    assert.equal(watches[0][1], pose.mirror ? -1 : 1, name);
                    for (const group of ['arms','legs']) {
                        const leg = group === 'legs';
                        for (const limb of pose[group]) {
                            const [, sign, root, joint, tip] = limb;
                            for (const size of [distance(root, joint), distance(joint, tip)]) {
                                assert.ok(size > (leg ? 5 : 3) && size < (leg ? 21 : 15), name + ' ' + group + ' ' + size);
                            }
                            if (looping && pose.view === 'e') {
                                const bend = (joint[0]-root[0])*(tip[1]-root[1]) - (joint[1]-root[1])*(tip[0]-root[0]);
                                assert.ok(leg ? bend > 0 : bend < 0, name);
                            }
                            if (last) {
                                const prior = last[group].find(other => other[1] === sign);
                                for (const k of [2,3,4]) {
                                    assert.ok(distance(limb[k], prior[k]) < (looping ? 2 : 5.5), name + ' continuity ' + k);
                                }
                            }
                        }
                    }
                    last = pose;
                    if (i < frames.length) count++;
                }
            }
        }
    }
    assert.equal(count, 8448);
    assert.equal(JSON.stringify(data.joints), before);
});

test('presentation clock handles stops, jumps, pause, multi-pass occlusion and reduced motion without moving the actor', () => {
    const actor = { atlas: { meta: { slug: 'helia' } }, presentationTime: 0, grounded: true,
        state: 'idle', position: { x: 8, z: 9 }, speedValue: 0 };
    const step = (state, speed, ground, count) => {
        let result;
        for (let i = 0; i < count; ++i) {
            Object.assign(actor, { state, grounded: ground, speedValue: speed, presentationTime: actor.presentationTime + 1/60 });
            const snapshot = structuredClone(actor);
            result = sampleHeliaFlight(actor);
            assert.deepEqual(sampleHeliaFlight(actor), result);
            assert.deepEqual(actor, snapshot);
            assert.ok(result.lift >= 0 && result.lift < .14);
        }
        return result;
    };
    assert.equal(step('idle', 0, true, 20).lift, 0);
    const walk = step('walk', 2, true, 32);
    const sprint = step('sprint', 8, true, 32);
    assert.ok(walk.lift > .075 && sprint.lift > walk.lift);
    assert.ok(step('jump', 0, false, 30).lift > .09);
    const fixed = sampleHeliaFlight(actor, 1, true);
    assert.equal(fixed.lift, fixed.amount * .124);
    assert.equal(fixed.drift, 0);
    assert.ok(step('idle', 0, true, 1).lift > 0);
    assert.equal(step('idle', 0, true, 45).lift, 0);
    assert.equal(sampleHeliaFlight({ ...actor, slug: 'hannaneh' }), null);
});

test('runner and arena preserve the physical baseline and disable the visual pulse on request', () => {
    for (let tick = 0; tick < 3600; tick++) {
        assert.equal(runnerLift(tick, false, false, false), 0);
        assert.equal(runnerLift(tick, true, true, false), 0);
        assert.ok(runnerLift(tick, true, false, false) <= .0861);
        if (tick >= 12) assert.equal(runnerLift(tick, true, false, true), .078);
        assert.equal(combatLift(tick, false, false), 0);
        assert.equal(combatLift(tick, true, true), 5);
    }
});

test('legacy illustrated cast parameters cannot select a second runtime style', () => {
    for (const path of ['demian/resources/js/ui/HeliaSelectionPortrait.js', 'demian/resources/js/game/characters/ClassicSubject.js',
        'demian/resources/js/game/games/dino-run/CaspianRenderer.js','engines/Caspian/Preview/index.html',
        'engines/Caspian/Preview/pack.mjs','engines/Caspian/Source/DinoRun59/Private/CaspianMode.cpp']) {
        const source = readFileSync(new URL('../../../' + path, import.meta.url), 'utf8');
        assert.doesNotMatch(source, /castIllustration|IllustratedCast|HeliaMotion|HannanehMotion|demian-cast|higgsfield/i);
    }
});
