import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { fetchPracticeAtlas } from '../../resources/js/game/characters/runtime/PracticeAtlas.js';
import { limitedStartupBandwidth } from '../../resources/js/game/characters/runtime/MobileNetworkPolicy.js';
import { HELIA_ART_ROOT, useCompactWorldEntry } from '../../resources/js/game/characters/HeliaStarlight.js';
import DinoRunGame from '../../resources/js/game/games/dino-run/DinoRunGame.js';
import DinoRunEnvironment from '../../resources/js/game/games/dino-run/DinoRunEnvironment.js';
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

test('classic detail follows graphics settings, texture support and Save Data', t => {
    const network = Object.getOwnPropertyDescriptor(navigator, 'connection');
    const connection = { saveData: false };
    Object.defineProperty(navigator, 'connection', { configurable: true, value: connection });
    const performanceProfile = { tier: 'high', maxTextureSize: 4096 };
    const visuals = new CharacterVisualService({ storage: null, initialSlug: 'helia', performanceProfile });
    t.after(() => {
        visuals.dispose();
        if (network) Object.defineProperty(navigator, 'connection', network);
        else delete navigator.connection;
    });
    const variant = () => visuals.runtimeVariant({ player: true });
    visuals.quality = 'high';
    assert.equal(variant(), 'detail');
    visuals.quality = 'balanced';
    assert.equal(variant(), 'runtime');
    visuals.quality = 'performance';
    assert.equal(variant(), 'lite');
    visuals.quality = 'high';
    performanceProfile.maxTextureSize = 2048;
    assert.equal(variant(), 'runtime');
    performanceProfile.maxTextureSize = 4096;
    connection.saveData = true;
    assert.equal(variant(), 'lite');
    assert.equal(visuals.quality, 'high');
});

