import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [after, release, referenceDir] = process.argv.slice(2);
assert(after && release, 'Pass capture directory and served static release directory.');
const before = referenceDir ? resolve(referenceDir) : resolve(import.meta.dirname, '../../docs/d2d-01/recordings');
const json = file => JSON.parse(readFileSync(file));
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const releaseFile = join(release, 'release-version.json');
const { version, sourceCommit, releaseId } = json(releaseFile);
const report = { version, sourceCommit, releaseId, cases: [] };

for (const kind of ['world', 'arcade']) {
    const original = json(join(before, kind, kind + '.json'));
    const candidate = json(join(after, kind, kind + '.json'));
    if (referenceDir) {
        assert.match(original.releaseManifestSha256, /^[a-f0-9]{64}$/);
        assert.notEqual(original.releaseManifestSha256, candidate.releaseManifestSha256);
        report.referenceManifestSha256 ??= original.releaseManifestSha256;
        assert.equal(report.referenceManifestSha256, original.releaseManifestSha256);
    }
    assert.equal(candidate.releaseManifestSha256, hash(releaseFile));
    const rows = candidate.profiles ?? candidate.games;
    const base = original.profiles ?? original.games;
    assert.deepEqual(rows.map(row => row.name), base.map(row => row.name));
    for (const [i, row] of rows.entries()) {
        const reference = base[i];
        for (const key of ['width', 'height', 'mobile', 'slug', 'reduced', 'frames', 'fps']) {
            assert.equal(row[key], reference[key], row.name + ' ' + key);
        }
        assert.equal(row.samples.length, reference.samples.length);
        for (const [name, expected] of Object.entries(row.sha256)) {
            assert.match(name, /^[a-z0-9-]+\.(png|mp4)$/);
            assert.equal(hash(join(after, kind, name)), expected);
        }
        assert.ok(row.sha256[row.video]);
        const trace = { name: row.name, frames: row.frames, videoSha256: row.sha256[row.video] };
        if (kind === 'world') {
            for (const key of ['artRevision', 'pivot', 'reducedMotion']) {
                assert.deepEqual(row.actor[key], reference.actor[key]);
            }
            let maxDistance = 0;
            for (const [j, sample] of row.samples.entries()) {
                const prev = reference.samples[j];
                assert.equal(sample.label, prev.label);
                assert.equal(sample.mode, prev.mode);
                assert.equal(sample.frame, prev.frame);
                assert.ok(!sample.overflow && sample.chunks <= sample.budget);
                if (['w', 'nw', 'n', 'ne', 'e', 'se', 's', 'sw'].includes(sample.label)) {
                    assert.equal(sample.direction, prev.direction);
                    assert.equal(sample.state, 'walk');
                }
                maxDistance = Math.max(maxDistance, Math.hypot(sample.x - prev.x, sample.z - prev.z));
            }
            trace.maxPositionDelta = maxDistance;
            assert.ok(maxDistance < .5, row.name + ' moved by ' + maxDistance + ' world units');
        } else {
            assert.deepEqual(row.route, reference.route);
            assert.deepEqual(row.identity, reference.identity);
            const maxDelta = Math.max(...row.samples.map((p, j) => {
                const prior = reference.samples[j];
                return row.name === 'dino-run' ? Math.abs(p.tick - prior.tick) : Math.hypot(p.x - prior.x, p.z - prior.z);
            }));
            if (row.name === 'dino-run') {
                trace.maxTickDelta = maxDelta;
                assert.equal(row.samples.at(-1).passed, reference.samples.at(-1).passed);
                assert.ok(maxDelta <= 2);
            } else {
                trace.maxPositionDelta = maxDelta;
                assert.ok(maxDelta < .5);
            }
        }
        report.cases.push(trace);
    }
}
console.log(JSON.stringify(report, null, 2));
