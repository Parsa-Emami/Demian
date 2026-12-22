import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { hannanehRunnerPose } from '../../resources/js/game/rendering2d/HannanehBody.js';

const atlas = JSON.parse(readFileSync(new URL('../../public/assets/characters/hannaneh/dino-run-v16/atlas.json', import.meta.url)));
const frames = (clip, facing) => atlas.animations[clip].framesByDirection[facing];
const skeleton = ({ hip, angle, arms, legs, collar, follow, flutter }) => ({ hip, angle, arms, legs, collar, follow: +follow.toFixed(12) || 0, flutter: +flutter.toFixed(12) || 0 });
const sample = (name, facing, tick) => skeleton(hannanehRunnerPose(frames(name, facing).at(tick)));

function sole([, , , , foot, roll]) {
    const angle = roll / 1000;
    return foot[1] + 6.85 * Math.cos(angle) + (angle < 0 ? -5.4 : 12) * Math.sin(angle);
}

test('Hannaneh retargets the complete side-view atlas with continuous limb lengths and correct mirrored hands', () => {
    assert.deepEqual(atlas.pivot, { x: .5, y: .94 });
    const keys = Object.keys(atlas.frames);
    assert.equal(keys.length, 708);
    for (const key of keys) {
        const pose = hannanehRunnerPose(key);
        assert.ok(key.startsWith('side_' + pose.action + '_' + (pose.mirror ? 'w' : 'e')), key);
        for (const limb of [...pose.legs, ...pose.arms]) {
            for (const i of [2, 3]) {
                const [x, y] = limb[i];
                const distance = Math.hypot(limb[i + 1][0] - x, limb[i + 1][1] - y);
                assert.ok(distance > 8 && distance < 21.01, key);
            }
        }
        assert.equal(pose.arms[0][1], pose.mirror ? -1 : 1);
        assert.equal(pose.arms[1][1], -pose.arms[0][1]);
        assert.ok(pose.arms.every(arm => arm[5] === false));
        assert.ok(Math.max(...pose.legs.map(sole)) < .001, key);
    }
});

test('32-frame strides in both directions lift and plant on the reference phases with unchanged reduced-motion contacts', () => {
    for (const facing of ['e', 'w']) for (const gait of ['walk', 'run', 'sprint']) {
        const keys = frames(gait, facing);
        assert.equal(keys.length, 32);
        const distinct = new Set();
        for (const [i, key] of keys.entries()) {
            const pose = hannanehRunnerPose(key);
            distinct.add(JSON.stringify([pose.arms, pose.legs]));
            const height = gait !== 'walk' && i % 16 >= 10 && i % 16 <= 14 ? 160 / 96 : 0;
            assert.ok(Math.abs(Math.max(...pose.legs.map(sole)) + height) < .001, key);
            if (i === 0 || i === 16) assert.ok(Math.abs(sole(pose.legs[i / 16])) < .001);
            const still = hannanehRunnerPose(key, { reducedMotion: true });
            assert.deepEqual(still.arms, pose.arms);
            assert.deepEqual(still.legs, pose.legs);
            assert.equal(Math.abs(still.follow) + Math.abs(still.flutter), 0);
        }
        assert.equal(distinct.size, 32);
    }
});

test('Hannaneh joins runner clips at the same contacts for slides, takeoff, landing and speed changes', () => {
    for (const facing of ['e', 'w']) {
        const run = sample('run', facing, 0);
        for (let i = 0; i < 8; i++) {
            const route = i === 7 ? 'slide-exit' : 'slide-exit-' + i;
            assert.equal(frames(route, facing).length, 10);
            assert.deepEqual(sample(route, facing, 0), sample('slide', facing, i));
            assert.deepEqual(sample(route, facing, -1), run);
        }
        for (const [tick, clip] of [[0, 'run-to-sprint'], [16, 'run-to-sprint-b']]) {
            assert.deepEqual(sample(clip, facing, 0), sample('run', facing, tick));
            assert.deepEqual(sample(clip, facing, -1), sample('sprint', facing, tick));
        }
        assert.deepEqual(sample('takeoff', facing, -1), sample('jump', facing, 0));
        assert.deepEqual(sample('jump', facing, -1), sample('fall', facing, 0));
        for (const landing of ['land', 'hard-landing']) {
            assert.deepEqual(sample('fall', facing, -1), sample(landing, facing, 0));
            assert.deepEqual(sample(landing, facing, -1), run);
        }
    }
});

test('rest, turn and celebration retain a distinct rig sample for every authored exposure', () => {
    for (const facing of ['e', 'w']) for (const action of ['idle', 'turn', 'record-break']) {
        const keys = frames(action, facing);
        const signatures = keys.map(key => JSON.stringify(skeleton(hannanehRunnerPose(key))));
        assert.equal(new Set(signatures).size, keys.length, action);
    }
});
