import { retargetHelia } from '../../resources/js/game/rendering2d/MeshMotion.js';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import contours from '../../public/assets/starlight/helia/16.19/world/contours.json' with { type: 'json' };
import runner from '../../../playable/assets/characters/helia/dino-run-v16/atlas.json' with { type: 'json' };
import { classicRunnerPose, runnerHeadAnchor } from '../../resources/js/game/characters/motion/ClassicRunnerMotion.js';
import { fitHeliaRunner } from '../../resources/js/game/characters/motion/HeliaRunnerFit.js';
import { roofPose } from '../../resources/js/game/games/roofline/RoofPose.js';
import { classicEyes } from '../../resources/js/game/rendering2d/ClassicActing.js';
import { grip } from '../../resources/js/game/rendering2d/ClassicDetails.js';
import { drawHannanehRunner, paintHannaneh } from '../../resources/js/game/rendering2d/HannanehClassic.js';
import { decodeContour, paintClimber } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { turnaroundPose } from '../../resources/js/game/rendering2d/HeliaTurnaround.js';
import { cuts, projectArenaPose, projectWorldPose } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { ascent } from './fixtures/lantern-replay.mjs';

const art = { naturalWidth: 1920, naturalHeight: 800 };
const noop = () => {};
const gradient = () => ({ addColorStop: noop });
const original = globalThis.Path2D;
before(() => {
    globalThis.Path2D = class { constructor() { return new Proxy({}, { get: () => noop }); } };
});
after(() => { if (original) globalThis.Path2D = original; else delete globalThis.Path2D; });

function trace(draw) {
    const stack = [], calls = [];
    let part = {}, head;
    const context = new Proxy({
        globalAlpha: 1, createLinearGradient: gradient, createRadialGradient: gradient,
        save() { stack.push(part); part = { depth: stack.length }; },
        restore() { part = stack.pop(); },
        translate(...xy) {
            if (part.point) part.offset ??= xy;
            else { part.point = xy; calls.push(part); }
        },
        rotate(angle) { part.angle ??= angle; },
        scale(...xy) { (part.point ? part : stack.at(-1)).scale ??= xy; },
        drawImage(image, sx, sy, sw, sh, x, y, w, h) {
            if (sy === 0 && sx % 384 === 0) {
                assert.equal(image, art);
                assert.equal(head, undefined);
                head = { part, slot: sx / 384, x, y, w: w * 384 / sw, h };
            }
        },
    }, { get: (obj, key) => obj[key] ?? noop });
    draw(context);
    assert.equal(stack.length, 0);
    assert.ok(head);
    function joint(depth, [x, y], angle) {
        const match = calls.find(p => p.depth === depth && p.point[0] === x && p.point[1] === y && Number.isFinite(p.angle) && (angle === undefined || p.angle === angle));
        assert.ok(match, 'missing joint ' + [x, y]);
        return match;
    }
    function landmarks(pose) {
        const depth = head.part.depth;
        const hands = pose.arms.map(row => joint(depth, row[4], grip(pose, row).angle));
        const parts = [head.part, joint(depth, pose.hip, pose.angle), ...hands, ...pose.legs.map(row => joint(depth, row[4]))];
        return {
            pitch: parts.map(p => p.angle), hands: hands.map(p => p.scale),
            order: calls.filter(p => parts.includes(p)).map(p => parts.indexOf(p)),
        };
    }
    return { head, landmarks };
}

function verify(source, label) {
    const pose = retargetHelia(turnaroundPose(source, art));
    const a = trace(ctx => paintClimber(ctx, source, art));
    const b = trace(ctx => paintHannaneh(ctx, source, art));
    assert.deepEqual(b.landmarks(pose), a.landmarks(pose), label);
    for (const limb of pose.arms) {
        assert.deepEqual(grip(pose, limb, true), { ...grip(pose, limb), watch: false }, label);
    }
    const view = pose.view;
    assert.equal(b.head.slot, ['s', 'se', 'e', 'ne', 'n'].indexOf(view), label);
    assert.deepEqual(b.head.part.point, a.head.part.point, label);
    assert.deepEqual(b.head.part.offset, a.head.part.offset, label);
    const [x, y] = a.head.part.scale;
    assert.deepEqual(b.head.part.scale, [view === 'ne' ? -x : x, y], label);
    assert.equal(b.head.h, cuts[view].cy, label);
    const eyes = classicEyes.hannaneh[view], target = classicEyes.helia[view];
    if (eyes) {
        const center = row => (row[0][0] + row.at(-1)[0]) / 2;
        assert.ok(Math.abs(b.head.x + center(eyes) * b.head.w / 192 - center(target)) < 1e-8, label);
        assert.ok(Math.abs(b.head.y + eyes[0][1] * b.head.h / 138 - target[0][1]) < 1e-8, label);
    }
}

test('Hannaneh paints Helia’s grip, layering, gaze, collar and boot pitch throughout all world and arena clips', () => {
    let count = 0;
    for (const [key, index] of Object.entries(contours.world)) {
        const lateral = contours.joints[contours.world[key.replace(/^world_[a-z]+_/, 'world_e_')]];
        verify(projectWorldPose(decodeContour(contours.joints[index]), key, lateral), key);
        count++;
    }
    for (const family of [contours.combat, contours.jump]) for (const facing of Object.values(family)) {
        for (const [key, [index]] of Object.entries(facing)) {
            verify({ ...projectArenaPose(decodeContour(contours.joints[index]), key), expression: key }, key);
            count++;
        }
    }
    assert.equal(count, 5800);
});

test('both leads draw matching wall, ledge and ladder contacts throughout the Lantern ascent', () => {
    const { state } = ascent(s => {
        for (const still of [false, true]) verify(roofPose(s, 'hannaneh', still), s.mode + ' ' + s.tick);
    });
    assert.equal(state.mode, 'finish');
});

test('all 708 runner frames draw the Helia head anchor, arm and boot transforms including slide recoveries', () => {
    const keys = Object.keys(runner.frames);
    assert.equal(keys.length, 708);
    for (const key of keys) for (const reducedMotion of [false, true]) {
        const pose = fitHeliaRunner(classicRunnerPose(key, { reducedMotion }), key);
        const drawn = trace(ctx => drawHannanehRunner(ctx, art, key, -80, -150.4, 160, 160, { reducedMotion }));
        const { head } = drawn;
        assert.deepEqual(head.part.point, runnerHeadAnchor(pose.head, [142, 168], 40, 27), key);
        assert.equal(head.slot, pose.head.view === 'se' ? 1 : 2, key);
        assert.equal(head.part.angle, pose.head.pitch, key);
        assert.equal(head.h, 27, key);
        assert.ok(Math.abs(head.w - 40) < 1e-8, key);
        const { pitch } = drawn.landmarks(pose);
        const arms = pose.arms.map(([, , , [x, y], [u, v]]) => Math.atan2(x - u, v - y));
        assert.deepEqual(pitch, [pose.head.pitch, pose.angle, ...arms, ...pose.legs.map(row => row[5] / 1000)], key);
    }
});
