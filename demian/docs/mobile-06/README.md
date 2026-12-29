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

## 3.44.0 frame pacing and measurement

Follow the [device lab protocol](device-lab.md) to record Android battery statistics or iOS battery level and thermal state, optionally alongside a surface probe. The public Practice link contains no native measurement code. The comparison tool checks local recordings and leaves physical approval to the reviewer.

Open World now excludes opaque floor and architecture pixels before drawing the sky and passing bodies. Partial crossings retain weighted restoration. The sky can reuse a stable panorama of at most 400,000 pixels. Rain, contact lighting, actors and UI remain live. Hot HUD values only write to the DOM on change. Presentation density, motion preferences, fixed-step simulation and collision data keep their existing contracts.

### Reproduce a browser run

From this directory's project root (`demian/`), build the static preview or set `DEMIAN_QA_RELEASE_DIR` to an exported site. Use new private output paths for each run. Set `DEMIAN_BROWSER_EXECUTABLE` for a local Chromium executable if needed.

```sh
node tools/device-lab/benchmark.mjs phone "$HOME/demian-phone.json" 900
node tools/device-lab/benchmark.mjs desktop "$HOME/demian-desktop.json" 900 --strict
```

The benchmark uses a fresh browser context with software rendering. It moves for six seconds and rests for three, changes between Helia and Hannaneh every five cycles, and visits save points. Phone emulation uses 390 × 844 at DPR 2 and touch events. Desktop uses 1366 × 768 and keyboard events. The output contains sampled cache and chunk counts, JS callback work and the raw opt-in report. Run one profile at a time under comparable load. Keep the data private.

The separate `sustained60` assessment requires at least 900,000 active milliseconds of 60 Hz samples. It uses successive active minutes per rate, splitting at the first whole frame after each minute. A window fails below 58 submissions/s, above 20 ms p95 or above 34 ms p99. Any final partial window of at least five seconds also counts. The aggregate still includes shorter tails. Pauses contribute no time. A missing, truncated or inconsistent series is inconclusive. The bounded recording stores 60 complete windows per rate and one partial window. The optional `--strict` flag fails after writing evidence unless this assessment passes. Legacy aggregate markers retain their previous definitions. All times describe browser submissions. Actual display pacing requires device capture.

### Verification notes

The performance and visual QA pass used draw-call profiling, real touch events in Chromium emulation, contact and clip tests, both Classic examples and the Caspian comparison workflow. The initial development run passed 1,570 JavaScript tests and the skill integrity, UI and motion checks. In a short software run, 4,639 intervals over 98.91 seconds averaged 46.9 FPS. The first minute failed the pacing thresholds. This leaves sustained hardware performance open. See [Caspian](../../../engines/Caspian/README.md) for the separate 64-frame comparison with desktop, portrait, standard and reduced motion. A standalone C++ replay alone provides no Editor evidence.

### Short turns after releasing input

The legacy 16.4 browser test exposed a stop facing south after a northeast input. The world heading had already changed while the animated pose was still partway through its turn. Releasing the controls reset visual progress on every stationary tick. The motion driver now completes the remaining sectors during the stop without moving the feet or issuing another contact. The regression checks both bound Classic characters, every pair of eight directions and holds of one, two and three fixed ticks. That gives 384 cases. The original browser assertion still requires the exact directional idle exposure.

## 3.45.0 · Sharing a pose within one frame

In Open World, the water reflection, player reveal and contact mask can need the same animated body. The player layer uses integral screen bounds with a two-pixel guard on each edge. The painter keeps its fractional anchor, and the body is copied at native scale. Floor lighting, rim light, cover, the reveal gradient and abilities stay separate. The layer is cleared before reuse. Only the canvas allocation survives the frame. It occupies at most 512 × 512 RGBA pixels (1 MiB of pixel data). The original path handles small poses, rotation, missing or lost canvases and oversize bounds. The game still uses the same art, camera, display budgets and simulation clock.

Dino Run projects each encounter once per snapshot and skips unchanged HUD writes. The course, collision, rewards, interpolation, jump and slide timing are unchanged. The device lab now compares two local recordings on the same phone. Use the [measurement guide](device-lab.md) to compare the worst gameplay minute alongside whole-device battery use and thermal status.

