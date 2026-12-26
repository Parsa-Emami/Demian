import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeContour } from '../../../resources/js/game/rendering2d/HeliaContours.js';
import { projectWorldPose } from '../../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { refineAirPose } from '../../../resources/js/game/rendering2d/HeliaAirPose.js';
import { grip } from '../../../resources/js/game/rendering2d/ClassicDetails.js';
import { sleevePose, tailoredOutline } from '../../../resources/js/game/rendering2d/HeliaTailoring.js';

const data = JSON.parse(readFileSync(new URL('../../../public/assets/starlight/helia/16.19/world/contours.json', import.meta.url)));
const row = name => data.joints[data.world[name]];
const sample = name => projectWorldPose(decodeContour(row(name)), name, row(name.replace(/^world_[a-z]+_/, 'world_e_')));
const distance = (a,b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test('one continuous outline per limb at extension, at full flex and at vanishing projection', () => {
    for (const tip of [[0, 27], [13, 14], [-10, 4], [1, 0], [0, 14]]) {
        const commands = [];
        const path = Object.fromEntries(['moveTo', 'quadraticCurveTo', 'bezierCurveTo', 'closePath'].map(op => [op, (...args) => {
            assert.ok(args.every(Number.isFinite));
            commands.push(op);
        }]));
        tailoredOutline(path, [0,0], [0,14], tip, 3.4, 3.7, 3.5);
        assert.equal(commands.filter(cmd => cmd === 'moveTo').length, 1);
        assert.equal(commands.filter(cmd => cmd === 'closePath').length, 1);
        assert.equal(commands.at(-1), 'closePath');
    }
});

test('both sleeves leave the pocket gradually in all eight headings without moving a shoulder, face or foot', () => {
    for (const heading of ['n','ne','e','se','s','sw','w','nw']) {
        for (const clip of ['start','run-start','sprint-start']) {
            const name = 'world_' + heading + '_' + clip + '-v1618-0';
            const a = sample(name + 0), b = sample(name + 1);
            const rest = a.arms.map(arm => sleevePose(a, arm));
            refineAirPose(a, b, .5, { amount: .1, drift: 0, clock: 0 }, false);
            const before = structuredClone(a);
            for (const [i,arm] of a.arms.entries()) {
                const limb = sleevePose(a, arm);
                assert.equal(limb[2], arm[2]);
                assert.ok(distance(limb[3],rest[i][3]) < 3, name + ' elbow');
                assert.ok(distance(limb[4],rest[i][4]) < 3, name + ' wrist');
            }
            assert.deepEqual(a, before);
        }
    }
});

test('north and south preserve the left watch and constant hand size as the foreshortened arm swings', () => {
    for (const heading of ['n','s']) for (const gait of ['walk','run','sprint']) {
        for (let frame = 0; frame < 32; frame++) {
            const p = sample('world_' + heading + '_' + gait + '-v1618-' + String(frame).padStart(2,'0'));
            refineAirPose(p, null, 0, {amount:1, drift:0, clock:1}, false);
            for (const arm of p.arms) {
                const limb = sleevePose(p,arm);
                const hand = grip(p,limb);
                assert.equal(hand.watch, limb[1] === (p.mirror ? -1 : 1));
                assert.equal(hand.size, 1);
                assert.equal(hand.width, 1.04);
                assert.ok(limb[3][1] > limb[2][1] && limb[4][1] > limb[3][1]);
                assert.ok((limb[3][0] - p.hip[0]) * (p.rear ? -limb[1] : limb[1]) > 0);
            }
        }
    }
});
