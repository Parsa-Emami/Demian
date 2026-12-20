import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import reference from '../../docs/d2d-01/baseline.json' with { type: 'json' };

const folder = new URL('../../docs/d2d-01/recordings/', import.meta.url);

test('D2D-01 baseline identifies the original simulation and exported Helia and Mojtaba art', () => {
    assert.equal(reference.commit, '084be19e6ff317f4536d5d0d9637c4a357a4c35e');
    assert.equal(reference.hz, 60);
    assert.equal(reference.cafe.colliderCount, 317);
    assert.equal(reference.modes.length, 8);
    assert.equal(Object.keys(reference.sha256.art).length, 25);
    assert.equal(reference.revisions.helia.runner, '16.9');
    for (const slug of ['helia', 'mojtaba']) {
        for (const variant of ['lite', 'compact', 'runtime', 'mobile', 'detail']) {
            assert.equal(reference.revisions[slug][variant], '16.18');
        }
    }
});

for (const [kind, expected] of [['arcade', ['dino-run', 'after-hours']],
    ['world', ['helia-desktop', 'helia-portrait', 'mojtaba-landscape']]]) {
    test('D2D-01 ' + kind + ' recordings are complete, hash-matched and from the original build', () => {
        const source = new URL(kind + '/', folder);
        const report = JSON.parse(readFileSync(new URL(kind + '.json', source)));
        assert.equal(report.releaseManifestSha256, reference.sha256.export['playable/release-version.json']);
        assert.equal(report.release, reference.release.version);
        assert.equal(report.hardwareMeasured, false);
        const captures = report.profiles ?? report.games;
        assert.deepEqual(captures.map(row => row.name), expected);
        for (const row of captures) {
            assert.equal(row.video, row.name + '.mp4');
            const video = readFileSync(new URL(row.video, source));
            assert.equal(video.toString('ascii', 4, 8), 'ftyp');
            assert.equal(createHash('sha256').update(video).digest('hex'), row.sha256[row.video]);
            assert.equal(row.frames, row.fps * row.durationSeconds);
            if (kind === 'world') {
                assert.deepEqual(row.actor.pivot, { x: .5, y: .94 });
                const steps = row.samples.filter(sample => sample.state === 'walk');
                assert.equal(new Set(steps.map(step => step.direction)).size, 8);
                assert.ok(row.samples.every(frame => !frame.overflow && frame.chunks <= frame.budget));
            } else {
                assert.equal(row.identity.artRevision, row.name === 'dino-run' ? '16.9' : '16.18');
                assert.equal(row.samples.length, row.frames);
                assert.equal(row.identity.mode, 'practice');
            }
        }
    });
}
