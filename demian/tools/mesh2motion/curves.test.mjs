import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';

const inventory = JSON.parse(readFileSync(new URL('./inventory.json', import.meta.url)));
const bytes = readFileSync(new URL('../../resources/js/game/rendering2d/MeshClips.js', import.meta.url));
import curves from '../../resources/js/game/rendering2d/MeshClips.js';
const { columns, clips } = curves;
const channel = (clip, column) => clips[clip].frames.map(row => row[columns.indexOf(column)]);

test('the mobile table contains only the pinned runtime subset', () => {
    assert.equal(inventory.license, 'CC0-1.0');
    assert.equal(Object.keys(inventory.sha256).length, 250);
    assert.deepEqual(Object.keys(clips), inventory.runtime);
    assert.ok(bytes.length <= 40 * 1024 && gzipSync(bytes, { level: 9 }).length <= 10 * 1024);
    for (const [name, clip] of Object.entries(clips)) {
        assert.match(inventory.sha256[name], /^[a-f0-9]{64}$/);
        assert.ok(Number.isInteger(clip.ms) && clip.ms > 0);
        assert.equal(clip.frames.length, 17, name);
        assert.ok(new Set(clip.frames.map(String)).size > 1, name);
        for (const frame of clip.frames) {
            assert.equal(frame.length, 13);
            assert.ok(frame.every(Number.isInteger));
            assert.ok(frame.slice(0, 10).every(degrees => Math.abs(degrees) <= 180));
        }
    }
});

test('the gait curves retain separate left and right swing phases', () => {
    for (const name of ['walk', 'walk-female', 'jog', 'run-female', 'sprint']) {
        const left = channel(name, 'heelL');
        const right = channel(name, 'heelR');
        const delta = left.map((lift, i) => lift - right[i]);
        assert.ok(Math.min(...delta) < -80 && Math.max(...delta) > 80, name);
    }
});

test('slide entry ends low and the exit recovers the starting hip height', () => {
    const entry = channel('slide-start', 'hip');
    const hold = channel('slide', 'hip');
    const exit = channel('slide-exit', 'hip');
    assert.ok(entry[0] > 460 && Math.max(...hold) < 40);
    assert.ok(Math.abs(entry.at(-1) - hold[0]) < 5);
    assert.ok(Math.abs(hold.at(-1) - exit[0]) < 5);
    assert.ok(Math.abs(exit.at(-1) - entry[0]) < 5);
});

test('jumping lifts both feet and landing compresses the hips before recovery', () => {
    for (const name of ['jump-start', 'jump-running', 'jump-2']) {
        assert.ok(clips[name].frames.some(frame => Math.min(frame[11], frame[12]) > 100), name);
    }
    const land = channel('jump-land', 'hip');
    assert.ok(Math.min(...land) < 300 && land.at(-1) > 500);
});
