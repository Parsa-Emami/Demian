import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { classicRunnerPose, paintClassicRunner } from '../../resources/js/game/characters/motion/ClassicRunnerMotion.js';
import { fitHeliaRunner } from '../../resources/js/game/characters/motion/HeliaRunnerFit.js';
import { runnerSlidePose } from '../../resources/js/game/rendering2d/HeliaRunnerArms.js';
import { runnerFoot, runnerSupport } from '../../resources/js/game/games/dino-run/ArcadeLight.js';

const atlas = JSON.parse(readFileSync(new URL('../../../playable/assets/characters/helia/dino-run-v16/atlas.json', import.meta.url)));
const keys = Object.keys(atlas.frames);
const sequence = (clip, facing) => atlas.animations[clip].framesByDirection[facing];
const fitted = key => fitHeliaRunner(classicRunnerPose(key), key);
const close = (x, y, key) => assert.ok(Math.abs(x - y) < 1e-6, key + ' ' + x + ' != ' + y);
const unit = 160 / 96;

function geometry({ hip, collar, angle, arms, legs, runnerPalm = 0 }) {
    return { hip, collar, angle, arms, legs, runnerPalm };
}

test('native runner and dressed frames use the same landmarks, boot heights and articulated limits in both modes', () => {
    const ctx = { save() {}, translate() {}, scale() {}, restore() {} };
    const native = { slug: 'hannaneh', atlas: { classicRunner: {} } };
    assert.equal(keys.length, 708);
    for (const key of keys) {
        const base = classicRunnerPose(key);
        const snapshot = structuredClone(base);
        const pose = fitHeliaRunner({ ...base, key });
        assert.deepEqual(base, snapshot);
        assert.equal(fitHeliaRunner(pose), pose);
        assert.deepEqual(pose.head, base.head);
        assert.equal(runnerSupport(native, key), runnerFoot(key));
        for (const reducedMotion of [false, true]) {
            let drawn;
            paintClassicRunner(ctx, {}, key, 7, 10, 160, 160, (_, sample) => { drawn = sample; }, { reducedMotion });
            assert.deepEqual(geometry(drawn), geometry(pose), key);
            if (reducedMotion) assert.equal(Math.abs(drawn.follow) + Math.abs(drawn.flutter), 0);
        }
        for (const [i, row] of pose.legs.entries()) {
            assert.equal(row[4][1], base.legs[i][4][1]);
            assert.equal(row[5], base.legs[i][5]);
        }
        for (const row of [...pose.legs, ...pose.arms]) for (const n of [2, 3]) {
            const length = Math.hypot(row[n][0] - row[n+1][0], row[n][1] - row[n+1][1]);
            assert.ok(length > 8 && length < 21.01, key);
        }
    }
});

test('both sides plant the leading soles at measured Helia boot contacts, including second steps and tucked flight', () => {
    const targets = [
        ['walk','e',3,0,.5], ['walk','w',20,1,1.5],
        ['run','e',2,0,-.5], ['run','w',7,0,-7.5], ['run','e',18,1,-4],
        ['sprint','e',2,0,-7], ['sprint','w',3,0,3.5], ['sprint','e',18,1,-11],
        ['takeoff','e',2,0,-4.5], ['jump','w',2,0,-3], ['jump','e',7,0,-1],
        ['fall','e',3,0,13.5], ['land','w',1,0,6], ['hard-landing','e',2,0,6.5],
    ];
    for (const [action, side, tick, leg, target] of targets) {
        const key = sequence(action, side)[tick];
        const [, , , , [x], roll] = fitted(key).legs[leg];
        const angle = roll / 1000;
        const toe = 3.3 + 8.7 * Math.min(1, Math.max(-1, 5 * angle));
        close(x + toe * Math.cos(angle) - 6.85 * Math.sin(angle), target * unit, key);
    }
});

test('all directional slide entries and releases use the painted Helia shoulders, elbows, palm and handoff', () => {
    const slides = Object.entries(atlas.animations)
        .filter(([clip]) => clip.startsWith('slide'))
        .flatMap(([, animation]) => Object.values(animation.framesByDirection).flat());
    assert.equal(slides.length, 184);
    for (const key of slides) {
        const pose = fitted(key);
        const frame = atlas.frames[key];
        const center = 48 + (pose.mirror ? -1 : 1) * pose.head.center - frame.trim.x;
        const reference = runnerSlidePose(key, frame, center);
        assert.equal(pose.runnerPalm ?? 0, reference.open);
        if (reference.step === 9) continue;
        for (const [i, arm] of [reference.rear, reference.front].entries()) {
            for (const [j, point] of [arm.shoulder, arm.elbow, arm.hand].entries()) {
                const [x, y] = pose.arms[i][j + 2];
                close(x, (point[0] - 48) * unit, key);
                close(y, Math.min(-5.3, (point[1] - 90) * unit), key);
            }
        }
    }
});

test('support fitting maintains every launch, slide, landing and speed seam in either direction', () => {
    for (const side of ['e','w']) {
        const frame = (action, tick) => geometry(fitted(sequence(action, side).at(tick)));
        const run = frame('run', 0);
        for (const [tick, release] of atlas.motion.slideExitClips.entries()) {
            assert.deepEqual(frame('slide', tick), frame(release, 0));
            assert.deepEqual(frame(release, -1), run);
        }
        for (const [tick, clip] of [[0, 'run-to-sprint'], [16, 'run-to-sprint-b']]) {
            assert.deepEqual(frame(clip, 0), frame('run', tick));
            assert.deepEqual(frame(clip, -1), frame('sprint', tick));
        }
        assert.deepEqual(frame('takeoff', -1), frame('jump', 0));
        assert.deepEqual(frame('jump', -1), frame('fall', 0));
        for (const landing of ['land', 'hard-landing']) {
            assert.deepEqual(frame('fall', -1), frame(landing, 0));
            assert.deepEqual(frame(landing, -1), run);
        }
    }
});