test('a slow transfer on the performance tier uses the pinned world entry without changing quality or offline packs', async t => {
    const previous = globalThis.document;
    const online = Object.getOwnPropertyDescriptor(navigator, 'onLine');
    const network = Object.getOwnPropertyDescriptor(navigator, 'connection');
    const connection = { saveData: false, effectiveType: '4g' };
    let measured = script;
    t.mock.method(performance, 'getEntriesByType', () => [measured]);
    t.after(() => {
        if (previous) globalThis.document = previous; else delete globalThis.document;
        if (online) Object.defineProperty(navigator, 'onLine', online); else delete navigator.onLine;
        if (network) Object.defineProperty(navigator, 'connection', network); else delete navigator.connection;
    });
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    Object.defineProperty(navigator, 'connection', { configurable: true, value: connection });
    const pin = { content: 'sha256-' + 'A'.repeat(43) + '=' };
    const tags = new Map([
        ['meta[name="demian-helia-preview"]', { content: '16.18' }],
        ['meta[name="demian-helia-presentation"]', { content: '16.19' }],
        ['meta[name="demian-gzip-helia-world-entry"]', pin],
    ]);
    globalThis.document = { querySelector: key => tags.get(key) };
    const visuals = new CharacterVisualService({ storage: null, initialSlug: 'helia',
        performanceProfile: { tier: 'performance', maxTextureSize: 8192 } });
    t.after(() => visuals.dispose());
    visuals.quality = 'high';
    visuals.loadPair = async (slug, variant, { startup }) => ({ slug, variant, startup });
    const load = options => visuals.loadPack('helia', visuals.openingVariant(), options);
    const target = visuals.runtimeVariant({ player: true });
    assert.equal((await load()).startup, false);
    tags.set('meta[name="demian-gzip-helia-world-contours"]', pin);
    const compact = await load();
    assert.deepEqual(compact, { slug: 'helia', variant: 'lite', startup: true });
    assert.equal(await load({ background: true, speculative: true }), compact);
    assert.equal(visuals.quality, 'high');
    assert.equal(visuals.runtimeVariant({ player: true }), target);
    assert.equal((await load({ sideView: true })).startup, false);
    visuals.quality = 'performance';
    assert.equal((await load()).startup, false);
    visuals.quality = 'high';
    measured = { ...script, responseEnd: 165 };
    assert.equal((await load()).startup, false);
    connection.saveData = true;
    assert.equal((await load()).startup, true);
    assert.equal((await load({ background: true })).startup, false);
    connection.saveData = false;
    measured = script;
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    assert.equal((await load()).startup, false);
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

test('compressed entry, pose table and reference fit the existing Save-Data body budget', () => {
    const read = name => readFileSync(new URL('../../public/' + HELIA_ART_ROOT + 'world/' + name, import.meta.url));
    const packed = name => gzipSync(read(name + '.json'), { level: 9 }).length;
    const lite = read('lite.webp').length + packed('lite');
    const entry = read('entry.webp').length + packed('entry') + packed('contours') + read('turnaround.webp').length;
    assert.ok(entry <= lite, `${entry} exceeds ${lite}`);
});

test('Save-Data entry needs both compressed assets online and respects offline pack selection', t => {
    const pins = new Map();
    const previous = globalThis.document;
    const connection = { saveData: true };
    const online = Object.getOwnPropertyDescriptor(navigator, 'onLine');
    const network = Object.getOwnPropertyDescriptor(navigator, 'connection');
    t.after(() => {
        if (previous) globalThis.document = previous; else delete globalThis.document;
        if (online) Object.defineProperty(navigator, 'onLine', online); else delete navigator.onLine;
        if (network) Object.defineProperty(navigator, 'connection', network); else delete navigator.connection;
    });
    Object.defineProperty(navigator, 'connection', { configurable: true, value: connection });
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    globalThis.document = { querySelector: key => pins.get(key) };
    const pin = { content: 'sha256-' + 'A'.repeat(43) + '=' };
    assert.equal(useCompactWorldEntry(), false);
    pins.set('meta[name="demian-gzip-helia-world-contours"]', pin);
    assert.equal(useCompactWorldEntry(), false);
    pins.set('meta[name="demian-gzip-helia-world-entry"]', pin);
    assert.equal(useCompactWorldEntry(), true);
    connection.saveData = false;
    assert.equal(useCompactWorldEntry(), false);
    connection.saveData = true;
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    assert.equal(useCompactWorldEntry(), false);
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

test('on a slow connection Helia gets the first transfer and play never waits for scenery', async t => {
    const requested = [];
    const player = Promise.withResolvers();
    const scene = Promise.withResolvers();
    t.mock.method(performance, 'getEntriesByType', () => [script]);
    t.mock.method(DinoRunEnvironment.prototype, 'load', () => {
        requested.push('scene');
        return scene.promise;
    });
    const game = new DinoRunGame();
    const pending = game.preload({ services: { characterVisuals: {
        activeSlug: 'helia',
        createCanvasAvatar(name, options) {
            assert.equal(name, 'player');
            assert.equal(options.sideView, true);
            requested.push('runner');
            return player.promise;
        },
    } } });
    assert.deepEqual(requested, ['runner']);
    const avatar = {};
    player.resolve(avatar);
    await pending;
    assert.deepEqual(requested, ['runner', 'scene']);
    assert.equal(game.avatar, avatar);
    assert.equal(game.environment.image, null);
    scene.resolve();
    game.dispose();
});

test('runner head keeps the pinned sampling canvas with fallback to the complete sheet', async t => {
    const previous = globalThis.document, Image = globalThis.Image;
    const online = Object.getOwnPropertyDescriptor(navigator, 'onLine');
    t.after(() => {
        if (previous) globalThis.document = previous; else delete globalThis.document;
        if (Image) globalThis.Image = Image; else delete globalThis.Image;
        if (online) Object.defineProperty(navigator, 'onLine', online); else delete navigator.onLine;
    });
    const view = await import('../../resources/js/game/characters/runtime/StartupTransfer.js');
    const reference = await import('../../resources/js/game/characters/HeliaStarlight.js');
    const read = path => readFileSync(new URL('../../public/' + path, import.meta.url));
    const expected = new Map([
        [view.HELIA_RUNNER_HEAD, view.HELIA_RUNNER_HEAD_INTEGRITY],
        [reference.HELIA_CLASSIC_TURNAROUND, reference.HELIA_CLASSIC_INTEGRITY],
    ]);
    for (const [path, pin] of expected) {
        assert.equal('sha256-' + createHash('sha256').update(read(path)).digest('base64'), pin);
    }
    assert.ok(read(view.HELIA_RUNNER_HEAD).length < read(reference.HELIA_CLASSIC_TURNAROUND).length / 2);
    globalThis.document = { baseURI: 'https://example.test/game/' };
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    const requests = [];
    globalThis.Image = class {
        async decode() { this.naturalWidth = 1920; this.naturalHeight = 800; }
    };
    t.mock.method(globalThis, 'fetch', async (url, init) => {
        const path = url.href.slice(document.baseURI.length);
        requests.push(path);
        assert.equal(init.integrity, expected.get(path));
        assert.equal(init.credentials, 'same-origin');
        return new Response(read(path));
    });
    const [first, second] = await Promise.all([view.runnerHeadTexture(), view.runnerHeadTexture()]);
    assert.equal(first, second);
    assert.deepEqual(requests, [view.HELIA_RUNNER_HEAD]);
    const isolated = new URL('../../resources/js/game/characters/runtime/StartupTransfer.js', import.meta.url);
    isolated.searchParams.set('case', 'runner-fallback');
    const fresh = await import(isolated.href);
    globalThis.fetch.mock.mockImplementationOnce(async () => new Response(null, { status: 404 }));
    const fallback = await fresh.runnerHeadTexture();
    assert.equal(fallback, await reference.classicTexture());
    assert.equal(await fresh.runnerHeadTexture(), fallback);
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    const offline = await view.runnerHeadTexture();
    assert.equal(offline, await reference.classicTexture());
    assert.deepEqual(requests, [view.HELIA_RUNNER_HEAD, reference.HELIA_CLASSIC_TURNAROUND]);
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    assert.equal(globalThis.fetch.mock.callCount(), 3);
});
