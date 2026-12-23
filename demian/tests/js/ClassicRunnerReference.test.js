import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { bindClassicFrames, hasClassicPainter } from '../../resources/js/game/characters/ClassicFrames.js';
import { runnerFrames } from '../../resources/js/game/characters/CharacterFrame.js';
import { CLASSIC_PRACTICE_CAST, LEAD } from '../../resources/js/game/characters/ReleaseCast.js';
import { classicRunnerPose, hasRunnerExposure, runnerHeadAnchor } from '../../resources/js/game/characters/motion/ClassicRunnerMotion.js';
import { heliaRunnerLandmarks } from '../../resources/js/game/characters/motion/HeliaRunnerLandmarks.js';

const read = path => readFileSync(new URL(path, import.meta.url));
const raw = read('../../../playable/assets/characters/helia/dino-run-v16/atlas.json');
const golden = JSON.parse(read('../../docs/character-standards/cqa-01/helia-v1618.json')).profiles.runner;
const reference = JSON.parse(raw);
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, x + ' != ' + y);
const keys = Object.keys(reference.frames);

test('the 708 measurements and both facings belong to the approved Helia Runner atlas', () => {
    assert.equal(createHash('sha256').update(raw).digest('hex'), golden.atlasSha256);
    assert.equal(keys.length, 708);
    assert.equal(Object.values(heliaRunnerLandmarks).flat().length, keys.length);
    for (const key of keys) {
        const frame = reference.frames[key];
        assert.ok(hasRunnerExposure(key));
        const pose = classicRunnerPose(key);
        assert.equal(pose.head.top, frame.trim.y - 90);
        const center = 48 + (pose.mirror ? -1 : 1) * pose.head.center;
        assert.ok(center >= frame.trim.x && center < frame.trim.x + frame.w);
        assert.deepEqual(classicRunnerPose(key, { reducedMotion: true }).head, pose.head);
        if (!pose.mirror && ['run', 'sprint', 'slide', 'jump', 'fall'].includes(pose.action)) {
            assert.equal(pose.head.view, 'se');
            assert.equal(pose.head.pitch, 0);
        }
    }
});

test('different crop sizes and eye positions preserve the three-quarter gaze in the 96px cell', () => {
    for (const key of reference.animations.run.framesByDirection.e.concat(reference.animations.sprint.framesByDirection.e)) {
        const { head } = classicRunnerPose(key);
        const [x, y] = runnerHeadAnchor(head, [142, 168], 40, 27);
        const [hx, hy] = runnerHeadAnchor(head, [161, 174.5], 41, 27);
        close(hx, head.center);
        close(hy, reference.frames[key].trim.y - .94 * 96);
        close(x + (192 - 142) * 40 / 384, hx + (192 - 161) * 41 / 384);
        close(y + 168 * 27 / 276, hy + 174.5 * 27 / 276);
    }
});

test('all rebuilt subjects bind the complete Helia movement table and reject unknown poses', () => {
    const subjects = CLASSIC_PRACTICE_CAST.filter(slug => slug !== LEAD);
    assert.ok(subjects.includes('hannaneh'));
    assert.equal(hasRunnerExposure('side_run_e_032'), false);
    assert.throws(() => classicRunnerPose('side_run_e_032'), /exposure/);
    for (const slug of subjects) {
        assert.ok(hasClassicPainter(slug), slug);
        const source = JSON.parse(read('../../public/assets/characters/' + slug + '/dino-run-v16/atlas.json'));
        assert.deepEqual(source.animations, reference.animations);
        assert.deepEqual(source.pivot, reference.pivot);
        assert.deepEqual(Object.keys(source.frames).sort(), [...keys].sort());
        const { atlas } = bindClassicFrames(source, { slug, turnaround: {} });
        for (const key of keys) {
            assert.ok(runnerFrames.has(atlas.frames[key]));
            assert.ok(!runnerFrames.has(source.frames[key]));
        }
        source.frames.side_run_e_032 = source.frames.side_run_e_000;
        assert.throws(() => bindClassicFrames(source, { slug }), /runner reference/);
    }
});
