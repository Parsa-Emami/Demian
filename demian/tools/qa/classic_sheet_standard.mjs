import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import standard from '../../docs/character-standards/cqa-01/classic-pair-3.42.0.json' with { type: 'json' };

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function timeline(clips, keys) {
    const rows = new Map();
    const used = new Set();
    for (const clip of clips) {
        const id = clip.name + '/' + clip.direction;
        assert.ok(!rows.has(id), 'Duplicate clip ' + id);
        const frames = clip.frames.map(i => {
            assert.ok(Number.isInteger(i) && i >= 0 && i < keys.length, 'Invalid slot for ' + id);
            used.add(i);
            return keys[i];
        });
        rows.set(id, [id, clip.loop, clip.fps ?? null, clip.ticks ?? null, frames]);
    }
    assert.equal(used.size, keys.length, 'Unreferenced sheet frames');
    return sha(JSON.stringify([...rows.keys()].sort().map(key => rows.get(key))));
}

export function verifyClassicSheet(record, directory) {
    assert.equal(record.tickRate, standard.tickRate);
    assert.deepEqual([...new Set(record.clips.map(c => c.group))].sort(), Object.keys(standard.groups).sort());
    let index = 0;
    for (const [group, spec] of Object.entries(standard.groups)) {
        const keys = [];
        for (let i = 0; i < spec.pages; i++) {
            const page = record.pages[index++];
            const name = group + '-' + String(i + 1).padStart(2, '0') + '.png';
            const count = Math.min(144, spec.frames - keys.length);
            assert.deepEqual([page.group, page.name, page.size, page.columns, page.pivot, page.offset, page.keys.length, page.bounds.length],
                [group, name, spec.cell, 12, spec.pivot, keys.length, count, count], name);
            assert.ok(page.bounds.every(([x, y, r, b]) => [x, y, r, b].every(Number.isInteger)
                && x > 0 && y > 0 && r < spec.cell && b < spec.cell && r - x >= 13 && b - y >= 13), name + ' clipping');
            const image = readFileSync(join(directory, name));
            assert.equal(sha(image), page.sha256, name + ' digest');
            assert.equal(image.subarray(0, 16).toString('hex'), '89504e470d0a1a0a0000000d49484452', name + ' PNG');
            assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)],
                [spec.cell * 12, spec.cell * Math.ceil(count / 12)], name + ' dimensions');
            keys.push(...page.keys);
        }
        const clips = record.clips.filter(c => c.group === group);
        assert.equal(new Set(keys).size, spec.frames, group + ' exposures');
        assert.equal(clips.length, spec.clips, group + ' clips');
        assert.equal(timeline(clips, keys), spec.timelineSha256, group + ' exposure order or timing');
    }
    assert.equal(record.pages.length, index, 'Unexpected sheet pages');
}

if (import.meta.filename === resolve(process.argv[1] ?? '.')) {
    const directories = process.argv.slice(2);
    assert.ok(directories.length >= 2, 'Pass the Helia and Hannaneh export directories followed by any candidates');
    const subjects = new Set();
    const pages = new Set();
    let release;
    for (const directory of directories) {
        const record = JSON.parse(readFileSync(join(directory, 'atlas.json')));
        assert.match(record.character, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        assert.match(record.version, /^\d+\.\d+\.\d+$/);
        assert.match(record.sourceCommit, /^[0-9a-f]{40}$/);
        assert.match(record.releaseId, /^[0-9a-f]{16}$/);
        const build = [record.version, record.sourceCommit, record.releaseId];
        release ??= build;
        assert.deepEqual(build, release, 'Mixed builds');
        assert.ok(!subjects.has(record.character), 'Repeated subject');
        subjects.add(record.character);
        verifyClassicSheet(record, directory);
        for (const page of record.pages) {
            assert.ok(!pages.has(page.sha256), record.character + ' repeated page ' + page.name);
            pages.add(page.sha256);
        }
        console.log(record.character, record.clips.length, 'clips,', record.pages.length, 'pages verified');
    }
    for (const slug of Object.keys(standard.subjects)) assert.ok(subjects.has(slug), 'Missing reference ' + slug);
}
