import test from 'node:test';
import assert from 'node:assert/strict';
import RenderQuality from '../../resources/js/game/performance/RenderQuality.js';
import RendererService, { smoothPresentationGrid } from '../../resources/js/game/services/RendererService.js';

function sample(policy, frames, dt) {
    for (let frame = 0; frame < frames; frame++) policy.observe(dt);
}

test('auto quality drops under sustained load and recovers slowly within the detected ceiling', () => {
    const policy = new RenderQuality('balanced');
    assert.equal(policy.profile.quality, 'balanced');
    sample(policy, 61, 1 / 30);
    assert.equal(policy.profile.quality, 'performance');
    sample(policy, 61, 1 / 30);
    assert.equal(policy.economical, true);
    assert.deepEqual(smoothPresentationGrid(390, 844, 3, policy.profile.maxPixelRatio, policy.profile.pixelBudget),
        { logicalWidth: 312, logicalHeight: 675 });
    sample(policy, 450, 1 / 60);
    assert.equal(policy.economical, true);
    sample(policy, 60, 1 / 60);
    assert.equal(policy.economical, false);
    sample(policy, 1200, 1 / 60);
    assert.equal(policy.profile.quality, 'balanced');
});

test('manual quality does not move with frame samples and long gaps reset the auto window', () => {
    const policy = new RenderQuality('balanced');
    policy.setPreference('high');
    sample(policy, 250, .05);
    assert.equal(policy.profile.quality, 'high');
    policy.setPreference('auto');
    sample(policy, 40, .033);
    policy.observe(12);
    sample(policy, 40, .033);
    assert.equal(policy.profile.quality, 'balanced');
});

test('feedback follows constrained hardware or the active performance profile without changing resolution', () => {
    const constrained = new RenderQuality('performance');
    constrained.setPreference('high');
    assert.equal(constrained.profile.quality, 'high');
    assert.equal(constrained.economicalFeedback, true);
    assert.equal(constrained.economical, false);

    const normal = new RenderQuality('balanced');
    assert.equal(normal.economicalFeedback, false);
    normal.setPreference('performance');
    assert.equal(normal.economicalFeedback, true);
    normal.setPreference('auto');
    assert.equal(normal.economicalFeedback, false);
    sample(normal, 61, 1 / 30);
    assert.equal(normal.economicalFeedback, true);
});

test('a same-size smooth frame can draw once, with a staged fallback on resize, game changes and low latency', () => {
    const copies = [];
    const target = () => ({ setTransform() {}, fillRect() {}, drawImage(image) { copies.push(image); } });
    const renderer = Object.assign(Object.create(RendererService.prototype), {
        canvas: { width: 780, height: 1688 }, stagingCanvas: { width: 780, height: 1688 },
        context2d: target(), stagingContext: target(), canPresentDirect: true,
        presentationMode: 'smooth', logicalWidth: 780, logicalHeight: 1688, presentationScale: 1,
        ensureSize() {}, presentedFrames: 0, surfaceRevision: 0,
    });
    function check(request, staged) {
        const before = copies.length;
        const ctx = renderer.beginFrame('#123', {direct: request});
        assert.equal(ctx, staged ? renderer.stagingContext : renderer.context2d);
        assert.equal(renderer.bufferContext, ctx);
        assert.equal(renderer.bufferCanvas, staged ? renderer.stagingCanvas : renderer.canvas);
        assert.equal(renderer.present(), true);
        assert.equal(renderer.frameOpen, false);
        assert.equal(copies.length - before, Number(staged));
        if (staged) assert.equal(copies.at(-1), renderer.stagingCanvas);
    }
    check(true, false);
    check(false, true);
    renderer.canvas.height++;
    check(true, true);
    renderer.canvas.height--;
    renderer.canPresentDirect = false;
    check(true, true);
    renderer.canPresentDirect = true;
    renderer.presentationMode = 'pixel';
    check(true, true);
    renderer.presentationMode = 'smooth';
    check(true, false);
    renderer.resetState({ clear: true });
    assert.equal(renderer.bufferCanvas, renderer.stagingCanvas);
    assert.equal(renderer.presentedFrames, 7);
    assert.equal(copies.length, 5);
});

test('touch defaults keep detailed assets, react to sustained misses and restore density slowly', () => {
    const policy = new RenderQuality('balanced');
    policy.setPreference('high', true);
    const { maxWidth, maxTiles, concurrency } = policy.profile;
    assert.equal(policy.profile.maxPixelRatio, 2);
    sample(policy, 7, .055);
    policy.observe(.35);
    sample(policy, 7, .055);
    assert.equal(policy.profile.maxPixelRatio, 2);
    policy.observe(.055);
    assert.deepEqual(policy.profile, { quality: 'high', maxWidth, maxTiles, concurrency, maxPixelRatio: 1, pixelBudget: 1000000 });
    sample(policy, 120, .05);
    assert.equal(policy.profile.maxPixelRatio, 1);
    sample(policy, 420, 1 / 60);
    assert.equal(policy.profile.maxPixelRatio, 1);
    sample(policy, 100, 1 / 60);
    assert.equal(policy.profile.maxPixelRatio, 1.35);
    sample(policy, 500, 1 / 60);
    assert.equal(policy.profile.maxPixelRatio, 2);
    policy.resetMeasurements();
    sample(policy, 8, 1 / 30);
    assert.equal(policy.profile.maxPixelRatio, 1.35);
    policy.setPreference('high', false);
    sample(policy, 120, .05);
    assert.equal(policy.profile.maxPixelRatio, 2);
});

test('constrained touch defaults start at native CSS density without overriding saved preferences', () => {
    const policy = new RenderQuality('performance');
    policy.setPreference('high', true);
    sample(policy, 1000, 1 / 60);
    assert.equal(policy.profile.maxPixelRatio, 1);
    assert.equal(policy.profile.quality, 'high');
    policy.setPreference('high');
    assert.equal(policy.profile.maxPixelRatio, 2);
    policy.setPreference('balanced', true);
    sample(policy, 220, .045);
    assert.equal(policy.profile.maxPixelRatio, 1.35);
});
