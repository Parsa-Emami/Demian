import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import reference from '../../docs/d2d-01/baseline.json' with { type: 'json' };

const folder = new URL('../../docs/d2d-01/recordings/', import.meta.url);

test('D2D-11 pins bounded simulation catch-up and preserves historical gameplay comparisons', () => {
    const script = fileURLToPath(new URL('../../tools/d2d/baseline.mjs', import.meta.url));
    const runtime = 'demian/resources/js/game/runtime/GameRuntime.js';
    const locomotion = 'demian/resources/js/game/characters/CharacterLocomotionModel.js';
    const character = 'demian/resources/js/game/characters/SpriteCharacter.js';
    const compare = (action, status) => {
        const run = spawnSync(process.execPath, [script, action], { encoding: 'utf8' });
        assert.equal(run.status, status, run.stderr || run.stdout);
        const report = JSON.parse(run.stdout);
        assert.equal(report.commit, reference.commit);
        assert.equal(report.checked, 51);
        assert.deepEqual(report.changed.art, []);
        return report;
    };
    const spatial = ['collision/CollisionWorld', 'collision/CollisionMath', 'navigation/NavigationGrid']
        .map(name => 'demian/resources/js/game/shared/' + name + '.js');
    const cast = ['characters/manifests/CharacterManifestRegistry', 'characters/motion/HeliaWorldMotion', 'shared/cafe/CafeReferenceLayout']
        .map(name => 'demian/resources/js/game/' + name + '.js');
    const original = compare('--compare', 1);
    assert.deepEqual(original.changed.gameplay, [runtime, locomotion, character, ...cast, ...spatial]);
    const previous = compare('--compare-d2d-03', 1);
    assert.deepEqual(previous.changed.gameplay, [runtime, locomotion, ...cast, ...spatial]);
    const d2d04 = compare('--compare-d2d-04', 1);
    assert.equal(d2d04.phase, 'D2D-04');
    assert.deepEqual(Object.keys(d2d04.reviewed), [character, locomotion, ...spatial]);
    assert.equal(previous.reviewed[character], d2d04.reviewed[character]);
    assert.deepEqual(d2d04.changed, { ...original.changed, gameplay: [runtime, ...cast] });
    const d2d11 = compare('--compare-d2d-11', 1);
    assert.equal(d2d11.phase, 'D2D-11');
    assert.deepEqual(Object.keys(d2d11.reviewed), [character, locomotion, ...spatial, runtime]);
    assert.deepEqual(d2d11.reviewed, { ...d2d04.reviewed, [runtime]: d2d11.reviewed[runtime] });
    assert.equal(d2d11.reviewed[runtime], '08f5e0fb16f2b83e9d40fe5ab7a1931e8db3e7e42fbc4c978dbfca16e30d3633');
    assert.deepEqual(d2d11.changed, { ...original.changed, gameplay: [runtime, ...cast] });
    const current = compare('--compare-classic', 0);
    assert.equal(current.phase, 'Classic-17');
    assert.notEqual(current.reviewed[runtime], d2d11.reviewed[runtime]);
    assert.deepEqual(Object.keys(current.reviewed), [...Object.keys(d2d11.reviewed), ...cast]);
    assert.equal(reference.sha256.gameplay[runtime], '5763fb08f8101d2f10484b11c65545adf334692bfd8471348d53a8fa6db5163b');
    for (const file of Object.keys(current.reviewed)) {
        const source = readFileSync(new URL('../../../' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
        assert.equal(current.reviewed[file], createHash('sha256').update(source).digest('hex'));
    }
    assert.deepEqual(current.changed, { ...original.changed, gameplay: [] });
});

test('D2D-01 baseline identifies the original simulation and exported Helia art', () => {
    assert.equal(reference.commit, '084be19e6ff317f4536d5d0d9637c4a357a4c35e');
    assert.equal(reference.hz, 60);
    assert.equal(reference.cafe.colliderCount, 317);
    assert.equal(reference.modes.length, 8);
    assert.equal(Object.keys(reference.sha256.art).length, 13);
    assert.equal(reference.revisions.helia.runner, '16.9');
    for (const slug of ['helia']) {
        for (const variant of ['lite', 'compact', 'runtime', 'mobile', 'detail']) {
            assert.equal(reference.revisions[slug][variant], '16.18');
        }
    }
});

for (const [kind, expected] of [['arcade', ['dino-run', 'after-hours']],
    ['world', ['helia-desktop', 'helia-portrait']]]) {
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
