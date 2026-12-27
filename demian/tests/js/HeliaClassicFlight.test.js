import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import data from '../../public/assets/starlight/helia/16.19/world/contours.json' with { type: 'json' };
import { sampleHeliaFlight } from '../../resources/js/game/rendering2d/HeliaFlight.js';
import { runnerContact, runnerFrame, advanceSlide } from '../../resources/js/game/games/dino-run/RunnerContact.js';
import { spriteDrawMetrics } from '../../resources/js/game/rendering2d/PixelActorRenderer.js';
import { arrivalSample, refineAirPose, soleHeight, sampleGait } from '../../resources/js/game/rendering2d/HeliaAirPose.js';
import { projectWorldPose } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { decodeContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { dressPose } from '../../resources/js/game/rendering2d/HeliaSilhouette.js';
import { verticalStride } from '../../resources/js/game/rendering2d/HeliaStride.js';
import { grip } from '../../resources/js/game/rendering2d/ClassicDetails.js';

import PixelCamera2D from '../../resources/js/game/rendering2d/PixelCamera2D.js';
import { frameRush } from '../../resources/js/game/games/cafe-rush/CafeRushRenderer.js';
import { RUSH_BOUNDS, RUSH_SPOTS } from '../../resources/js/game/games/cafe-rush/CafeRushMap.js';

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
                    refineAirPose(pose, getPose(next), t, { amount: 1, clock: phase, drift: Math.sin(2 * Math.PI * phase) }, false,
                        looping ? getPose(frames[(i + frames.length - 1) % frames.length]) : null,
                        looping ? getPose(frames[(i + 2) % frames.length]) : null);
                    if (looping) {
                        const foot = pose.legs.reduce((a,b) => a[4][1] > b[4][1] ? a : b);
                        assert.equal(Math.abs(foot[5]), 0, name);
                        assert.equal(soleHeight(pose), foot[4][1] + 6.85);
                    }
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
            assert.equal(result.airborne, !ground);
            assert.ok(result.amount >= 0 && result.amount <= 1);
        }
        return result;
    };
    assert.equal(step('idle', 0, true, 20).amount, 0);
    const walk = step('walk', 2, true, 32);
    const sprint = step('sprint', 8, true, 32);
    assert.ok(walk.amount > .075 && sprint.amount > walk.amount);
    assert.ok(step('jump', 0, false, 30).amount > .09);
    const fixed = sampleHeliaFlight(actor, 1, true);
    assert.ok(fixed.airborne);
    assert.equal(fixed.drift, 0);
    assert.ok(step('idle', 0, true, 1).amount > 0);
    assert.equal(step('idle', 0, true, 45).amount, 0);
    assert.equal(sampleHeliaFlight({ ...actor, slug: 'hannaneh' }), null);
});

test('the sole follows the projected world surface with only physical elevation at every camera scale', () => {
    const actor = { slug: 'helia', atlas: { meta: { slug: 'helia', classicRevision: '17.0' }, contours: { turnaround: {} } }, presentationTime: 0, state: 'run',
        visual: { bob: .2, tilt: .06, y: .22 }, speedValue: 6 };
    for (const pixelsPerUnit of [9.5, 23.625, 48, 77.3]) {
        const camera = { pixelsPerUnit, pixelSnap: false, worldToScreen: () => ({ x: 41.137, y: 458.66 }) };
        for (const jumpHeight of [0, .35, 1.8, .6, 0]) {
            actor.grounded = jumpHeight === 0;
            actor.presentationTime += .1;
            const metrics = spriteDrawMetrics(camera, actor, { w: 160, h: 160 }, { jumpHeight });
            assert.equal(metrics.anchorY, metrics.screen.y - jumpHeight * pixelsPerUnit);
            assert.equal(metrics.anchorX, metrics.screen.x);
            assert.equal(metrics.rotation, 0);
        }
    }
});

