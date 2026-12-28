# Mobile-06 — Rendering, Frame Pacing & Battery-Aware Lifecycle

This release strengthens the existing Canvas2D renderer and 60 Hz fixed-step game runtime. It does **not** replace the engine, promise an FPS number on phones, change score calculations or introduce background polling.

## Delivered

### 1. Stop inactive animation loops

- The shared `GameRuntime` **cancels pending requestAnimationFrame** on `pause()`, does not schedule frames while paused or while the tab is hidden, and restarts exactly one RAF on `resume()`.
- `resume()`, `visibilitychange` and `stop()` discard stale simulation accumulator and timestamps. Returning after a long background interval cannot fast-forward gameplay or trigger catch-up spikes.
- Gamepad pause/resume navigation remains active through one cancellable **125 ms (~8 Hz) idle input poll**, rather than a 60/120 Hz visual RAF loop. Idle input polling stops completely while the tab is hidden or the runtime stops, and never updates game simulation.
- A rendering error continues to be recoverable. `start()` and `resume()` are idempotent.

Browsers usually pause RAF when tabs are hidden, but not when an app is merely in a paused menu. Explicit cancellation prevents useless callback work in the latter case.

### 2. Low-cost idle presentation

- `FrameRatePolicy` separates the **60 Hz fixed simulation** from the **presentation cap**: menu/boot/loading renders are capped at 30 Hz. Active gameplay respects the saved `30`, `60` or adaptive `auto` preference.
- Paused/result sessions submit no game frames because of the runtime lifecycle guard, not merely a 30 Hz cap.
- The existing `RenderQuality` still adapts pixel ratio, pixel budget and render rate after sustained slow frames; user-selected quality and frame rate are never silently rewritten.
- Game start restores the preferred gameplay cap without changing elapsed simulation time.

### 3. Eliminate per-frame layout reads

- With ResizeObserver, `RendererService.ensureSize()` reuses cached viewport dimensions and Canvas2D backbuffer geometry. It no longer runs `clientWidth` / `getBoundingClientRect` on every frame.
- Dirty layout, DPR changes, explicit resize and the no-ResizeObserver fallback still trigger a real size check. No backbuffer resolution or art-quality ceilings have been raised.

### 4. Evidence rather than invented battery results

- The existing opt-in `?deviceQa=1` module additionally records a bounded `frameCpuWorkMs` distribution (JavaScript wall time per game RAF callback).
- Production users incur **no additional per-frame timing calls**; the observer is attached only in QA mode.
- This measures neither GPU execution time nor energy use. Thermal and battery measurements require real phones.

## 3.43.0 sustained presentation

The Game Studios performance and QA review compared the renderer to `393b0d6c`. Both versions used the Classic Canvas runtime. The optional pass uses the pinned Three.js 0.185.1 module. The simulation, input, character sheets, score rules and saved graphics preferences remain unchanged.

The first density increase still needs four stable two-second windows. If the higher density fails in its first window, another attempt waits for eight stable windows, then up to sixteen. A successful window, session boundary or long gap restores the initial policy. This limits repeated canvas resizes. A slow presentation still lowers quality promptly.

The deterministic pressure test provides 180 seconds of intervals on the balanced device tier. It feeds 30 Hz above a density of 1.3 and 60 Hz otherwise. These are counts from a synthetic controller input.

| Policy | Density changes before | After | Slow intervals before | After |
| --- | ---: | ---: | ---: | ---: |
| Touch default, high detail | 44 | 14 | 184 | 64 |
| Auto | 35 | 13 | 1,080 | 420 |

The smooth direct path needs a single visible bitmap. At 390 × 844 CSS pixels and DPR 2, the idle staging canvas decreased from 780 × 1,688 pixels to 1 × 1. The full buffer is available on the first staged draw, including integer pixel scaling, low-latency and reset paths. This difference is a count of logical pixels. Browser memory allocation depends on the compositor.

Moving a tab to the background frees the active lighting layer and its WebGL context. A paused game waits for resume before recreating that layer. If at least 12 of 36 intervals exceeded 42 ms, the existing Canvas fallback stays active through visibility changes for the rest of the session. A new stage can try WebGL again.

The targeted tests reproduced five failures on the base version. All 69 checks across the nine suites below passed after the change. A functional Chromium smoke test switched from direct to staged drawing and back at 390 × 844 DPR 2 and 1440 × 900 DPR 1. Both preserved the sampled RGBA value. A simulated visibility change, pause, recovery and overload released the context and kept the cinematic fallback available. A test override allowed SwiftShader to exercise the optional layer. Energy, temperature, frame pacing on physical phones and resident memory still require device evidence.

