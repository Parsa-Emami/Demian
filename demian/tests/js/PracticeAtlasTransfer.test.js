import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { characterAssetRelativePath } from '../../resources/js/game/characters/CharacterVisualContract.js';
import { PRACTICE_CHARACTERS } from '../../resources/js/game/characters/manifests/PracticeCharacterRoster.js';
import { fetchPracticeAtlas } from '../../resources/js/game/characters/runtime/PracticeAtlas.js';
import { compressPracticeAtlases } from '../../tools/compress_practice_atlases.mjs';

test('practice downloads preserve the full atlas and only use the release-bound compressed copy', async t => {
    const root = mkdtempSync(join(tmpdir(), 'demian-atlas-'));
    const initial = '<head></head>';
    t.after(() => { rmSync(root, { recursive: true, force: true }); delete globalThis.document; });
    assert.equal(compressPracticeAtlases(root, initial, []), initial);
    assert.equal(compressPracticeAtlases(root, initial, [], true), initial);
    const startup = characterAssetRelativePath('darya', 'lite', 'atlas', true, PRACTICE_CHARACTERS);
    const startupFile = join(root, startup);
    mkdirSync(dirname(startupFile), { recursive: true });
    writeFileSync(startupFile, readFileSync(new URL('../../public/' + startup, import.meta.url)));
    for (const candidate of PRACTICE_CHARACTERS) {
        const { slug, minimumGameplayVariant: variant = 'lite' } = candidate;
        const roster = [candidate];
        const path = characterAssetRelativePath(slug, variant, 'atlas', false, roster);
        const source = readFileSync(new URL('../../public/' + path, import.meta.url));
        const target = join(root, path);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, source);
        const html = compressPracticeAtlases(root, initial, roster);
        const packed = readFileSync(target + '.gz');
        const digest = 'sha256-' + createHash('sha256').update(packed).digest('base64');
        assert.ok(html.includes(`name="demian-gzip-${slug}-${variant}" content="${digest}"`));
        assert.ok(packed.length < source.length / 4);
        assert.deepEqual(gunzipSync(packed), source);
        assert.deepEqual(readFileSync(target), source);
        const { signal } = new AbortController();
        globalThis.document = { querySelector: selector => selector === `meta[name="demian-gzip-${slug}-${variant}"]`
            ? { content: digest } : null };
        const request = t.mock.method(globalThis, 'fetch', () => new Response(packed));
        assert.equal(await fetchPracticeAtlas(path, slug, 'runner', signal), null);
        assert.equal(request.mock.callCount(), 0);
        assert.deepEqual(await fetchPracticeAtlas(path, slug, variant, signal), JSON.parse(source));
        const [url, options] = request.mock.calls[0].arguments;
        assert.equal(url, path + '.gz');
        assert.equal(options.integrity, digest);
        assert.equal(options.signal, signal);
        request.mock.restore();
    }
    const html = compressPracticeAtlases(root, initial, PRACTICE_CHARACTERS, true);
    assert.match(html, /name="demian-gzip-darya-lite"/);
    assert.deepEqual(gunzipSync(readFileSync(startupFile + '.gz')), readFileSync(startupFile));
});

test('absent or invalid compressed responses fall back to canonical JSON and cancellation propagates', async t => {
    globalThis.document = { querySelector: () => ({ content: 'sha256-' + 'a'.repeat(43) + '=' }) };
    t.after(() => { delete globalThis.document; });
    const controller = new AbortController();
    const load = () => fetchPracticeAtlas('/atlas.json', 'mojtaba', 'runtime', controller.signal);
    const request = t.mock.method(globalThis, 'fetch', () => new Response(null, { status: 404 }));
    assert.equal(await load(), null);
    request.mock.mockImplementation(() => new Response('invalid'));
    assert.equal(await load(), null);
    request.mock.mockImplementation(() => { throw new TypeError('Integrity failure'); });
    assert.equal(await load(), null);
    request.mock.mockImplementation(() => { controller.abort(); controller.signal.throwIfAborted(); });
    await assert.rejects(load(), { name: 'AbortError' });
});
