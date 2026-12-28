import test from 'node:test';
import assert from 'node:assert/strict';
import reference from '../../../playable/assets/characters/helia/helia-atlas-v16-detail.json' with { type: 'json' };
import subject from '../../public/assets/characters/hannaneh/hannaneh-atlas-v16-detail.json' with { type: 'json' };
import contours from '../../public/assets/starlight/helia/16.19/world/contours.json' with { type: 'json' };
import { bindClassicFrames } from '../../resources/js/game/characters/ClassicFrames.js';
import { sampleHeliaFlight } from '../../resources/js/game/rendering2d/HeliaFlight.js';
import { drawHeliaAirPose } from '../../resources/js/game/rendering2d/HeliaAirPose.js';
import ViewerMotion from '../../resources/js/ui/ViewerMotion.js';

const texture = { naturalWidth: 1920, naturalHeight: 800 };
const { atlas } = bindClassicFrames(subject, { slug: 'hannaneh', data: contours, turnaround: texture });
const headings = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'];

test('the same input reaches the same exposure, takeoff, turn and planted stop in both studios', () => {
    for (const [sector, direction] of headings.entries()) {
        const pair = [reference, atlas].map(a => new ViewerMotion({ slug:a.meta.slug, atlas:a, image:texture }));
        for (const viewer of pair) viewer.turn(direction, sector);
        const tick = (viewer, i) => {
            if (i === 42) viewer.jump();
            if (i === 103) viewer.turn(headings[(sector + 3) % 8], sector + 3);
            viewer.gait = i < 22 ? 'walk' : i < 74 ? 'run' : i < 117 ? 'sprint' : 'idle';
            viewer.step();
            const { animator } = viewer.actor;
            const { track, ...flight } = sampleHeliaFlight(viewer.actor, .47);
            assert.ok(track);
            return { flight, direction:animator.direction, sample:animator.sample(.47), height:viewer.height };
        };
        for (let i = 0; i < 155; i++) {
            const [a,b] = pair.map(viewer => tick(viewer,i));
            assert.deepEqual(b, a, direction + ' step ' + i);
        }
        assert.equal(pair[1].height, 0);
        assert.equal(pair[1].speed, 0);
    }
});

test('Hannaneh interpolates her own half-step neck anchors and never paints a foreign subject', () => {
    const calls = [];
    const ctx = { save() {}, restore() {}, translate() {}, scale() {} };
    const paintWorld = (_, row, face, factor, combat, world) => calls.push({ row, face, art:world.art });
    const linked = { ...atlas, contours:{ ...atlas.contours, paintWorld } };
    const flight = { clock:0, amount:.9, drift:0, airborne:false };
    for (const direction of headings) {
        for (const gait of ['walk','run','sprint']) {
            const route = atlas.animations[gait].framesByDirection[direction];
            for (const [index, frameName] of route.entries()) {
                const sample = { frameName, nextFrameName:route[(index+1)%route.length], progress:.5 };
                assert.equal(drawHeliaAirPose(ctx, linked, sample, flight, 0, 0, 160, 160, false), true);
                const { row, face, art } = calls.at(-1);
                assert.equal(art, texture);
                assert.equal(row, contours.joints[contours.world[frameName+'~']]);
                const [x,y,side] = subject.frames[frameName].midNeck;
                assert.equal(face.side, side);
                assert.ok(Math.hypot(face.x-x/100, face.y-y/100) < 1e-8);
            }
        }
    }
    assert.equal(calls.length, 768);
    assert.equal(sampleHeliaFlight({ atlas, slug:'other' }), null);
    assert.equal(sampleHeliaFlight({ atlas:subject, slug:'hannaneh' }), null);
    assert.equal(drawHeliaAirPose(ctx, subject, {}, flight, 0, 0, 160, 160, true), false);
});
