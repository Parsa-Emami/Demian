import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { heliaHeadPitch } from '../../resources/js/game/rendering2d/HeliaLandmarks.js';
import { publishLobbyArt } from '../../tools/cast/lobby-art.mjs';
import { headPlacement, samplePose } from '../../tools/cast/poses.mjs';
import { subjects } from '../../tools/cast/released-subjects.mjs';
import { directions, subjects as archive } from '../../tools/cast/subjects.mjs';
import { buildMotion } from '../../tools/cast/timeline.mjs';

const root = resolve(import.meta.dirname, '../..');
const digest = path => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
const arsal = subjects.find(actor => actor.slug === 'arsal');
const original = archive.find(actor => actor.slug === 'arsal');

test('the live roster replaces only Arsal and publishes his registered profile strip', t => {
    assert.deepEqual(subjects, archive.map(actor => actor.slug === 'arsal' ? arsal : actor));
    assert.equal(arsal.master, 'sources/arsal-v17/profile/master.webp');
    assert.equal(arsal.source, 'sources/arsal-v17/profile/arsal.webp');
    assert.equal(arsal.layout, 'sources/arsal-v17/profile/layout.json');
    const layout = JSON.parse(readFileSync(resolve(root, arsal.layout), 'utf8'));
    assert.deepEqual(arsal.lids, layout.lids);
    assert.equal(arsal.chin, layout.chin);
    assert.equal(digest(arsal.master), arsal.sheetSha256);
    assert.equal(digest(arsal.source), arsal.stripSha256);
    assert.notEqual(arsal.sheetSha256, original.sheetSha256);
    assert.notEqual(arsal.stripSha256, original.stripSha256);

    const site = mkdtempSync(join(tmpdir(), 'demian-arsal-'));
    t.after(() => rmSync(site, { recursive: true, force: true }));
    publishLobbyArt(site);
    assert.equal(digest(join(site, 'ensemble/arsal.webp')), arsal.stripSha256);
});

test('profile eyes mirror around the cell center and both slide lenses follow the measured gaze', () => {
    const eyes = direction => arsal.lids[directions.indexOf(direction)].map(([x, y]) => [x, y]);
    for (const [east, west, count] of [['e', 'w', 1], ['se', 'sw', 2]]) {
        const right = eyes(east);
        assert.equal(right.length, count);
        assert.deepEqual(eyes(west), right.map(([x, y]) => [168 - x, y]));
    }
    const [[near, y], [far, level]] = eyes('se');
    assert.equal(far - near, 40);
    assert.ok(Math.abs(y - level) <= 8);
    const gaze = [(near + far) / 2, (y + level) / 2];
    assert.deepEqual(arsal.gaze, gaze);
    assert.deepEqual(arsal.eyes, [(168 - gaze[0]) * 384 / 168, gaze[1] * 276 / arsal.chin]);
});

test('all eight world headings keep the profile pivot on Helia’s collar throughout each stride', () => {
    const motion = buildMotion();
    const headings = new Set();
    for (const clip of motion.groups.world.clips) {
        if (!['walk', 'run', 'sprint'].includes(clip.name)) continue;
        for (const index of clip.frames.keys()) {
            const pose = samplePose(motion, clip, index);
            const { x, y, h, pitch } = headPlacement(pose, arsal);
            assert.equal(directions[pose.facing], clip.direction, pose.key);
            assert.equal(pitch, heliaHeadPitch(pose), pose.key);
            assert.ok(Math.hypot(x - pose.collar[0], y + h - pose.collar[1]) < 1e-6, pose.key);
            headings.add(clip.direction);
        }
    }
    assert.deepEqual(headings, new Set(directions));
});
