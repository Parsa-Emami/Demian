import test from 'node:test';
import assert from 'node:assert/strict';
import { criticalSpriteSlug, criticalSpriteVariant, prewarmCriticalGameSprite }
    from '../../../resources/js/game/performance/GameAssetWarmup.js';
import { SpriteLoadGate } from '../../../resources/js/game/characters/runtime/SpriteMemoryPolicy.js';
import CharacterVisualService from '../../../resources/js/game/characters/runtime/CharacterVisualService.js';

const normal = () => ({ reason: 'normal' });

test('prewarm only the required player art, never staff, map tiles or score APIs', async () => {
    const calls = [];
    const visuals = {
        activeSlug: 'hannaneh',
        runtimeVariant: () => 'lite',
        loadPack: async (...args) => { calls.push(args); return {}; },
    };
    assert.equal(criticalSpriteSlug('open-world', visuals), 'hannaneh');
    assert.equal(criticalSpriteSlug('dino-run', visuals), 'hannaneh');
    assert.equal(criticalSpriteSlug('after-hours', visuals), 'hannaneh');
    assert.equal(criticalSpriteSlug('cafe-rush', visuals), 'hannaneh');
    assert.equal(criticalSpriteSlug('coffee-crash', visuals), null);
    assert.equal(await prewarmCriticalGameSprite('open-world', visuals, { networkPolicy: normal }), true);
    assert.equal(await prewarmCriticalGameSprite('dino-run', visuals, { networkPolicy: normal }), true);
    visuals.activeSlug = 'helia';
    assert.equal(await prewarmCriticalGameSprite('cafe-rush', visuals, { networkPolicy: normal }), true);
    assert.deepEqual(calls, [
        ['hannaneh', 'lite', { background: true, speculative: true, sideView: false }],
        ['hannaneh', 'lite', { background: true, speculative: true, sideView: true }],
        ['helia', 'lite', { background: true, speculative: true, sideView: false }],
    ]);
});

test('do not waste bandwidth on save-data, 2G, 3G, hidden or offline', async () => {
    let calls = 0;
    const visuals = { activeSlug: 'helia', runtimeVariant: () => 'lite',
        loadPack: () => { calls++; return Promise.resolve({}); } };
    for (const reason of ['save-data', 'slow-network', 'limited-3g', 'hidden', 'offline']) {
        assert.equal(await prewarmCriticalGameSprite('open-world', visuals,
            { networkPolicy: () => ({ reason }) }), false);
    }
    assert.equal(await prewarmCriticalGameSprite('cafe-critters', visuals,
        { networkPolicy: normal }), false);
    assert.equal(calls, 0);
});

test('speculative load failure is invisible to the player and explicit launch can retry', async () => {
    const visuals = { activeSlug: 'helia', runtimeVariant: () => 'lite',
        loadPack: () => Promise.reject(new Error('network unavailable')) };
    assert.equal(await prewarmCriticalGameSprite('open-world', visuals, { networkPolicy: normal }), false);
});

test('foreground sprite beats queued background work without violating the concurrency budget', async () => {
    const gate = new SpriteLoadGate(1);
    const order = [];
    let releaseFirst;
    const first = gate.run(() => new Promise(resolve => { releaseFirst = resolve; }));
    await Promise.resolve();
    const background = gate.run(() => { order.push('background'); return 'background'; },
        { priority: 0 });
    const foreground = gate.run(() => { order.push('foreground'); return 'foreground'; },
        { priority: 1 });
    await Promise.resolve();
    assert.equal(gate.snapshot().queued, 2);
    releaseFirst('first');
    assert.deepEqual(await Promise.all([first, foreground, background]),
        ['first', 'foreground', 'background']);
    assert.deepEqual(order, ['foreground', 'background']);
    assert.equal(gate.snapshot().active, 0);
    gate.dispose();
});

test('a queued speculative sprite is promoted when the same player requests it', async () => {
    const gate = new SpriteLoadGate(1);
    const order = [];
    let releaseFirst, promoted = false;
    const first = gate.run(() => new Promise(resolve => { releaseFirst = resolve; }));
    await Promise.resolve();
    const background = gate.run(() => { order.push('background'); return 'background'; });
    const pendingPlayer = gate.run(() => { order.push('player'); return 'player'; },
        { priority: () => promoted ? 1 : 0 });
    await Promise.resolve();
    promoted = true;
    releaseFirst('done');
    await Promise.all([first, pendingPlayer, background]);
    assert.deepEqual(order, ['player', 'background']);
    gate.dispose();
});

