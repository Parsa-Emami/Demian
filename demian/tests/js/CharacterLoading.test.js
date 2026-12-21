import test from 'node:test';
import assert from 'node:assert/strict';
import CharacterVisualService from '../../resources/js/game/characters/runtime/CharacterVisualService.js';

test('concurrent character requests share one decode; a failed runtime pack falls back as a matching mobile pair for Negar', async () => {
    const service = new CharacterVisualService({ storage: null });
    const requests = [];
    service.loadPair = async (slug, variant) => {
        requests.push([slug, variant]);
        if (variant === 'runtime') throw new Error('missing runtime WebP');
        return { slug, variant, image: { width: 1024, height: 832 }, atlas: { meta: { variant } } };
    };
    const [first, second] = await Promise.all([service.loadPack('negar'), service.loadPack('negar')]);
    assert.equal(first, second); assert.equal(first.variant, 'mobile');
    assert.deepEqual(requests, [['negar', 'runtime'], ['negar', 'mobile']]);
    assert.equal(await service.loadPack('negar'), first);
    assert.equal(requests.length, 2, 'unavailable runtime packs are not requested repeatedly during hydration');
    assert.equal(service.packPromises.size, 0);
    service.dispose(); assert.equal(service.packCache.size, 0);
});

test('a timeout that already fired rejects immediately rather than leaving the image promise hanging', async () => {
    const original = globalThis.Image;
    globalThis.Image = class { set src(value) { this.url = value; } };
    try {
        const controller = new AbortController(); controller.abort();
        const service = new CharacterVisualService({ storage: null });
        await assert.rejects(service.loadImage('broken.png', controller.signal), /aborted/);
    } finally { globalThis.Image = original; }
});

test('Dino Run selects its side-view pack and keeps the normal lite pack available for fallback', async t => {
    const service = new CharacterVisualService({ storage: null });
    t.after(() => service.dispose());
    const requests = [];
    service.loadPair = async (slug, variant) => {
        requests.push([slug, variant]);
        if (slug === 'uzudi' && variant === 'runner') throw new Error('missing runner art');
        return { slug, variant, image: { width: 960, height: 960 }, atlas: { meta: { variant } } };
    };
    assert.equal((await service.loadPack('darya', 'lite', { sideView: true })).variant, 'runner');
    assert.equal((await service.loadPack('darya', 'lite')).variant, 'lite');
    assert.equal((await service.loadPack('uzudi', 'lite', { sideView: true })).variant, 'lite');
    assert.equal((await service.loadPack('arsal', 'lite', { sideView: true })).variant, 'lite');
    assert.equal((await service.loadPack('helia', 'lite', { sideView: true })).variant, 'runner');
    assert.equal((await service.loadPack('helia', 'lite')).variant, 'lite');
    assert.deepEqual(requests, [
        ['darya', 'runner'], ['darya', 'lite'], ['uzudi', 'runner'], ['uzudi', 'lite'],
        ['arsal', 'lite'], ['helia', 'runner'], ['helia', 'lite'],
    ]);
});

test('environment requests yield when the player promotes a pending background sprite', async t => {
    const service = new CharacterVisualService({ storage: null });
    t.after(() => service.dispose());
    service.loadPair = async (slug, variant) => ({ slug, variant });
    const npc = service.loadPack('negar', 'runtime', { background: true });
    assert.equal(service.hasForegroundLoad, false);
    const player = service.loadPack('negar', 'runtime');
    assert.equal(service.hasForegroundLoad, true);
    assert.equal(service.cancelBackgroundLoads(), 0);
    const [one, two] = await Promise.all([npc, player]);
    assert.equal(one, two);
    assert.equal(service.hasForegroundLoad, false);
});
