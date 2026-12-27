import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeContour } from '../../../resources/js/game/rendering2d/HeliaContours.js';
import { projectWorldPose } from '../../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { refineAirPose, soleHeight } from '../../../resources/js/game/rendering2d/HeliaAirPose.js';
import { grip } from '../../../resources/js/game/rendering2d/ClassicDetails.js';
import { pocketArc, verticalStride } from '../../../resources/js/game/rendering2d/HeliaStride.js';

const data = JSON.parse(readFileSync(new URL('../../../public/assets/starlight/helia/16.19/world/contours.json', import.meta.url)));
const row = name => data.joints[data.world[name]];
const headings = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
const span = values => Math.max(...values) - Math.min(...values);
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function frame(heading, clip, tick) {
    const name = 'world_' + heading + '_' + clip + '-v1618-' + String(Math.floor(tick)).padStart(2, '0') + (tick % 1 ? '~' : '');
    return projectWorldPose(decodeContour(row(name)), name, row(name.replace(/^world_[a-z]+_/, 'world_e_')));
}

function stride(heading, clip, tick) {
    const pose = frame(heading, clip, tick);
    refineAirPose(pose, null, 0, { amount: 1, drift: 0, clock: 1, airborne: false }, false);
    return pose;
}

test('north and south absorb vertical compression at the hip without displacing either contact or scaling the torso', () => {
    for (const heading of ['n', 's']) for (const gait of ['walk', 'run', 'sprint']) {
        const original = [], heights = [], shift = [];
        for (let t = 0; t < 32; t += .5) {
            const raw = stride(heading, gait, t);
            const pose = verticalStride(raw);
            const floor = soleHeight(raw);
            original.push(floor - raw.collar[1]);
            heights.push(floor - pose.collar[1]);
            shift.push(pose.hip[0] - raw.hip[0]);
            assert.equal(soleHeight(pose), floor);
            assert.ok(Math.abs(distance(pose.hip, pose.collar) - raw.axis) < 1e-6);
            assert.ok(Math.abs(pose.angle) < .055);
            for (const [i, [, , root, knee, foot, roll]] of pose.legs.entries()) {
                const source = raw.legs[i];
                assert.ok(root[1] < knee[1] && knee[1] < foot[1]);
                assert.equal(foot[1], source[4][1]);
                if (foot[1] + 6.85 === floor) {
                    assert.deepEqual(foot, source[4]);
                    assert.equal(roll, source[5]);
                }
            }
            for (const arm of pose.arms) {
                const limb = pocketArc(pose, arm);
                const hand = grip(pose, limb);
                assert.equal(hand.watch, limb[1] === (pose.mirror ? -1 : 1));
                assert.equal(hand.size, 1);
                assert.equal(hand.width, 1.04);
                assert.ok(limb[2][1] < limb[3][1] && limb[3][1] < limb[4][1]);
            }
        }
        assert.ok(span(heights) < span(original) * .55 && span(heights) > 1, heading + gait);
        assert.ok(Math.min(...shift) < -.3 && Math.max(...shift) > .3);
        assert.ok(Math.abs(heights.at(-1) - heights[0]) < .8);
    }
});

test('pocket release follows a reversible arc through subframes and never edits a shared pose', () => {
    for (const heading of headings) for (const clip of ['start', 'run-start', 'sprint-start']) {
        let last;
        for (let n = 0; n <= 16; n++) {
            const a = frame(heading, clip, Math.floor(n / 8));
            const b = frame(heading, clip, Math.floor(n / 8) + 1);
            refineAirPose(a, b, (n % 8) / 8, { amount: .2, drift: 0, clock: 1 }, false);
            const before = structuredClone(a);
            const pose = verticalStride(a);
            const arms = pose.arms.map(arm => pocketArc(pose, arm));
            assert.deepEqual(arms, pose.arms.map(arm => pocketArc(pose, arm)));
            assert.equal(soleHeight(pose), soleHeight(a));
            assert.deepEqual(a, before);
            if (last) for (const [i, arm] of arms.entries()) {
                assert.ok(distance(last[i][3], arm[3]) < 2, heading + clip + ' elbow ' + n);
                assert.ok(distance(last[i][4], arm[4]) < 2, heading + clip + ' hand ' + n);
            }
            last = arms;
        }
    }
});

test('rest, reduced motion, side exposures and combat bypass vertical corrections', () => {
    for (const heading of headings) {
        const original = stride(heading, 'run', 3);
        for (const pose of [frame(heading, 'idle', 0), { ...original, still: true }, { ...original, action: 'arena' }]) {
            assert.equal(verticalStride(pose), pose);
        }
        if (original.view === 'e') assert.equal(verticalStride(original), original);
    }
});

test('the first step clears the floor before transfer and meets the original contact in all eight views', () => {
    for (const heading of headings) for (const gait of ['walk', 'run', 'sprint']) for (const reduced of [false, true]) {
        const clip = gait === 'walk' ? 'start' : gait + '-start';
        const flight = { amount: .5, drift: 0, clock: 0, airborne: false };
        let clearance = 0, last;
        for (let step = 0; step <= 20; step++) {
            const tick = Math.floor(step / 4);
            const pose = frame(heading, clip, tick);
            const next = tick < 5 ? frame(heading, clip, tick + 1) : null;
            refineAirPose(pose, next, step % 4 / 4, flight, reduced);
            const [lead, support] = pose.legs;
            const height = support[4][1] - lead[4][1];
            if (height > 0) {
                assert.equal(soleHeight(pose), support[4][1] + 6.85);
                assert.equal(Math.abs(support[5]), 0);
                clearance = Math.max(clearance, height);
            }
            for (const [i, leg] of pose.legs.entries()) {
                for (const joint of [3, 4]) {
                    assert.ok(distance(leg[joint], leg[joint - 1]) > 5);
                    if (last) assert.ok(distance(leg[joint], last.legs[i][joint]) < 5.5, heading + '/' + clip + '/' + step);
                }
            }
            last = pose;
        }
        assert.ok(clearance > 3.5, heading + '/' + clip);
        const contact = frame(heading, gait, 0);
        refineAirPose(contact, null, 0, flight, reduced);
        assert.deepEqual(last.legs, contact.legs);
    }
});
