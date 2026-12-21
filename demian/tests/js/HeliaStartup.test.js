import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { fetchPracticeAtlas } from '../../resources/js/game/characters/runtime/PracticeAtlas.js';
import { limitedStartupBandwidth } from '../../resources/js/game/characters/runtime/MobileNetworkPolicy.js';
import { HELIA_ART_ROOT } from '../../resources/js/game/characters/HeliaStarlight.js';
import CharacterVisualService from '../../resources/js/game/characters/runtime/CharacterVisualService.js';

const script = { name: 'https://example.test/Demian/build/assets/app-abc123.js', transferSize: 524000,
    encodedBodySize: 523700, responseStart: 140, responseEnd: 720 };

test('a compressed app is identified by its decoded size but timed using the bytes transferred', () => {
    const limited = row => limitedStartupBandwidth({ getEntriesByType: () => [row] });
    const gzip = { ...script, encodedBodySize: 145300, decodedBodySize: 546000, transferSize: 145600, responseEnd: 284 };
    assert.equal(limited(gzip), true);
    assert.equal(limited({ ...gzip, encodedBodySize: 456000 }), false);
    assert.equal(limited({ ...gzip, transferSize: 0 }), false);
    assert.equal(limited({ ...gzip, encodedBodySize: 0 }), false);
    assert.equal(limited({ ...gzip, decodedBodySize: 156000 }), false);
});

test('only a measured slow app transfer delays Detail, without changing the saved preference', t => {
    const limited = row => limitedStartupBandwidth({ getEntriesByType: () => [row] });
    assert.equal(limited(script), true);
    assert.equal(limited({ ...script, responseEnd: 165 }), false);
    assert.equal(limited({ ...script, transferSize: 0 }), false);
    assert.equal(limited({ ...script, name: 'https://example.test/other.js' }), false);
    assert.equal(limitedStartupBandwidth({}), false);
    t.mock.method(performance, 'getEntriesByType', () => [script]);
    const old = globalThis.document;
    globalThis.document = { querySelector: key => {
        if (key.includes('demian-helia-preview')) return { content: '16.18' };
        if (key.includes('demian-helia-presentation')) return { content: '16.19' };
        return null;
    } };
    t.after(() => { if (old) globalThis.document = old; else delete globalThis.document; });
    const visuals = new CharacterVisualService({ storage: null, initialSlug: 'helia',
        performanceProfile: { tier: 'high', maxTextureSize: 4096 } });
    t.after(() => visuals.dispose());
    visuals.quality = 'high';
    assert.equal(visuals.openingVariant(), 'lite');
    assert.equal(visuals.runtimeVariant({ player: true }), 'detail');
    visuals.packCache.set('helia:detail', {});
    assert.equal(visuals.openingVariant(), 'detail');
    assert.equal(visuals.quality, 'high');
});

test('every startup pose shares its geometry, pivot and timing with the offline edition', () => {
    const read = name => readFileSync(new URL('../../public/' + HELIA_ART_ROOT + 'world/' + name, import.meta.url));
    const entry = JSON.parse(read('entry.json'));
    const lite = JSON.parse(read('lite.json'));
    assert.notEqual(entry.image.sha256, lite.image.sha256);
    entry.image.sha256 = lite.image.sha256;
    assert.deepEqual(entry, lite);
    assert.ok(read('entry.webp').length < read('lite.webp').length * .6);
});

test('compressed startup data still requires the source integrity pin after decoding', async t => {
    const text = '{"pose":21}';
    const sri = data => 'sha256-' + createHash('sha256').update(data).digest('base64');
    const old = globalThis.document;
    globalThis.document = { querySelector: () => ({ content: sri(gzipSync(text)) }) };
    t.after(() => { if (old) globalThis.document = old; else delete globalThis.document; });
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        assert.equal(options.integrity, sri(gzipSync(text)));
        return new Response(gzipSync(text));
    });
    const request = pin => fetchPracticeAtlas('lite.json', 'helia', 'lite', new AbortController().signal, pin);
    assert.deepEqual(await request(sri(text)), { pose: 21 });
    assert.equal(await request(sri('wrong')), null);
});