```sh
cd demian
node --test tests/js/{StageFinish,RenderQuality,GameRuntime,GameLoopStep17,ThreeObjectIds,CafeArchitectureBoundary,open-world/OpenWorldRendering,mobile/Mobile06RuntimeEnergy,mobile/SustainedPresentation}.test.js
npm run validate:skills
```

## Automated acceptance gates

- New `Mobile06FrameBudget.test.js`: idle/gameplay rate selection, ResizeObserver fast path and missing-observer fallback, QA distribution bounds and consent.
- New `Mobile06RuntimeEnergy.test.js`: pending RAF cancellation, no hidden/paused wakeups, single resume scheduling, no catch-up after background, 60 Hz fixed simulation under 30 Hz presentation, and QA callback failure isolation.
- Existing Device QA browser flow now asserts 30 FPS menu cap, nonzero opt-in CPU samples and no pending RAF after pause in 320×568, 390×844, 844×390 and desktop profiles.
- All previous tests remain in CI: core JS tests, art/character/asset validators, build/atomic export, identity, Coffee Crash, Device QA, Mobile-04 network, Mobile-05 touch, both mid-tier and low-end six-game benchmarks, and SQLite/MySQL PHP API tests.

## Intended execution

```sh
cd demian
npm ci
npm run test:ci
npm run validate:final
npm run build:static
npm run validate:static-assets
npx playwright install chromium --only-shell
npm run test:device-qa:browser
npm run test:mobile-touch:browser
npm run benchmark:mobile:ci
DEMIAN_MOBILE_BENCH_PROFILE=low-mobile npm run benchmark:mobile
```

## Limits and follow-ups

1. **Headless Chromium is not a physical phone.** It does not supply real GPU power, temperature, battery drain, iOS WebKit timing, or touch-to-photon latency.
2. Menu redraw rate and JS callback count can be asserted; energy savings must be measured independently on Android/iOS hardware.
3. Physical-device QA remains open: [#7](https://github.com/Parsa-Emami/Demian/issues/7).
4. Hosting under a nested path still requires the independent font URL fix: [#12](https://github.com/Parsa-Emami/Demian/issues/12).
5. The existing dynamic DPR/quality budget already handles coarse quality scaling. This phase changes **when** sizing work happens, not the authored sprite fidelity or source art.

## References

- [MDN requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)
- [MDN Page Visibility API](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API)
- [MDN ResizeObserver](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver)

## 3.43 practice verification

Use the [device capture procedure](../P0_STABILITY_AND_DEVICE_QA.md) on Android Chrome and iPhone Safari. On the Classic build use the two available subjects, Helia and Hannaneh, and the games shown by this build. Record OS, browser, power mode, brightness, charge state, network and release before comparing runs. Keep single-device conditions constant and retain each cold and repeat visit. Do not mix a backgrounded launch with uninterrupted measurements.

1. Open the published Practice URL with `?deviceQa=1`. Start recording in the menu before selecting a game. The panel shows active time and the most recent launch. It samples only during recording. The download stays local.
2. Enter Open World and Dino Run with each hero. Return to the menu and repeat. Rotate in motion, pause, switch apps, use browser back/forward and resume. Verify that held controls clear, the character stays grounded, the manual pause survives and simulation time does not jump.
3. Play for 15 active minutes on each device. Capture OS process and GPU memory, energy and thermal traces separately. Repeat with the same settings on the comparison release. Include a background and resume cycle and check for reloads. Preserve any crash or thermal warning even if there is no JSON after a process kill.
4. Save the JSON and compare `frameRates` by target cap. A 60 Hz p95 uses 20 ms, a 30 Hz p95 uses 40 ms. More than 20 intervals are needed per rate. Check the duration and sample count of every segment. A short good interval cannot prove sustained performance. Mixed legacy samples are inconclusive. The histogram covers all intervals even after the 100-segment detail limit.
5. The first 64 `firstPlayableFrames` entries measure game launch to a submitted frame after the loader closes. They exclude the initial page navigation. `sequence` records launch order and does not infer cache state. Interrupted launches are omitted. JS heap, RAF and manual battery notes cannot certify physical memory, input-to-photon time, battery drain or temperature.

For the reproducible local A/B run, serve two complete builds from separate directories. Run from `demian` with the previous build path first. Use an idle host and keep stdout for the machine-readable result. The harness alternates builds, measures the first launch and the return from menu, and checks for visible scenery and the requested character. It uses software Chromium with 8 Mbps down, 2 Mbps up, 80 ms latency and CPU slowdown factor 2.

```sh
node tools/qa/compare_practice_entry.mjs /path/to/previous _site 2 > entry.json
```

The opt-in QA path and the browser comparison support diagnosis. Physical acceptance remains pending until matching handset traces are reviewed. See the [Caspian comparison procedure](../../../engines/Caspian/README.md) for the separate Unreal run.
