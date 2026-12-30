import assert from 'node:assert/strict';

export function observeDisplay(host = window) {
    const app = host.demianGameApplication;
    const renderer = app.rendererService, quality = app.renderQuality;
    const session = app.deviceQa.session;
    const changes = [];
    let last, handle, observed = 0, count = 0;

    function sample() {
        if (session.frames.count === count) return;
        count = session.frames.count;
        observed++;
        if (last && last.width === renderer.logicalWidth && last.height === renderer.logicalHeight
            && last.level === quality.level && last.pixelRatio === renderer.pixelRatio
            && last.adaptive === quality.adaptiveDensity && last.quality === quality.profile.quality
            && last.look === host.demianPreview.look && last.explicit === app.settings.qualityExplicit) return;
        last = { atMs: session.activeMs, frame: count, look: host.demianPreview.look,
            quality: quality.profile.quality, level: quality.level, adaptive: quality.adaptiveDensity,
            explicit: app.settings.qualityExplicit, tier: app.performanceProfile.tier,
            pixelRatio: renderer.pixelRatio, maxPixelRatio: quality.profile.maxPixelRatio,
            width: renderer.logicalWidth, height: renderer.logicalHeight, mode: renderer.presentationMode,
            canvasWidth: renderer.canvas.width, canvasHeight: renderer.canvas.height };
        changes.push(last);
    }

    function tick() {
        sample();
        handle = host.requestAnimationFrame(tick);
    }
    tick();
    return { stop() {
        host.cancelAnimationFrame(handle);
        sample();
        return { observed, count, changes };
    } };
}

export function inspectPixels() {
    const { canvas, context2d } = window.demianGameApplication.rendererService;
    const { width, height } = canvas;
    const { data } = context2d.getImageData(0, 0, width, height);
    const colors = new Set();
    for (let i = 0; i < data.length; i += 4 * 67) {
        if (data[i + 3] > 0) colors.add((data[i] << 16) + (data[i + 1] << 8) + data[i + 2]);
    }
    return { width, height, sampledColors: colors.size, contextLost: context2d.isContextLost() };
}

export function displayStats(run) {
    const { display, pixels, pinHigh, look, report } = run;
    const { changes, observed, count } = display;
    assert.equal(count, report.frameIntervalMs.count, 'Incomplete display evidence');
    assert.ok(observed > 0 && observed <= count && changes.length && changes.length <= observed);
    assert.equal(typeof pinHigh, 'boolean');
    for (const row of changes) {
        assert.equal(row.look, look);
        assert.equal(row.quality, 'high');
        assert.equal(row.explicit, pinHigh);
        if (pinHigh) assert.ok(row.level === 3 && !row.adaptive && row.maxPixelRatio === 2, 'Unpinned quality');
        assert.ok(row.width > 0 && row.height > 0 && row.pixelRatio > 0 && row.level >= 1 && row.level <= 3);
        assert.ok(row.frame <= count && row.atMs <= report.activeGameplayMs);
    }
    assert.ok(pixels.width > 0 && pixels.height > 0 && pixels.sampledColors > 32 && !pixels.contextLost,
        'Blank canvas or lost context after play');
    const range = key => {
        const values = changes.map(row => row[key]);
        return [Math.min(...values), Math.max(...values)];
    };
    return { width: range('width'), height: range('height'), pixelRatio: range('pixelRatio'),
        level: range('level'), adaptive: changes.some(row => row.adaptive), tier: changes[0].tier,
        pinHigh, changes: changes.length, observed, sampledColors: pixels.sampledColors };
}