test('failed speculative preload attempts one variant, does not poison real player launch', async () => {
    const service = new CharacterVisualService({ storage: null });
    const attempts = [];
    service.loadPair = async (slug, variant) => {
        attempts.push(variant);
        throw new Error('missing sprite');
    };
    await assert.rejects(
        service.loadPack('helia', 'runtime', { background: true, speculative: true }),
        /missing sprite/
    );
    assert.deepEqual(attempts, ['runtime'], 'never cascade into fallback packs');
    assert.equal(service.failedPairs.size, 0, 'failed menu hint must not install cooldown');

    service.loadPair = async (slug, variant) => {
        attempts.push(variant);
        return { slug, variant, image: { naturalWidth: 64, naturalHeight: 64 },
            atlas: { meta: { size: { w: 64, h: 64 } } } };
    };
    const pack = await service.loadPack('helia', 'runtime');
    assert.equal(pack.variant, 'runtime');
    assert.deepEqual(attempts, ['runtime', 'runtime'], 'explicit player retries same variant');
    service.dispose();
});

test('foreground launch promotes in-flight speculative sprite before cancelling optional loads', async () => {
    const service = new CharacterVisualService({ storage: null });
    let started;
    const hasStarted = new Promise(resolve => { started = resolve; });
    let finish;
    let count = 0;
    service.loadPair = (_slug, _variant) => {
        count++;
        started();
        return new Promise(resolve => { finish = resolve; });
    };
    const warmup = service.loadPack('helia', 'lite',
        { background: true, speculative: true });
    await hasStarted;
    const foreground = service.loadPack('helia', 'lite', { background: false });
    assert.equal(service.cancelBackgroundLoads(), 0,
        'joined critical sprite must not be aborted by game:loading');
    finish({ slug: 'helia', variant: 'lite',
        image: { naturalWidth: 128, naturalHeight: 128 },
        atlas: { meta: { size: { w: 128, h: 128 } } } });
    const [speculativePack, activePack] = await Promise.all([warmup, foreground]);
    assert.equal(speculativePack, activePack);
    assert.equal(count, 1, 'foreground must share the same atlas+decode');
    assert.equal(service.failedPairs.size, 0);
    service.dispose();
});

test('high-end game launches prewarm the same lite pack as first play', async () => {
    const calls = [];
    const visuals = { activeSlug: 'hannaneh', runtimeVariant: () => 'detail',
        loadPack: async (...args) => { calls.push(args); return {}; } };
    assert.equal(criticalSpriteVariant('open-world', visuals), 'lite');
    assert.equal(criticalSpriteVariant('dino-run', visuals), 'lite');
    assert.equal(await prewarmCriticalGameSprite('open-world', visuals, { networkPolicy: normal }), true);
    assert.deepEqual(calls, [['hannaneh', 'lite', { background: true, speculative: true, sideView: false }]]);
});

test('only a selected classic arena requests both pinned fighter assets and can retry a failed launch', async t => {
    const { openingArenaArt } = await import('../../../resources/js/game/performance/GameAssetWarmup.js');
    const meta = new Map([
        ['meta[name="demian-helia-preview"]', '16.18'],
        ['meta[name="demian-helia-presentation"]', '16.19'],
    ]);
    const previous = ['document', 'Path2D', 'Image'].map(key => [key, globalThis[key]]);
    t.after(() => {
        for (const [key, value] of previous) {
            if (value === undefined) delete globalThis[key];
            else globalThis[key] = value;
        }
    });
    globalThis.document = { baseURI: 'https://example.test/', querySelector: key => ({ content: meta.get(key) }) };
    globalThis.Path2D = class {};
    globalThis.Image = class {
        async decode() { this.naturalWidth = 1920; this.naturalHeight = 800; }
    };
    const requests = [];
    let fail = true;
    t.mock.method(globalThis, 'fetch', async (url, init) => {
        requests.push({ path: url.pathname, integrity: init.integrity });
        if (fail) return new Response(null, { status: 503 });
        return Response.json({ ready: true });
    });
    assert.equal(openingArenaArt('boss-arena', 'helia'), null);
    meta.set('meta[name="demian-helia-classic"]', '17.0');
    assert.equal(openingArenaArt('boss-arena', 'rose'), null);
    assert.equal(openingArenaArt('open-world', 'helia'), null);
    assert.equal(requests.length, 0);
    assert.equal(await openingArenaArt('boss-arena', 'helia'), null);
    fail = false;
    const art = await openingArenaArt('boss-arena', 'helia');
    assert.equal(art.data.ready, true);
    assert.equal(art.turnaround.naturalWidth, 1920);
    assert.equal(requests.length, 4);
    assert.ok(requests.every(r => /^sha256-/.test(r.integrity)));
    assert.equal(requests.filter(r => r.path.endsWith('/contours.json')).length, 2);
    assert.equal(requests.filter(r => r.path.endsWith('/turnaround.webp')).length, 2);
});
