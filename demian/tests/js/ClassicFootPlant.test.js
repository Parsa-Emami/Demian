import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { bindClassicFrames } from '../../resources/js/game/characters/ClassicFrames.js';
import { bindContours, bindFaceArt, bindWorldArt } from '../../resources/js/game/characters/HeliaStarlight.js';
import { characterFrameWorldSize } from '../../resources/js/game/characters/CharacterVisualContract.js';
import CanvasCharacterAvatar from '../../resources/js/game/characters/CanvasCharacterAvatar.js';
import { DIRECTIONS } from '../../resources/js/game/characters/DirectionResolver.js';
import { exposure, fitFootPlant } from '../../resources/js/game/rendering2d/ClassicFootPlant.js';
import { contactOffset } from '../../resources/js/game/rendering2d/SurfaceContact.js';
import { sampleHeliaFlight } from '../../resources/js/game/rendering2d/HeliaFlight.js';
import { decodeContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { projectWorldPose } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { drawHeliaAirPose, refineAirPose, soleHeight } from '../../resources/js/game/rendering2d/HeliaAirPose.js';
import { shapeTravel } from '../../resources/js/game/rendering2d/HeliaTravel.js';

const read = (path, base = '../../public/assets/') => JSON.parse(readFileSync(new URL(base + path + '.json', import.meta.url)));
const world = name => read('starlight/helia/16.19/world/' + name);
const data = world('contours');
const sheet = { naturalWidth: 1920, naturalHeight: 800 };
const image = index => ({ naturalWidth: index.image.width, naturalHeight: index.image.height });
const layout = world('mobile'), faces = world('faces');
const helia = bindFaceArt(bindWorldArt(read('characters/helia/helia-atlas-v16-mobile', '../../../playable/assets/'), layout, image(layout)), faces, image(faces));
bindContours(helia, data, image(faces), faces.anchors, sheet);
const { atlas: hannaneh } = bindClassicFrames(read('characters/hannaneh/hannaneh-atlas-v16-lite'), { slug: 'hannaneh', data, turnaround: sheet });
const gaits = { walk: 16, run: 9, sprint: 8 };
const close = (x,y) => assert.ok(Math.abs(x-y) < 1e-7, x + ' / ' + y);
const spread = values => Math.max(...values) - Math.min(...values);

test('both neck registrations reduce lateral support drift without lifting soles or separating knees', t => {
    let before = 0, after = 0, traces = 0;
    for (const atlas of [helia, hannaneh]) for (const [gait, end] of Object.entries(gaits)) {
        const units = 160 / characterFrameWorldSize(atlas, atlas.display).frameWidth;
        for (const [i, heading] of DIRECTIONS.entries()) for (const support of [0,1]) {
            const frames = atlas.animations[gait].framesByDirection[heading];
            const step = Math.cos(i * Math.PI / 4) * atlas.motion.locomotionProfile.strideLengths[gait] / 32;
            const raw = [], pinned = [];
            for (let tick = 0; tick < 16; tick += .5) {
                const name = frames[16 * support + Math.floor(tick)] + (tick % 1 ? '~' : '');
                const anchor = exposure(atlas, name);
                const face = { side: anchor.side, x: 160 * anchor.x };
                const pose = projectWorldPose(decodeContour(anchor.row), name, anchor.lateral);
                const flight = { amount: 1, clock: 1, drift: 0 };
                refineAirPose(pose, null, 0, flight, false);
                shapeTravel(pose, flight, face);
                const sole = soleHeight(pose);
                const foot = pose.legs.find(leg => leg[1] === face.side * (support ? -1 : 1))[4];
                const distanceX = step * tick;
                const bootX = () => (face.x + face.side * foot[0]) / units + distanceX;
                if (tick < end) raw.push(bootX());
                if (tick === 0) {
                    const first = structuredClone(pose);
                    fitFootPlant(first, face, { gait, heading, support, distanceX, entering: true }, atlas);
                    assert.deepEqual(first, pose);
                }
                fitFootPlant(pose, face, { gait, heading, support, distanceX }, atlas);
                if (tick < end) pinned.push(bootX());
                assert.equal(soleHeight(pose), sole);
                for (const [, , hip, knee, ankle] of pose.legs) for (const joint of [hip, ankle]) {
                    const length = Math.hypot(joint[0] - knee[0], joint[1] - knee[1]);
                    assert.ok(length > 5 && length < 21, name + ' segment ' + length);
                }
            }
            assert.ok(spread(pinned) <= spread(raw) + .001, gait + ' ' + heading + ' ' + support);
            before += spread(raw);
            after += spread(pinned);
            traces++;
        }
    }
    assert.equal(traces, 96);
    assert.ok(after < before * .6);
    t.diagnostic('Mean lateral ankle range in world units over ' + traces + ' stances, ' + (before / traces).toFixed(4) + ' to ' + (after / traces).toFixed(4));
});

test('world snapshots interpolate actual travel from each half-stride crossing and release on turns, stops and jumps', () => {
    for (const atlas of [helia, hannaneh]) for (const hz of [30, 60, 120]) {
        const actor = new CanvasCharacterAvatar({ slug: atlas.meta.slug, atlas, image: sheet, player: true });
        actor.followGroundTravel();
        const sync = (dx, dz, motionState = 'run', grounded = true) => actor.sync({
            x: actor.position.x + dx, z: actor.position.z + dz, speed: Math.hypot(dx,dz) * hz,
            motionState, grounded, travelledDistance: Math.hypot(dx,dz), forward: { x: dx, z: dz },
        }, 1 / hz);
        for (const release of [() => sync(0,0,'idle'), () => sync(0,.05), () => sync(.05,0,'jump',false)]) {
            for (let i = 0; i < hz * 1.3; i++) sync(5 / hz,0);
            const start = sampleHeliaFlight(actor).plant;
            assert.ok(start);
            sync(3 / hz, 1 / hz);
            for (const alpha of [0, .25, .5, 1]) {
                const plant = sampleHeliaFlight(actor, alpha, true).plant;
                close(plant.distanceX, start.distanceX + alpha * 3 / hz);
                assert.deepEqual(plant, sampleHeliaFlight(actor, alpha).plant);
            }
            release();
            assert.equal(sampleHeliaFlight(actor).plant, null);
        }
    }
});

test('contact shadows use both costumes’ own anchors and interpolate through the half exposure', () => {
    for (const heading of DIRECTIONS) for (const gait of Object.keys(gaits)) {
        const frames = helia.animations[gait].framesByDirection[heading];
        for (const index of [0, 4, 15, 16, 20, 31]) {
            const frameName = frames[index], nextFrameName = frames[(index + 1) % 32];
            const sample = { frameName, nextFrameName, progress: .25 };
            const x = contactOffset(hannaneh, sample);
            assert.ok(Math.abs(x - contactOffset(helia, sample)) < .001);
            close(x, .5 * (contactOffset(hannaneh, { frameName }) + contactOffset(hannaneh, { frameName: frameName + '~' })));
            if (index === 4 && heading === 'e') assert.ok(Math.abs(x) > .005);
        }
    }
    assert.equal(contactOffset({}, { frameName: 'absent' }), 0);
});

test('the live painter applies the step once per pass, including reduced motion, and never pins an airborne pose', () => {
    const ctx = { save() {}, restore() {}, translate() {}, scale() {} };
    let position;
    const paintWorld = (context, row, face, factor, combat, view) => {
        const pose = projectWorldPose(decodeContour(row), view.name, view.lateral);
        view.refine(pose);
        position = pose.legs.find(leg => leg[1] === 1)[4];
    };
    const atlas = { ...hannaneh, contours: { ...hannaneh.contours, paintWorld } };
    const frames = atlas.animations.walk.framesByDirection.e;
    const sample = { frameName: frames[4], nextFrameName: frames[5], progress: .75 };
    const plant = { heading: 'e', gait: 'walk', support: 0, distanceX: 3.4 * 4.75 / 32 };
    for (const reduced of [true, false]) {
        const flight = { time: 1, track: {}, clock: 1, drift: 0, amount: .72, plant };
        const draw = overrides => {
            assert.ok(drawHeliaAirPose(ctx, atlas, sample, { ...flight, ...overrides }, 0, 0, 160, 160, reduced));
            return position;
        };
        const [x,y] = draw();
        assert.deepEqual(draw(), [x,y]);
        const longer = { ...plant, distanceX: plant.distanceX + .05 };
        const [a,b] = draw({ plant: longer });
        close(a - x, -.05 * 160 / characterFrameWorldSize(atlas, atlas.display).frameWidth);
        close(y,b);
        assert.deepEqual(draw({ airborne: true }), draw({ airborne: true, plant: longer }));
    }
});
