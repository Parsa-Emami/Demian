// A combined average from a power-saving session cannot describe a single
// target. Accept legacy reports only when the entire history is unambiguous.
function atRate(report, fps) {
    if (Array.isArray(report.frameRates)) return report.frameRates.find(row => row?.targetFps === fps);
    const segments = report.targetSegments;
    if (report.segmentOverflow || !Array.isArray(segments) || !segments.length
        || !segments.every(row => row?.targetFps === fps)
        || segments.reduce((count, row) => count + row.intervals, 0) !== report.frameIntervalMs?.count) return;
    return report;
}

function intervalCheck(rate, targetMs) {
    const frames = rate?.frameIntervalMs;
    const valid = frames?.count > 0 && Number.isFinite(frames.p95) && frames.p95 > 0;
    return {
        status: !valid || frames.count <= 20 ? 'insufficient-data'
            : frames.p95 <= targetMs ? 'within-target' : 'above-target',
        observedMs: valid ? frames.p95 : null, targetMs,
    };
}

export function evaluateDeviceQaTargets(report = {}, { minActiveMs = 15 * 60_000 } = {}) {
    const high = atRate(report ?? {}, 60);
    const low = atRate(report ?? {}, 30);
    const activeMs = Number.isFinite(report?.activeGameplayMs) ? report.activeGameplayMs : 0;
    const fps = high?.averageRenderedFps;
    const validFps = Number.isFinite(fps) && fps > 0 && high.frameIntervalMs?.count > 20;
    const memory = report?.jsHeap ?? {};
    const growthPct = memory.supported && Number.isFinite(memory.firstBytes)
        && memory.firstBytes > 0 && Number.isFinite(memory.lastBytes) && memory.lastBytes > 0
        && memory.samples >= 2 ? (memory.lastBytes - memory.firstBytes) * 100 / memory.firstBytes : null;
    const checks = {
        fifteenMinutes: { status: activeMs >= minActiveMs ? 'observed' : 'insufficient-data',
            observedMs: activeMs, targetMs: minActiveMs },
        // Same 20% submission allowance at either cap.
        frameP95: intervalCheck(high, 20),
        frameP95At30: intervalCheck(low, 40),
        averageFps60: { status: !validFps ? 'insufficient-data' : fps >= 55 ? 'within-target' : 'below-target',
            observedFps: validFps ? fps : null, targetFps: 60 },
        heapGrowth: { status: growthPct === null ? 'unsupported'
            : growthPct > 10 ? 'investigate' : 'within-proxy-target',
            observedPercent: growthPct, targetPercent: 10 },
        touchToPhoton: { status: 'requires-physical-measurement', targetMs: 100 },
        thermalAndBattery: { status: 'requires-physical-measurement' },
    };
    return {
        schemaVersion: 1, evidenceType: 'browser-measurements-only',
        productionCertified: false, physicalPhoneVerified: false, checks,
        constraints: ['Heap is JavaScript-only and subject to GC effects. It cannot prove a leak.',
            'Frame p95 measures the submitted RAF interval and excludes GPU presentation.',
            'The 60 FPS criterion cannot pass on a device configured to 30 FPS.',
            'Touch-to-photon, heat and battery require external physical tools.',
            'A 15-minute measured session on each actual Android/iOS target is required.'],
    };
}
