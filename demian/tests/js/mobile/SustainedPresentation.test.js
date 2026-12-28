import test from 'node:test';
import assert from 'node:assert/strict';
import RenderQuality from '../../../resources/js/game/performance/RenderQuality.js';
import RendererService from '../../../resources/js/game/services/RendererService.js';

function exercise(policy, duration, interval) {
    let changes = 0, misses = 0;
    for (let t = 0; t < duration;) {
        const dt = interval(policy.profile);
        if (dt > .023) misses++;
        if (policy.observe(dt)) changes++;
        t += dt;
    }
    return { changes, misses };
}

for (const touch of [true, false]) {
    test(`repeated failed density upgrades back off without locking out recovery, touch=${touch}`, () => {
        const policy = new RenderQuality('balanced');
        if (touch) policy.setPreference('high', true);
        const ceiling = policy.profile;
        const { changes, misses } = exercise(policy, 180,
            profile => profile.maxPixelRatio > 1.3 ? 1 / 30 : 1 / 60);
        assert.ok(changes <= 16, 'density changes ' + changes);
        assert.ok(misses <= (touch ? 72 : 480), 'slow intervals ' + misses);
        exercise(policy, 44, () => 1 / 60);
        assert.equal(policy.profile, ceiling);
    });
}

test('a session boundary clears previous failed density probes and preserves the active level', () => {
    const policy = new RenderQuality('balanced');
    policy.setPreference('high', true);
    exercise(policy, 12, profile => profile.maxPixelRatio > 1.3 ? 1 / 30 : 1 / 60);
    policy.resetMeasurements();
    assert.equal(policy.profile.maxPixelRatio, 1);
    exercise(policy, 8.5, () => 1 / 60);
    assert.equal(policy.profile.maxPixelRatio, 1.35);
});

function surface(t, canPresentDirect = true) {
    const ratio = Object.getOwnPropertyDescriptor(globalThis, 'devicePixelRatio');
    Object.defineProperty(globalThis, 'devicePixelRatio', { configurable:true, value:2 });
    t.after(() => {
        if (ratio) Object.defineProperty(globalThis, 'devicePixelRatio', ratio);
        else delete globalThis.devicePixelRatio;
    });
    const context = () => ({ setTransform() {}, fillRect() {}, drawImage() {} });
    return Object.assign(Object.create(RendererService.prototype), {
        canPresentDirect, canvas:{ width:1, height:1 }, stagingCanvas:{ width:1, height:1 },
        context2d:context(), stagingContext:context(), container:{ dataset:{} }, lostContexts:new Set(),
        dimensions:() => ({ width:390, height:844 }), presentationMode:'smooth', surfaceRevision:0,
        quality:{ quality:'high' }, smoothMaxPixelRatio:2, smoothPixelBudget:2200000, presentedFrames:0,
    });
}

test('direct phone rendering reserves only the visible surface and reuses a full backbuffer on demand', t => {
    const renderer = surface(t);
    const pixels = () => renderer.stagingCanvas.width * renderer.stagingCanvas.height;
    renderer.resize(2);
    assert.equal(renderer.canvas.width * renderer.canvas.height, 780 * 1688);
    assert.equal(pixels(), 1);
    assert.equal(renderer.beginFrame('#123', {direct:true}), renderer.context2d);
    renderer.present();
    assert.equal(pixels(), 1);
    assert.equal(renderer.beginFrame(), renderer.stagingContext);
    assert.equal(pixels(), 780 * 1688);
    renderer.present();
    renderer.beginFrame('#123', {direct:true});
    renderer.present();
    assert.equal(pixels(), 1);
    renderer.dimensions = () => ({ width:844, height:390 });
    renderer.resize(2);
    assert.equal(pixels(), 1);
    renderer.resetState({ clear:true });
    assert.deepEqual(renderer.stagingCanvas, { width:1688, height:780 });
    assert.equal(renderer.presentedFrames, 4);
});

test('desynchronized and integer-scaled presentations retain their required staging surfaces', t => {
    const renderer = surface(t, false);
    renderer.resize(2);
    assert.deepEqual(renderer.stagingCanvas, { width:780, height:1688 });
    renderer.canPresentDirect = true;
    renderer.referenceHeight = 360;
    renderer.presentationMode = 'pixel';
    renderer.layoutDirty = true;
    renderer.resize(1);
    assert.equal(renderer.beginFrame('#123', {direct:true}), renderer.stagingContext);
    assert.deepEqual(renderer.stagingCanvas, { width:renderer.logicalWidth, height:renderer.logicalHeight });
});
