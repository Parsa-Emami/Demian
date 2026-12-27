import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../../../public/assets/starlight/helia/16.19/world/contours.json' with { type: 'json' };
import { decodeContour } from '../../../resources/js/game/rendering2d/HeliaContours.js';
import { projectWorldPose } from '../../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { refineAirPose, soleHeight } from '../../../resources/js/game/rendering2d/HeliaAirPose.js';
import { shapeTravel } from '../../../resources/js/game/rendering2d/HeliaTravel.js';
import { verticalStride, pocketArc } from '../../../resources/js/game/rendering2d/HeliaStride.js';
import { fabricAxis } from '../../../resources/js/game/rendering2d/HeliaJointFit.js';
import { turnaroundPose } from '../../../resources/js/game/rendering2d/HeliaTurnaround.js';
import { grip } from '../../../resources/js/game/rendering2d/ClassicDetails.js';

const directions = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
const art = { naturalWidth: 1920 };
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const row = key => data.joints[data.world[key]];
const frame = key => projectWorldPose(decodeContour(row(key)), key, row(key.replace(/^world_[a-z]+_/, 'world_e_')));
const exposures = (heading, clip) => Object.keys(data.world).filter(key => key.startsWith('world_' + heading + '_' + clip + '-v')).sort();

function travel(key, next, fraction, reduced) {
    const pose = frame(key);
    const flight = { clock: 1, amount: .75, drift: 0, airborne: pose.inFlight };
    refineAirPose(pose, next && frame(next), fraction, flight, reduced);
    shapeTravel(pose, flight, {});
    pose.still = reduced;
    return pose;
}

test('sleeves keep both elbows clear of the cuffs through each stride, midpoint and wrap', () => {
    for (const heading of directions) for (const gait of ['walk','run','sprint']) for (const reduced of [false,true]) {
        const keys = exposures(heading, gait);
        assert.equal(keys.length, 64);
        let previous;
        for (let i = 0; i <= 2 * keys.length; i++) {
            const index = Math.floor(i / 2);
            const key = keys[index % keys.length];
            const raw = travel(key, keys[(index + 1) % keys.length], (i % 2) / 2, reduced);
            const source = verticalStride(raw);
            const fitted = turnaroundPose(raw, art);
            assert.equal(soleHeight(fitted), soleHeight(raw));
            for (const [j, leg] of fitted.legs.entries()) {
                const before = source.legs[j];
                assert.deepEqual(leg[2], before[2]);
                assert.deepEqual(leg[4], before[4]);
                assert.equal(leg[5], before[5]);
                if (fitted.frontal) {
                    const lift = soleHeight(raw) - 6.85 - leg[4][1];
                    const spread = (leg[3][0] - before[3][0]) * (fitted.rear ? -leg[1] : leg[1]);
                    if (lift < 7) assert.deepEqual(leg[3], before[3]);
                    if (lift > 16) assert.ok(spread > 1.5 && spread < 2.2, key + ' knee clearance');
                }
            }
            for (const [j, arm] of fitted.arms.entries()) {
                const [, sign, shoulder, elbow, hand] = arm;
                const sleeve = pocketArc(source, source.arms[j]);
                assert.deepEqual(shoulder, sleeve[2]);
                assert.deepEqual(hand, sleeve[4]);
                assert.equal(grip(fitted, arm).watch, sign === (raw.mirror ? -1 : 1));
                assert.ok(distance(shoulder, elbow) >= 9, key + ' upper arm');
                assert.ok(distance(elbow, hand) >= 8.6, key + ' forearm');
                if (fitted.frontal) {
                    assert.ok(shoulder[1] < elbow[1] && elbow[1] < hand[1], key + ' hinge');
                    assert.ok((elbow[0] - fitted.hip[0]) * (fitted.rear ? -sign : sign) > 0, key + ' pole');
                }
                if (previous) {
                    const last = previous.arms.find(other => other[1] === sign);
                    assert.ok(distance(elbow, last[3]) < 2, key + ' elbow discontinuity');
                    assert.ok(distance(hand, last[4]) < 2, key + ' hand discontinuity');
                }
            }
            previous = fitted;
        }
    }
});

test('slide preserves the solved shoulders, wrists and grip scale of the traveling character', () => {
    for (const heading of directions) for (const reduced of [false,true]) {
        const run = turnaroundPose(travel(exposures(heading, 'run')[0], null, 0, reduced), art);
        const keys = exposures(heading, 'slide');
        assert.equal(keys.length, 8);
        for (const key of keys) {
            const raw = travel(key, null, 0, reduced);
            const fitted = turnaroundPose(raw, art);
            for (const [i, arm] of fitted.arms.entries()) {
                const fist = grip(fitted, arm);
                const reference = grip(run, run.arms.find(a => a[1] === arm[1]));
                assert.equal(fist.size, reference.size);
                assert.equal(fist.width, reference.width);
                assert.equal(fist.watch, reference.watch);
                for (const j of [2,3,4]) assert.ok(distance(arm[j], raw.arms[i][j]) < 1e-8, key);
                assert.ok(Math.abs(distance(arm[2],arm[3]) - 14.5) < 1e-8);
                assert.ok(Math.abs(distance(arm[3],arm[4]) - 14) < 1e-8);
            }
        }
    }
});

test('fabric highlights wrap the full bend through both knee extremes without saturating the panel', () => {
    for (const sign of [-1,1]) {
        const [left, right] = fabricAxis([0,0], [17 * sign, 10], [0,20], 7);
        assert.ok(left <= -7 && right >= 7);
        assert.ok(left <= -17 * sign - 7 && right >= -17 * sign + 7);
    }
    assert.deepEqual(fabricAxis([0,0], [0,10], [0,20], 7), [-7,7]);
    assert.deepEqual(fabricAxis([0,0], [0,10], [0,0], 7), [-7,7]);
});
