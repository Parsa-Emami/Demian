import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { fetchCharacterAtlas } from '../../resources/js/game/characters/runtime/CharacterAtlasTransport.js';

const url = '/mojtaba-atlas-v16-runtime.json';
const original = readFileSync(new URL('../../public/assets/characters/mojtaba/practice-v16' + url, import.meta.url));
const packed = gzipSync(original, { level: 9 });
const integrity = 'sha256-' + createHash('sha256').update(packed).digest('base64');

function mock(t, key, value) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => saved ? Object.defineProperty(globalThis, key, saved) : delete globalThis[key]);
}

function session(t, response) {
    const requests = [];
    mock(t, 'document', { querySelector: key => key === 'meta[name="demian-mojtaba-runtime-gzip"]'
        ? { content: integrity } : null });
    mock(t, 'fetch', async (path, options) => {
        requests.push(path);
        assert.equal(options.cache, 'no-cache');
        if (path === url) return new Response(original);
        assert.equal(options.integrity, integrity);
        return response(options.signal);
    });
    return requests;
}

test('Mojtaba loads the complete sealed runtime atlas with less than 15 percent of the JSON bytes', async t => {
    const requests = session(t, () => new Response(packed));
    assert.ok(packed.length < original.length * .15);
    const atlas = await fetchCharacterAtlas(url, 'mojtaba', 'runtime', new AbortController().signal);
    assert.deepEqual(atlas, JSON.parse(original));
    assert.deepEqual(requests, [url + '.gz']);
});

test('missing, corrupt or rejected transport falls back to the canonical JSON', async t => {
    const responses = [
        () => new Response(null, { status: 404 }),
        () => new Response('corrupt'),
        () => { throw new TypeError('Integrity check failed'); },
    ];
    const requests = session(t, () => responses.shift()());
    for (let attempt = 0; attempt < 3; attempt++) {
        const atlas = await fetchCharacterAtlas(url, 'mojtaba', 'runtime', new AbortController().signal);
        assert.deepEqual(atlas, JSON.parse(original));
    }
    assert.deepEqual(requests, Array(3).fill([url + '.gz', url]).flat());
});

test('offline, unsupported browsers, other characters and Runner keep the standard request', async t => {
    const requests = session(t, () => new Response(packed));
    const signal = new AbortController().signal;
    await fetchCharacterAtlas(url, 'mojtaba', 'runner', signal);
    await fetchCharacterAtlas(url, 'helia', 'runtime', signal);
    const network = { onLine: false };
    mock(t, 'navigator', network);
    await fetchCharacterAtlas(url, 'mojtaba', 'runtime', signal);
    network.onLine = true;
    mock(t, 'DecompressionStream', undefined);
    await fetchCharacterAtlas(url, 'mojtaba', 'runtime', signal);
    assert.deepEqual(requests, Array(4).fill(url));
});

test('cancelling the compressed request never starts an extra download', async t => {
    const controller = new AbortController();
    const requests = session(t, signal => {
        controller.abort();
        signal.throwIfAborted();
    });
    await assert.rejects(fetchCharacterAtlas(url, 'mojtaba', 'runtime', controller.signal), { name: 'AbortError' });
    assert.deepEqual(requests, [url + '.gz']);
});
