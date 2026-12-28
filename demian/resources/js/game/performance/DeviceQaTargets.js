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

function sustained60(rate, minimumMs) {
    const pacing = rate?.pacing;
    const windows = pacing?.windows;
    const target = { targetFps: 60, minWindowFps: 58, maxP95Ms: 20, maxP99Ms: 34, minimumMs };
    const incomplete = { ...target, status: 'insufficient-data' };
    if (!Array.isArray(windows) || !windows.length || pacing.overflow !== 0
        || !Number.isFinite(rate.activeGameplayMs) || rate.activeGameplayMs < minimumMs) return incomplete;
    let activeMs = 0, count = 0, worstFps = Infinity, worstP95Ms = 0, worstP99Ms = 0;
    const failedMinutes = [];
    for (const [i, row] of windows.entries()) {
        if (!row || !Number.isSafeInteger(row.intervals) || row.intervals <= 0
            || ![row.activeMs, row.p95Ms, row.p99Ms].every(x => Number.isFinite(x) && x > 0)
            || row.p95Ms > row.p99Ms || (i < windows.length - 1 && row.activeMs < 60_000)) return incomplete;
        activeMs += row.activeMs;
        count += row.intervals;
        if (row.activeMs < 5000) continue;
        const fps = 1000 * row.intervals / row.activeMs;
        worstFps = Math.min(worstFps, fps);
        worstP95Ms = Math.max(worstP95Ms, row.p95Ms);
        worstP99Ms = Math.max(worstP99Ms, row.p99Ms);
        if (fps < target.minWindowFps || row.p95Ms > target.maxP95Ms || row.p99Ms > target.maxP99Ms) {
            failedMinutes.push(i + 1);
        }
    }
    if (!Number.isFinite(worstFps) || Math.abs(activeMs - rate.activeGameplayMs) > .01
        || count !== rate.frameIntervalMs?.count) return incomplete;
    return { ...target, status: failedMinutes.length ? 'outside-target' : 'within-target',
        worstFps, worstP95Ms, worstP99Ms, failedMinutes };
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
        sustained60: sustained60(high, minActiveMs),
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