The performance-optimization and Game Studios QA guides informed profiling and review. Run these checks from demian after building the Practice release.

```sh
node --test tests/js/open-world/*.test.js tests/js/dino-run/RunnerFrameWork.test.js tests/js/mobile/DeviceLab*.test.js
node tools/device-lab/benchmark.mjs phone /tmp/demian-345-phone.json 900 --strict
```

Use a new output path on each run. The benchmark saves the report before the strict assertion. Keep an outside-target result and investigate the per-minute intervals. A successful software run cannot certify physical display timing. Separate measurements on Android and iPhone and the Unreal texture HUD check remain open.

On the development build, 1,579 JavaScript tests and 55 character generation checks passed. At fixed input ticks across both Classic players with standard and reduced motion, all 40 sampled Dino Run frames matched the previous canvas pixels exactly. The 124 Open World samples matched pose and camera. About 0.493% of Open World pixels changed across all samples, primarily around the composited body and water. The comparison used software Chromium and excluded the DOM and hardware post-processing. No character artwork or approvals changed.

## 3.46.0 · Presentation deadlines and working memory

The Classic 2D runtime schedules presentation against elapsed callbacks. It carries the fractional deadline forward, including up to 2 ms of early arrival at 60 Hz, and discards missed presentation slots after a stall. Repayment of simulation debt cannot spend a second presentation slot. The 60 Hz physics accumulator, scoring, render quality, pixel budgets and the per-minute acceptance thresholds are unchanged.

At 60 Hz with alternating 1.5 ms early callbacks, the 10-second synthetic replay includes the initial draw and reaches 601 presentations while retaining 600 fixed steps. Coverage also includes the 30 FPS cap, duplicate callbacks, 59.94, 61, 120 and 144 Hz inputs, recovery, suspension and resume. The current Classic runtime digest was reviewed for this scheduling change. Historical pins remain unchanged.

The player, reveal and contact surfaces keep their full native bounds. After 30 consecutive uses that require half the allocation or less, each surface retains the largest width and height needed during that window, rounded up in 64-pixel blocks. A 384 × 384 surface used at 186 × 186 therefore contracts to 192 × 192 without scaling the drawing. Growth is immediate. A static scene repaint at constant dimensions resets its context once. Hidden minimaps stop drawing, and identical character labels stop replacing text nodes.

The performance optimization, Game Studios QA planning and evidence review guides informed the work. The focused runtime, buffer, HUD and cadence tests passed. The comparison of browser animation callbacks with submitted frames is diagnostic. Physical frame timing, power and heat on Android and iPhone and the independent Unreal texture HUD still require hardware evidence.

## 3.47.0 · On-device diagnostics and two-game verification

In the opt-in QA panel, a player can see remaining active time, frame delivery and the current 60 Hz verdict, then stop recording automatically at 15 minutes. Normal gameplay does not mount this panel. The [device lab guide](device-lab.md) covers per-minute time alignment with OS samples, gaps, the independent Dino Run and Open World browser checks and the distinction between loop work and display timing.

Performance profiling and Game Studios QA planning and evidence review informed this change. Focused tests exercised minute boundaries, loss and restart, incomplete thermal samples, controller lifecycle, missing measurements and backward compatibility. The thresholds, simulation step, character artwork and render settings are unchanged. Physical Android and iPhone measurements and the Unreal texture HUD remain separate checks.

## 3.47.1 · Eight Practice routes

After Hours and Café Rush skip unchanged HUD writes. Rush stores one sign metric per station and invalidates it on text, font or scale changes. Boss health indicators keep stable attributes. Drift reuses local tray materials for the current context and cup count. The common café tile selector compares the camera, loading policy, profile and retry deadline before doing work.

The performance optimization guide and the Game Studios QA plan and evidence review informed the profiling and regression checks. The arcade and mobile test suites cover cache invalidation and actual player progress. See [device lab](device-lab.md) for the per-game evidence. The two character sheets, poses, step rate, frame budgets and scoring rules are unchanged. Phone measurements and independent Unreal Editor testing require separate evidence.
