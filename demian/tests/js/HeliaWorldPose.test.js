import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { bindContours } from '../../resources/js/game/characters/HeliaStarlight.js';
import { decodeContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { projectWorldPose } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { worldCropDensity } from '../../resources/js/game/rendering2d/HeliaNocturne.js';

const root = new URL('../../public/assets/starlight/helia/16.19/world/', import.meta.url);
const data = JSON.parse(readFileSync(new URL('contours.json', root)));
const sheet = JSON.parse(readFileSync(new URL('turnaround.json', root)));
const row = name => data.joints[data.world[name]];
const project = name => projectWorldPose(decodeContour(row(name)), name, row(name.replace(/^world_[a-z]+_/, 'world_e_')));
const names = Object.keys(data.world);

test('lightweight profiles maintain comparable face sampling inside the existing surface and pixel caps', () => {
    for (const [profile, expected] of Object.entries({ lite: 8, entry: 8, compact: 7, runtime: 4, mobile: 4, detail: 3 })) {
        const { frames, cell } = JSON.parse(readFileSync(new URL(profile + '.json', root)));
        const scale = cell / 160, margin = Math.ceil(15 * scale);
        for (const [, , w, h] of Object.values(frames)) {
            const span = Math.max(w, h) + 2 * margin;
            const factor = worldCropDensity(scale, span);
            assert.equal(factor, expected, profile);
            assert.ok(span * factor <= 768);
            assert.ok((w + 2 * margin) * (h + 2 * margin) * factor ** 2 <= 1024 * 1024);
            assert.ok(factor * scale >= 2.2 && factor * scale <= 2.6);
        }
    }
    assert.equal(worldCropDensity(.3125, 256), 3);
});

test('the world uses the supplied turnaround and the supplementary back angle at their pinned sizes', () => {
    const hash = file => createHash('sha256').update(readFileSync(new URL('../../sources/' + file, import.meta.url))).digest('hex');
    assert.equal(hash('helia-v1615/helia.webp'), sheet.source);
    assert.equal(hash('helia-v1619/rear-quarter.webp'), sheet.rear);
    const atlas = { frames: data.world };
    const art = { naturalWidth: sheet.image.width, naturalHeight: sheet.image.height };
    assert.throws(() => bindContours(atlas, data, null, [], { ...art, naturalHeight: 395 }), /turnaround/);
    bindContours(atlas, data, null, [], art);
    assert.equal(atlas.contours.turnaround, art);
});

test('idle poses have straight support legs, fixed heels and the same face when blinking', () => {
    const idle = names.filter(name => /_(idle|ready|blink|breathe)-v/.test(name));
    assert.equal(idle.length, 256);
    for (const name of idle) {
        const pose = project(name);
        assert.equal(pose.standing, true, name);
        assert.equal(pose.blink, /_blink-v1618-0[234]$/.test(name));
        const original = decodeContour(row(name));
        for (const [i, [, , root, knee, foot]] of pose.legs.entries()) {
            assert.deepEqual(foot, original.legs[i][4], name);
            assert.deepEqual(knee, root.map((p, j) => (p + foot[j]) / 2), name);
            if (pose.view === 'e') assert.equal(root[0], foot[0], name);
        }
    }
});

test('all world poses preserve handedness, valid joints and northward swing through the full stride', () => {
    const directions = new Set();
    let seen = 0;
    for (const name of names) {
        const pose = project(name);
        assert.deepEqual(pose.arms.map(a => a[5]), [1, 0]);
        for (const limb of [...pose.arms, ...pose.legs]) {
            assert.ok(limb.slice(2, 5).flat().every(Number.isFinite), name);
        }
        if (!/_(walk|run|sprint)-v/.test(name)) continue;
        directions.add(name.split('_')[1]);
        if (pose.view !== 'n') continue;
        seen++;
        assert.equal(pose.standing, false, name);
        for (const [, sign, shoulder, elbow, hand] of pose.arms) {
            assert.ok(shoulder[1] < elbow[1] && elbow[1] < hand[1], name);
            assert.ok(hand[0] * sign < 0 && Math.abs(hand[0]) < 16, name);
            assert.ok(Math.hypot(hand[0] - elbow[0], hand[1] - elbow[1]) <= 16, name);
        }
    }
    assert.equal(directions.size, 8);
    assert.equal(seen, 192);
});

test('greetings in profile keep the support leg straight while the hand can still wave', () => {
    const greetings = names.filter(name => /^world_(e|w)_(wave|salute)-v/.test(name));
    assert.equal(greetings.length, 32);
    const handHeights = new Set();
    for (const name of greetings) {
        const pose = project(name);
        assert.equal(pose.standing, false, name);
        pose.arms.forEach(arm => handHeights.add(arm[4][1]));
        for (const [, , hip, knee, foot] of pose.legs) {
            assert.equal(hip[0], knee[0], name);
            assert.equal(knee[0], foot[0], name);
        }
    }
    assert.ok(handHeights.size > 6);
});
