export function observeBrowserCadence(host = window) {
    const renderer = host.demianGameApplication.rendererService;
    let start, previous, before, intervals = 0, submitted = 0, empty = 0;
    let over20 = 0, over34 = 0, longestMs = 0, stopped = false;
    function observe(at) {
        if (stopped) return;
        const current = renderer.presentedFrames;
        if (previous === undefined) start = at;
        else {
            intervals++;
            const dt = at - previous;
            if (dt > 20) over20++;
            if (dt > 34) over34++;
            longestMs = Math.max(longestMs, dt);
            if (current === before) empty++;
            submitted += current - before;
        }
        previous = at;
        before = current;
        handle = host.requestAnimationFrame(observe);
    }
    let handle = host.requestAnimationFrame(observe);
    function snapshot() {
        const elapsedMs = previous === undefined ? 0 : previous - start;
        return { elapsedMs, intervals, submitted, empty, over20, over34, longestMs,
            callbacksPerSecond: elapsedMs > 0 ? intervals * 1000 / elapsedMs : null };
    }
    return {
        snapshot,
        stop() {
            if (!stopped) host.cancelAnimationFrame(handle);
            stopped = true;
            return snapshot();
        },
    };
}
