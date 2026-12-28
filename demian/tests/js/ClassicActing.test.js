import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../../public/assets/starlight/helia/16.19/world/contours.json' with { type: 'json' };
import { eyelidClosure, paintClassicActing } from '../../resources/js/game/rendering2d/ClassicActing.js';
import { refineAirPose } from '../../resources/js/game/rendering2d/HeliaAirPose.js';
import { decodeContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { projectWorldPose } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';

test('six authored exposures close quickly, hold, and reopen without a cut at the loop', () => {
    const blink = phase => eyelidClosure({ action: 'blink', phase, blink: phase >= 2 && phase <= 4 });
    assert.equal(blink(0), 0);
    assert.ok(0 < blink(1) && blink(1) < 1);
    assert.equal(blink(2), 1);
    assert.equal(blink(2.5), 1);
    assert.ok(blink(3) < 1 && blink(3) > blink(4));
    assert.ok(blink(4) > 0);
    assert.equal(blink(5), 0);
    assert.equal(eyelidClosure({ action: 'blink', phase: 2, blink: true, still: true }), 0);
});

test('the 120 ms moving blink never changes a joint or appears on a jump', () => {
    function poseAt(action, clock, reduced = false) {
        const name = 'world_e_' + action + '-v1618-03';
        const row = data.joints[data.world[name]];
        const pose = projectWorldPose(decodeContour(row), name, row);
        refineAirPose(pose, null, 0, { clock, amount: .8, drift: 0, airborne: action === 'jump' }, reduced);
        return pose;
    }
    const start = poseAt('run', 3.98);
    assert.equal(eyelidClosure(start), 0);
    for (const hz of [30, 60, 120]) {
        const levels = [];
        for (let frame = 0; frame <= Math.ceil(.12 * hz); frame++) {
            const pose = poseAt('run', 3.98 + frame / hz);
            for (const key of ['arms', 'legs', 'hip', 'collar', 'angle', 'flutter']) assert.deepEqual(pose[key], start[key]);
            levels.push(eyelidClosure(pose));
        }
        assert.equal(levels.at(-1), 0);
        assert.ok(Math.max(...levels) > .9);
        assert.ok(levels.some(level => level > 0 && level < .9));
    }
    assert.equal(eyelidClosure(poseAt('jump', 4.03)), 0);
    assert.equal(eyelidClosure(poseAt('run', 4.03, true)), 0);
});

test('attack focus relaxes during recovery and preserves authored reactions', () => {
    const pose = { action: 'arena', actionKey: 'heavy-attack', phase: 2 };
    assert.equal(eyelidClosure(pose), .25);
    assert.equal(eyelidClosure({ ...pose, phase: 5 }), .125);
    assert.equal(eyelidClosure({ ...pose, phase: 7 }), 0);
    assert.equal(eyelidClosure({ ...pose, actionKey: 'guard' }), 0);
    for (const mood of ['win', 'loss', 'hurt']) assert.equal(eyelidClosure({ ...pose, mood }), 0);
});

test('all ten cuts keep their roots, reverse the light and stop moving in reduced motion', () => {
    function sample(slug, view, reversed, flow, still) {
        const roots = [], curves = [], colors = [], glints = [];
        const ctx = {
            beginPath() {}, save() {}, restore() {},
            moveTo(...p) { roots.push(p); },
            bezierCurveTo(...p) { curves.push(p); },
            fill() { colors.push(this.fillStyle); },
            ellipse(...p) { glints.push(p); },
        };
        paintClassicActing(ctx, slug, { view, still, flutter: Math.abs(flow) }, reversed, flow);
        return { roots, curves, colors, glints };
    }
    for (const slug of ['helia', 'hannaneh']) for (const [view, count] of Object.entries({s: 2, se: 2, e: 1, n: 0, ne: 0})) {
        const rest = sample(slug, view, false, 0, false);
        const reverse = sample(slug, view, true, 0, false);
        const wind = sample(slug, view, false, 1, false);
        assert.equal(rest.glints.length, count);
        assert.deepEqual(rest.roots, wind.roots);
        assert.notDeepEqual(rest.curves, wind.curves);
        assert.equal(rest.colors[0], reverse.colors[2]);
        assert.equal(rest.colors[2], reverse.colors[0]);
        assert.notEqual(rest.colors[0], rest.colors[2]);
        assert.deepEqual(rest, sample(slug, view, false, 1, true));
    }
});
