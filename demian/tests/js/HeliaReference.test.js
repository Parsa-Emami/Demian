import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { assertHeliaSheet, heliaReference, HELIA_RUNNER_IMAGE_REVISION } from '../../resources/js/game/characters/runtime/HeliaReference.js';

const profiles = release => JSON.parse(readFileSync(new URL(
    '../../docs/character-standards/cqa-01/helia-v' + release + '.json', import.meta.url))).profiles;
const golden = profiles('1618');
const digest = data => createHash('sha256').update(data).digest('hex');

test('Golden world pins every tier and preserves the 16.9 dedicated runner', () => {
    const runner = profiles('169').runner;
    assert.equal(HELIA_RUNNER_IMAGE_REVISION, runner.imageSha256);
    for (const key of ['atlasSha256', 'imageSha256', 'motionSha256']) assert.equal(golden.runner[key], runner[key]);
    for (const [variant, seal] of Object.entries(golden)) {
        const pin = 'sha256-' + Buffer.from(seal.atlasSha256, 'hex').toString('base64');
        assert.equal(heliaReference('16.18', variant), pin);
        if (variant === 'runner') assert.equal(heliaReference('16.9', variant), pin);
    }
    assert.equal(heliaReference('16.18', 'unknown'), undefined);
    assert.equal(heliaReference('16.3', 'runner'), undefined);
    assert.equal(heliaReference('16.9', 'mobile'), undefined);
});

test('the loader rejects stale sheet dimensions and a changed motion source before activation', () => {
    const meta = { variant: 'mobile', artRevision: '16.18', motionSourceRevision: '16.9', size: { w: 240, h: 120 } };
    const image = { naturalWidth: 240, naturalHeight: 120 };
    assertHeliaSheet({ meta }, image);
    const error = { code: 'ASSET_INTEGRITY' };
    assert.throws(() => assertHeliaSheet({ meta }, { ...image, naturalWidth: 241 }), error);
    assert.throws(() => assertHeliaSheet({ meta: { ...meta, motionSourceRevision: '16.3' } }, image), error);
    assert.throws(() => assertHeliaSheet({ meta: { ...meta, variant: 'runner' } }, image), error);
});

const root = process.env.DEMIAN_QA_HELIA_ASSETS ?? fileURLToPath(new URL('../../../playable/assets/characters/helia/', import.meta.url));
for (const variant of ['lite', 'compact', 'runtime', 'mobile', 'detail', 'runner']) {
    test('shipped Helia ' + variant + ' has complete independent clips and valid logical crops', () => {
        const runner = variant === 'runner';
        const folder = resolve(root, runner ? 'dino-run-v16' : '.');
        const bytes = readFileSync(resolve(folder, runner ? 'atlas.json' : 'helia-atlas-v16-' + variant + '.json'));
        const { frames, animations, meta, pivot } = JSON.parse(bytes);
        assert.equal(digest(bytes), golden[variant].atlasSha256);
        assert.equal(digest(readFileSync(resolve(folder, meta.image))), golden[variant].imageSha256);
        assert.equal(meta.variant, variant);
        assertHeliaSheet({ meta }, { naturalWidth: meta.size.w, naturalHeight: meta.size.h });
        assert.deepEqual(pivot, { x: .5, y: .94 });
        for (const { x, y, w, h, trim } of Object.values(frames)) {
            assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= meta.size.w && y + h <= meta.size.h);
            assert.ok(trim.x >= 0 && trim.y >= 0 && trim.x + w <= trim.w && trim.y + h <= trim.h);
        }
        const directions = runner ? ['e', 'w'] : ['e', 'n', 'ne', 'nw', 's', 'se', 'sw', 'w'];
        for (const [clip, { framesByDirection: tracks }] of Object.entries(animations)) {
            assert.deepEqual(Object.keys(tracks).sort(), directions, clip);
            for (const names of Object.values(tracks)) assert.ok(names.length && names.every(name => frames[name]), clip);
            if (['walk', 'run', 'sprint', 'slide'].includes(clip)) assert.notDeepEqual(tracks.e, tracks.w, clip);
        }
    });
}
