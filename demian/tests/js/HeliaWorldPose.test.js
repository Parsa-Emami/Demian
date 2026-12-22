import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { bindContours } from '../../resources/js/game/characters/HeliaStarlight.js';
import { decodeContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { projectArenaPose, projectWorldPose } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { worldCropDensity } from '../../resources/js/game/rendering2d/HeliaNocturne.js';

const root = new URL('../../public/assets/starlight/helia/16.19/world/', import.meta.url);
const data = JSON.parse(readFileSync(new URL('contours.json', root)));
const sheet = JSON.parse(readFileSync(new URL('turnaround.json', root)));
const row = name => data.joints[data.world[name]];
const project = name => projectWorldPose(decodeContour(row(name)), name, row(name.replace(/^world_[a-z]+_/, 'world_e_')));
const names = Object.keys(data.world);
const length = ([x, y], [u, v]) => Math.hypot(u - x, v - y);
const headings = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
const gaits = ['walk', 'run', 'sprint'];

function flexion([, , [a, b], [x, y], [c, d]]) {
    const cross = (x - a) * (d - y) - (y - b) * (c - x);
    const dot = (x - a) * (c - x) + (y - b) * (d - y);
    return Math.atan2(cross, dot) * 180 / Math.PI;
}

function checkStep(pose, next, name, loop) {
    for (const part of ['arms', 'legs']) {
        const arm = part === 'arms';
        for (const [i, limb] of pose[part].entries()) {
            const [, , root, joint, tip] = limb;
            const id = name + ' ' + part + '[' + i + ']';
            const shortest = Math.min(length(root, joint), length(joint, tip));
            const angle = flexion(limb);
            const change = Math.abs(flexion(next[part][i]) - angle);
            assert.ok(shortest >= (arm ? 6 : 5.5), id + ' collapsed to ' + shortest);
            if (pose.frontal) {
                assert.ok(root[1] < joint[1] && joint[1] < tip[1], id);
            } else if (!pose.standing) {
                assert.ok(arm ? angle <= .01 : angle >= -.01, id + ' reversed at ' + angle);
            }
            const limit = loop ? (arm ? 8.25 : 14) : 35;
            assert.ok(Math.min(change, 360 - change) <= limit, id + ' turned by ' + change);
        }
    }
}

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

test('the collar, shoulders and hip span stay rigid in body space through every gait and turn', () => {
    const measured = pose => {
        const [left, right] = pose.arms.map(a => a[2]);
        return [length(pose.hip, pose.collar), length(left, right),
            length(pose.collar, left), length(pose.collar, right),
            length(pose.legs[0][2], pose.legs[1][2])];
    };
    for (const name of names.filter(n => /_(walk|run|sprint|start|stop|turn)(-|$)/.test(n))) {
        const baseline = measured(project(name.replace(/^(world_[a-z]+_).+$/, '$1idle-v1618-00')));
        const pose = project(name);
        measured(pose).forEach((value, i) => assert.ok(Math.abs(value - baseline[i]) < .05, name));
        const source = decodeContour(row(name));
        const contact = p => Math.max(...p.legs.map(leg => leg[4][1]));
        assert.equal(contact(pose), contact(source), name);
    }
});

test('both foot contacts join the same limb poses when starting and stopping in eight directions', () => {
    for (const direction of headings) {
        const frame = (action, i) => project('world_' + direction + '_' + action + '-v1618-' + String(i).padStart(2, '0'));
        for (const gait of gaits) {
            const prefix = gait === 'walk' ? '' : gait + '-';
            const start = i => frame(prefix + 'start', i);
            assert.equal(start(0).standing, true);
            for (const [suffix, tick] of [['stop', 0], ['stop-b', 16]]) {
                const stop = i => frame(prefix + suffix, i);
                assert.equal(stop(gait === 'sprint' ? 7 : 5).standing, true);
                for (const part of ['arms', 'legs', 'collar', 'hip', 'angle']) {
                    assert.deepEqual(start(5)[part], frame(gait, 0)[part]);
                    assert.deepEqual(stop(0)[part], frame(gait, tick)[part]);
                }
            }
        }
    }
});

test('all eight gait loops keep elbows and knees continuous through midpoints and the wrap', () => {
    for (const direction of headings) {
        for (const gait of gaits) {
            const prefix = 'world_' + direction + '_' + gait + '-v1618-';
            const frames = Array.from({ length: 64 }, (_, i) =>
                prefix + String(i >> 1).padStart(2, '0') + (i % 2 ? '~' : ''));
            const poses = frames.map(project);
            frames.forEach((name, i) => checkStep(poses[i], poses[(i + 1) % poses.length], name, true));
        }
    }
});

test('front and back strides alternate hands without wrist snaps or a collapsed forearm', () => {
    for (const heading of ['n', 's']) {
        for (const gait of gaits) {
            const prefix = 'world_' + heading + '_' + gait + '-v1618-';
            const poses = Array.from({ length: 64 }, (_, i) =>
                project(prefix + String(i >> 1).padStart(2, '0') + (i % 2 ? '~' : '')));
            const lead = poses.map(p => p.arms[0][4][1] - p.arms[1][4][1]);
            const excursion = gait === 'walk' ? 5 : 7;
            assert.ok(Math.max(...lead) > excursion && Math.min(...lead) < -excursion, prefix);
            poses.forEach((pose, tick) => {
                const next = poses[(tick + 1) % poses.length];
                for (const [i, [, , , elbow, hand]] of pose.arms.entries()) {
                    assert.ok(length(hand, elbow) >= 7.5, prefix + tick);
                    assert.ok(length(hand, next.arms[i][4]) < 1, prefix + tick);
                }
            });
        }
    }
});

test('starts, stops on either foot and changes of speed keep the same bending direction', () => {
    const clips = names.filter(n => /-(start|stop|to-sprint|to-run)-|_(start|stop)-/.test(n));
    const tracks = new Set();
    for (const name of clips) {
        const prefix = name.slice(0, -2);
        tracks.add(prefix);
        const next = prefix + String(Number(name.slice(-2)) + 1).padStart(2, '0');
        checkStep(project(name), project(row(next) ? next : name), name, false);
    }
    assert.equal(tracks.size, 15 * headings.length);
});

test('short poses retain a visible joint and arena corrections preserve authored targets', () => {
    const check = (pose, name) => {
        for (const limb of [...pose.arms, ...pose.legs]) {
            const [, , root, joint, end] = limb;
            assert.ok(Math.min(length(root, joint), length(joint, end)) >= 3, name);
            const max = length(root, end) < 3 ? 168 : 144;
            assert.ok(Math.abs(flexion(limb)) <= max, name);
        }
    };
    for (const name of names) check(project(name), name);
    let seen = 0;
    for (const group of [data.combat, data.jump]) {
        for (const rows of Object.values(group)) {
            for (const [name, [id]] of Object.entries(rows)) {
                const raw = decodeContour(data.joints[id]);
                const pose = projectArenaPose(decodeContour(data.joints[id]));
                check(pose, name);
                for (const part of ['arms', 'legs']) {
                    for (const [i, limb] of pose[part].entries()) {
                        assert.deepEqual(limb.slice(4), raw[part][i].slice(4), name);
                    }
                }
                seen++;
            }
        }
    }
    assert.equal(seen, 1574);
});

test('sprint is legible from both ends of the aisle at the same gait phase', () => {
    for (const heading of ['n', 's']) {
        let travel = 0;
        for (let tick = 0; tick < 32; tick++) {
            const frame = gait => project('world_' + heading + '_' + gait + '-v1618-' + String(tick).padStart(2, '0'));
            const tips = pose => [...pose.arms, ...pose.legs].map(limb => limb[4]);
            const run = tips(frame('run'));
            const sprint = tips(frame('sprint'));
            for (const [i, tip] of sprint.entries()) travel += length(run[i], tip);
        }
        assert.ok(travel / 128 > 2.4, heading);
    }
});

test('hair and fabric carry through either brake contact, reverse and settle exactly at rest', () => {
    for (const heading of headings) for (const gait of gaits) for (const suffix of ['', '-b']) {
        const frame = (action, i) => project('world_' + heading + '_' + action + '-v1618-' + String(i).padStart(2, '0'));
        const contact = frame(gait, suffix ? 16 : 0);
        const brake = i => frame((gait === 'walk' ? '' : gait + '-') + 'stop' + suffix, i);
        const last = gait === 'sprint' ? 7 : 5;
        for (const key of ['follow', 'flutter']) {
            assert.ok(Math.abs(brake(0)[key] - contact[key]) < 1e-10);
            assert.ok(brake(1)[key] > 0);
            assert.ok(Math.abs(brake(last)[key]) < 1e-10);
        }
    }
});

test('impulses displace fabric and reverse hair direction on damage without changing hit targets', () => {
    const row = data.joints[data.combat.left['hit-reaction_1'][0]];
    const sample = key => projectArenaPose(decodeContour(row), key);
    const hit = sample('hit-reaction_1~'), swing = sample('light-1_1~');
    assert.ok(hit.follow < 0 && swing.follow > 0 && hit.flutter > 0);
    assert.deepEqual(hit.arms, swing.arms);
    assert.ok(sample('hit-reaction_7').flutter < 1e-10);
});
