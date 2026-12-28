import assert from 'node:assert/strict';
import test from 'node:test';
import contours from '../../public/assets/starlight/helia/16.19/world/contours.json' with { type: 'json' };
import atlas from '../../public/assets/characters/hannaneh/dino-run-v16/atlas.json' with { type: 'json' };
import { decodeContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { projectArenaPose, projectWorldPose } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { turnaroundPose } from '../../resources/js/game/rendering2d/HeliaTurnaround.js';
import { hannanehPose } from '../../resources/js/game/rendering2d/HannanehBody.js';
import { paintClassicActing } from '../../resources/js/game/rendering2d/ClassicActing.js';
import { fabricLight, grip } from '../../resources/js/game/rendering2d/ClassicDetails.js';
import { bindStageContext } from '../../resources/js/game/rendering2d/StageSurface.js';
import { runnerFrame } from '../../resources/js/game/games/dino-run/RunnerContact.js';
import { hannanehFoot, runnerPatch } from '../../resources/js/game/games/dino-run/ArcadeLight.js';

const sheet = { naturalWidth: 1920, naturalHeight: 800 };

function compare(pose) {
    const helia = turnaroundPose(pose, sheet);
    const { hair, fabric, swing, ...hannaneh } = hannanehPose(pose);
    assert.deepEqual(hannaneh, helia);
    assert.ok([hair, fabric, swing].every(v => Math.abs(v) <= 1));
    if (pose.still) assert.deepEqual([hair, fabric, swing], [0, 0, 0]);
    for (const arm of hannaneh.arms) {
        const hand = grip(hannaneh, arm, true);
        assert.deepEqual([hand.x, hand.y], arm[4]);
        assert.equal(hand.watch, false);
    }
}

test('all world and arena exposures fit the same joints, raised hands and planted soles for both costumes', () => {
    let vertical = 0, guarded = 0;
    for (const [name, index] of Object.entries(contours.world)) {
        const side = name.replace(/^world_[a-z]+_/, 'world_e_');
        const pose = projectWorldPose(decodeContour(contours.joints[index]), name, contours.joints[contours.world[side]]);
        compare(pose);
        compare({ ...pose, still: true });
        if (hannanehPose(pose).vertical) vertical++;
    }
    for (const facing of Object.values(contours.combat)) for (const [key, [index]] of Object.entries(facing)) {
        const pose = projectArenaPose(decodeContour(contours.joints[index]), key);
        pose.expression = key;
        compare(pose);
        compare({ ...pose, still: true });
        if (key.startsWith('guard-idle_') && hannanehPose(pose).arms.some((arm, i) => arm !== pose.arms[i])) guarded++;
    }
    assert.ok(vertical > 0 && guarded > 0);
});

test('profile focus follows each original brow and releases between attack and recovery', () => {
    function brow(slug, overrides) {
        const lines = [];
        const ctx = {
            save() {}, restore() {}, bezierCurveTo() {}, closePath() {}, ellipse() {}, scale() {}, translate() {},
            createLinearGradient: () => ({ addColorStop() {} }), clip() {}, lineTo() {},
            beginPath() { this.path = []; }, moveTo(...p) { this.path.push(p); },
            quadraticCurveTo(...p) { this.path.push(p); },
            fill() { if (this.fillStyle === '#28131a') lines.push(this.path); },
        };
        paintClassicActing(ctx, slug, { view: 'e', action: 'arena', actionKey: 'downward-attack', phase: 2, ...overrides }, false);
        return lines[0];
    }
    for (const slug of ['helia', 'hannaneh']) {
        const attack = brow(slug);
        const recovery = brow(slug, { phase: 5 });
        const rest = brow(slug, { actionKey: 'guard-idle' });
        assert.deepEqual(attack[0], slug === 'helia' ? [53, 73] : [44, 59]);
        assert.ok(attack[2][3] > recovery[2][3] && recovery[2][3] > rest[2][3]);
        assert.deepEqual(rest, brow(slug, { phase: 7 }));
        assert.deepEqual(rest, brow(slug, { still: true }));
        for (const view of ['s', 'se', 'ne', 'n']) assert.equal(brow(slug, { view }), undefined);
        for (const mood of ['win', 'hurt', 'loss']) assert.equal(brow(slug, { mood }), undefined);
    }
});

test('the garment reflection follows a live stage across direct, staging and mask contexts', () => {
    const stage = { dataset: { stageFinish: 'cinema' } };
    const direct = {}, calls = [];
    const buffer = {
        createLinearGradient(...axis) { calls.push(axis); return { addColorStop() {} }; },
        fill(panel) { assert.equal(panel, shape); },
    };
    const shape = {};
    bindStageContext(direct, stage);
    bindStageContext(buffer, direct);
    fabricLight(buffer, shape, 0, 0, 13, false, 1);
    stage.dataset.stageFinish = 'three';
    fabricLight(buffer, shape, 0, 0, 13, true, 1);
    stage.dataset.stageFinish = 'classic';
    fabricLight(buffer, shape, 0, 0, 13, true, 1);
    assert.equal(calls.length, 2);
    assert.equal(calls[0][0], calls[1][2]);
    assert.equal(calls[0][2], calls[1][0]);
});

test('both runners resolve the same entry, interrupted exit and travel samples without moving reduced-motion frames', () => {
    for (const direction of ['e', 'w']) {
        for (const animationName of ['slide-enter', ...atlas.motion.slideExitClips, 'run', 'sprint', 'slide', 'land']) {
            const animator = { animationName, direction };
            const frames = atlas.animations[animationName].framesByDirection[direction];
            const sample = { frameName: frames[0], nextFrameName: frames[1], progress: .75 };
            const actor = { slug: 'hannaneh', animator, atlas };
            const reference = { ...actor, slug: 'helia' };
            const resolved = new Set();
            for (let tick = 0; tick <= 60; tick++) {
                const depth = tick / 60;
                const frame = runnerFrame(actor, sample, depth, false);
                assert.equal(frame, runnerFrame(reference, sample, depth, false));
                assert.equal(runnerFrame(actor, sample, depth, true), frames[0]);
                resolved.add(frame);
            }
            if (animationName.startsWith('slide-')) assert.equal(resolved.size, 10);
            else assert.deepEqual([...resolved], [frames[1]]);
        }
    }
});

test('Hannaneh support is registered to the boot on both legs with no patch over a gap', () => {
    const marks = [];
    const ctx = { beginPath() {}, fill() {}, save() {}, restore() {}, ellipse(x, y) { marks.push([x, y]); } };
    for (const frame of Object.keys(atlas.frames)) assert.ok(Math.abs(hannanehFoot(frame)) < .3, frame);
    for (const direction of ['e', 'w']) {
        const frames = atlas.animations.run.framesByDirection[direction];
        const actor = { slug: 'hannaneh' };
        const sign = direction === 'e' ? 1 : -1;
        assert.ok(sign * hannanehFoot(frames[0]) > 0);
        assert.ok(sign * hannanehFoot(frames[8]) < 0);
        runnerPatch(ctx, actor, frames[0], 90, 120, 64, false);
        assert.equal(marks.length, 0);
        runnerPatch(ctx, actor, frames[8], 90, 120, 64, true);
        assert.deepEqual(marks.pop(), [90 + 64 * hannanehFoot(frames[8]), 120]);
    }
});