test('both runner strides and slide transitions register the visible sole only on contact', () => {
    for (const clip of ['run','sprint','slide','slide-enter','slide-exit','land','run-start','crouch']) {
        for (let i=0; i<32; ++i) {
            const name = 'side_' + clip + '_e_' + String(i).padStart(3, '0');
            const sole = ['run','sprint'].includes(clip) ?
                [180,180,180,180,180,180,180,180,180,clip === 'run' ? 180 : 178,178,176,176,176,178,180][i % 16] : 180;
            assert.equal(runnerContact(name, false), 0);
            assert.ok(Math.abs((.94 - runnerContact(name, true)) * 192 - sole) < 1e-6);
        }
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

test('gait interpolation is bounded through extrema, stationary holds and direction changes', () => {
    for (const [prev, a, b, after] of [[-10,0,1,3],[2,1,-1,50],[-1,0,0,2],[5,4,0,-12]]) {
        for (let i=0; i<=120; i++) {
            const value = sampleGait(prev, a, b, after, i/120);
            assert.ok(value >= Math.min(a,b) && value <= Math.max(a,b));
        }
    }
    assert.equal(sampleGait(1,2,3,4,.5), 2.5);
    assert.ok(sampleGait(0,0,1,2,.25) < .25);
});

test('a short tap reverses the crouch in place and jumping releases it immediately', () => {
    const model = { grounded: true, status: 'running', duck: true };
    const clips = Array.from({length:10}, (_,i) => i);
    const avatar = { slug: 'helia', animator: { animationName: 'slide-enter' },
        atlas: { animations: { 'slide-exit': { framesByDirection: { e: clips } } }, frames: { next: {} } } };
    const exposure = { frameName: 'now', nextFrameName: 'next', progress: .51 };
    const pose = d => runnerFrame(avatar, exposure, d, false);
    let depth = 0;
    const steps = [];
    for (let i=0; i<=15; ++i) {
        steps.push(pose(depth));
        depth = advanceSlide(depth, model, 1/120);
    }
    assert.deepEqual([...new Set(steps)], [...clips].reverse());
    avatar.animator.animationName = 'slide-exit';
    model.duck = false;
    for (let i=0; i<5; ++i) depth = advanceSlide(depth, model, 1/60);
    const released = pose(depth);
    const variants = JSON.parse(readFileSync(new URL('../../../playable/assets/characters/helia/dino-run-v16/atlas.json', import.meta.url))).animations;
    const exits = Object.entries(variants).filter(([name]) => /^slide-exit-\d+$/.test(name));
    assert.equal(exits.length, 7);
    for (const [name, clip] of exits) {
        const phase = { ...avatar, animator: { animationName: name }, atlas: { animations: variants } };
        assert.equal(runnerFrame(phase, exposure, depth, false), clip.framesByDirection.e[released]);
        assert.equal(runnerFrame(phase, exposure, 0, false), clip.framesByDirection.e.at(-1));
        assert.equal(runnerFrame(phase, exposure, 1, false), clip.framesByDirection.e[0]);
    }
    avatar.animator.animationName = 'slide-enter';
    assert.equal(pose(depth), released);
    assert.equal(advanceSlide(depth, {...model, grounded:false}, 1/60), 0);
    assert.equal(runnerFrame(avatar, exposure, depth, true), 'now');
    for (const animationName of ['run','sprint','takeoff','fall','land','hard-landing','slide','crouch']) {
        avatar.animator.animationName = animationName;
        assert.equal(pose(0), 'next');
        assert.equal(runnerFrame(avatar, {...exposure, progress:.49}, 0, false), 'now');
    }
});

test('phone rush framing enlarges Helia while keeping all five stops visible at both extremes', () => {
    for (const [width, height] of [[320,568],[390,844],[412,915],[480,800]]) {
        const camera = new PixelCamera2D({ bounds: RUSH_BOUNDS, viewportWidth: width, viewportHeight: height });
        camera.fitBounds(RUSH_BOUNDS);
        const start = camera.pixelsPerUnit;
        frameRush(camera);
        assert.ok(camera.pixelsPerUnit >= start);
        if (height / width > 1.75) assert.ok(camera.pixelsPerUnit > start);
        for (const x of [-14.7,0,14.7]) {
            camera.jumpTo({ x, z: -29 });
            for (const stop of RUSH_SPOTS) {
                const p = camera.worldToScreen(stop);
                assert.ok(p.x >= 24 && p.x <= width - 24 && p.y > height * .18 && p.y < height * .85, stop.id);
            }
        }
    }
});

test('turning, braking and the last half-step keep continuous timing between native frames', () => {
    for (const view of views) for (const [from, to, expected] of [
        ['turn-v1618-02', 'turn-v1618-03', 2.5],
        ['sprint-stop-v1618-03', 'sprint-stop-v1618-04', 3.5],
        ['sprint-v1618-31~', 'sprint-v1618-00', 31.75],
    ]) {
        const frame = name => getPose('world_' + view + '_' + name);
        const pose = frame(from);
        refineAirPose(pose, frame(to), .5, { amount: 1, clock: 0, drift: 0 }, false);
        assert.equal(pose.phase, expected);
    }
});

test('the last descent follows interpolated physical height and reaches the contact pose in all eight directions', () => {
    const actor = { slug: 'helia', state: 'fall', grounded: false, jumpHeight: 0,
        previousRenderPose: { jumpHeight: .65 } };
    for (const view of views) {
        const key = 'world_' + view + '_fall-v1618-';
        const sample = { frameName: key + '03', nextFrameName: key + '04', progress: .25 };
        let phase = 3;
        for (let i = 0; i <= 32; ++i) {
            const { approach } = sampleHeliaFlight(actor, i / 32);
            assert.equal(sampleHeliaFlight(actor, i / 32, true).approach, approach);
            const exposure = arrivalSample(sample, approach);
            assert.ok(exposure.frameName.startsWith(key) && exposure.nextFrameName.startsWith(key));
            assert.ok(exposure.frameName in data.world && exposure.nextFrameName in data.world);
            const next = parseInt(exposure.frameName.slice(-2), 10) + exposure.progress;
            assert.ok(next > phase && next <= 7);
            phase = next;
        }
        assert.equal(phase, 7);
    }
    assert.equal(sampleHeliaFlight({ ...actor, state: 'jump' }).approach, 0);
    assert.equal(sampleHeliaFlight({ ...actor, grounded: true }).approach, 0);
    assert.equal(sampleHeliaFlight({ ...actor, jumpHeight: undefined }).approach, 0);
});

test('jump poses keep the same grip, left watch and visible ankle separation through the frontal apex', () => {
    for (const view of views) {
        const frame = name => getPose('world_' + view + '_' + name);
        const run = frame('run-v1618-00');
        const hand = grip(run, run.arms[0]);
        for (const name of ['takeoff-v1618-03', 'jump-v1618-03', 'fall-v1618-07', 'land-sprint-v1618-00']) {
            const pose = frame(name);
            refineAirPose(pose, null, 0, { amount: .9, clock: .2, drift: 0, airborne: pose.inFlight }, false);
            for (const arm of pose.arms) {
                const current = grip(pose, arm);
                assert.equal(current.width, hand.width);
                assert.equal(current.size, hand.size);
                assert.equal(current.watch, arm[1] === (pose.mirror ? -1 : 1));
                if (pose.frontal) assert.ok(arm[2][1] < arm[3][1] && arm[3][1] < arm[4][1]);
            }
            if (pose.frontal && pose.action === 'jump') {
                const [a, b] = pose.legs.map(leg => leg[4]);
                assert.ok(Math.abs(a[1] - b[1]) > 6);
                assert.ok(Math.abs(a[0] - b[0]) > 15);
            }
        }
    }
});

test('the first walk exposure releases the knees progressively without shifting the support edge', () => {
    for (const view of views) for (const reduced of [false, true]) {
        const frame = name => getPose('world_' + view + '_' + name);
        const rest = frame('start-v1618-00');
        const start = frame('start-v1618-00');
        const next = frame('start-v1618-01');
        refineAirPose(start, next, 5 / 6, { amount: .1, clock: 0, drift: 0, airborne: false }, reduced);
        const visible = pose => dressPose(verticalStride({ ...pose, still: reduced }));
        const before = visible(rest), after = visible(start);
        for (const index of [0, 1]) {
            const knee = pose => [pose.legs[index][3][0], pose.legs[index][3][1] - soleHeight(pose)];
            assert.ok(distance(knee(after), knee(before)) < 7, view);
        }
        const support = after.legs.find(leg => leg[4][1] + 6.85 === soleHeight(after));
        assert.equal(Math.abs(support[5]), 0);
    }
});
