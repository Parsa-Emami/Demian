# Device lab · Android and iPhone

Run the commands from `demian/` with Node 24. These local tools combine operating system measurements with a Practice QA session. They never certify a phone or send readings to a server. Keep every recording outside the repository. Browser exports can include device labels and user-agent strings.

## Prepare a comparable run

Use the [Practice release](https://parsa-emami.github.io/Demian/?deviceQa=1) and check the version in the result. Synchronize clocks. Start unplugged, disable simulated conditions and keep brightness, radio, game settings and ambient conditions consistent. Record starting conditions privately. Use 60 Hz and the same map, route and character for each comparison. Test Open World and Dino Run separately. Start recording before launching the game. Play continuously for at least 15 **active** minutes. Repeat after cooldown. Avoid backgrounding and discard interrupted runs. Keep the hardware and browser checks in [the QA protocol](../P0_STABILITY_AND_DEVICE_QA.md).

## Android · Chrome or installed app

Connect one authorized phone over [wireless ADB](https://developer.android.com/tools/adb#wireless). Use the exact target in the first column of `adb devices`. The collector performs read-only service queries every 15 seconds. It rejects known emulator flags and explicit Android sensor overrides. No root access is needed.

```sh
mkdir -m 700 "$HOME/demian-lab"
adb devices
TARGET='replace-with-authorized-wireless-target'
node tools/device-lab/android.mjs "$TARGET" "$HOME/demian-lab/android.json" 1200
```

Wait for sampling to begin. In Practice open QA, press **شروع ثبت**, close QA and play. Press **توقف ثبت**, then **دانلود JSON**. Stop the host sampler with Ctrl+C or let it finish. Copy the browser export to the private folder as `qa.json`. Use a new output filename on every run. Failed recordings can leave an empty file.

```sh
node tools/device-lab/summary.mjs "$HOME/demian-lab/android.json" "$HOME/demian-lab/qa.json"
```

## iPhone · native capture harness

Open `tools/device-lab/ios/DemianLab.xcodeproj` on a Mac with Xcode 16 or later. Select an available bundle identifier, a signing team and a physical iPhone running iOS 17 or later. Build and install the Release configuration. Disconnect the cable and launch the app outside the debugger. The harness loads the published Practice URL in WKWebView. Wait for the menu, tap **Record** in the native bar, play, then tap **Stop** and **Export**. Use Files to save the single JSON privately. Avoid the page's own QA buttons during a recording.

```sh
node tools/device-lab/summary.mjs "$HOME/demian-lab/iphone.json"
```

This measurement includes the harness. Run Safari and installed web app checks separately. Keep [Instruments power traces](https://developer.apple.com/documentation/xcode/analyzing-your-app-s-battery-use) alongside the run when available.

## Optional surface thermometer · either platform

Synchronize a separate contact thermometer or calibrated surface logger with the phone. Keep its placement fixed, record at least once per minute and retain the original instrument log privately. Append `--surface "$HOME/demian-lab/probe.json"` to either summary command. Convert the instrument log to a JSON object with these fields.

| Field | Required value |
| --- | --- |
| `schema` | `1` |
| `source` | `"surface-probe"` |
| `position` | `"rear-top"`, `"rear-center"`, `"rear-bottom"` or `"screen-center"` |
| `samples` | Array of objects with `at` as an ISO UTC timestamp ending in Z and `surfaceC` as a measured number in °C |

Use strictly increasing timestamps and no more than 15,000 samples or 2 MiB. The report requires two or more readings inside the QA window. It reports the first, highest and last observations separately from internal sensors. A gap exceeding 90 seconds or missing more than a minute at either end raises `surface-sampling-gap`. Never translate an OS pressure category into a temperature.

## Interpret the results

- The report uses only samples inside the QA wall-clock window, including any menu time. Compare `observedMs` with `activeMs`. The frame p95 spans game render submissions across all rates. `frameIntervalP95At60Ms` isolates intervals targeting 60 Hz. `frameRates` retains per-rate active durations and diagnostics. Inconsistent counts or durations invalidate the report.
- `batteryDropPoints` is whole-device percentage-point change. [Android battery service](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android14-security-release/services/core/java/com/android/server/BatteryService.java#1171) readings can also yield charge loss in mAh and peak **battery** temperature in °C. These readings cannot attribute energy to the game. `energyWh` stays null.
- [Android thermal status](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android15-release/services/core/java/com/android/server/power/ThermalManagerService.java#663) and [Apple thermal state](https://developer.apple.com/documentation/foundation/processinfo/thermalstate-swift.enum) are pressure categories. The iPhone harness reads [battery level](https://developer.apple.com/documentation/uikit/uidevice/batterylevel) and system pressure only. For a numerical surface temperature, log an external probe separately with its location and timestamps.
- Missing, increasing or flat levels yield null for that change. External or unknown power, short runs, mixed or unidentified games, pauses, background transitions, incomplete lifecycle history and large OS coverage gaps suppress both drops. Check warnings. Sparse samples can miss spikes. A time match cannot prove device identity.

## Compare releases on one phone

Keep each run in its own private directory outside the checkout. Use `device.json` for the Android collector or iPhone export. Include `qa.json` for Android only. To compare surface temperatures, include `surface.json` from the same probe position in both directories. For each run save a `conditions.json` like the example below, substituting your own values.

```json
{"device":"phone-A","scenario":"open-world-helia-route1-high-60","ambientC":22}
```

Use a local alias for the same physical phone and a scenario label for the same browser, route, character, display and quality settings. Record ambient temperature in °C. Use the current iPhone harness for both versions. It keeps the viewport, pixel ratio, render settings and game quality while omitting the browser identifier, device label and manual notes. Check the OS and browser version manually. Start at comparable charge levels. Keep brightness fixed. Repeat the pair after cooldown.

```sh
node tools/device-lab/compare.mjs "$HOME/demian-lab/baseline" "$HOME/demian-lab/candidate"
```

The comparison checks raw recordings from two different releases with non-overlapping clocks. Each must have at least 15 active minutes at a fixed 60 Hz target and at most 30 seconds outside gameplay. Both active and OS observation durations must match within 30 seconds, two OS sampling intervals. The starting thermal category must match. Ambient, Android battery and optional surface starting temperatures must each match within 1 °C. These tolerances apply to the paired analysis only. Use the individual summary commands above to diagnose rejected runs.

`candidateMinusBaseline` gives signed differences. Battery percentage points and Android mAh are scaled to 15 minutes of observed OS time. An unavailable measure stays null and at least one shared battery measure is required. Read `warnings`, `worstThermal` and `failedMinutes` even when the command succeeds. A successful comparison can show a regression. For each evaluated gameplay minute, including a final window of at least five seconds, the target is ≥58 render submissions/s, p95 ≤20 ms and p99 ≤34 ms. Physical display timing and device identity remain unverified.

Run `node --test tests/js/mobile/DeviceLab*.test.js` to check the fixtures and reporting contract. Hardware and Xcode validation require separate runs.

### Browser scheduling diagnostics in 3.46.0

The benchmark starts a passive animation-frame observer after the first playable frame and stops it before opening the export panel. Each sample and the final result include cumulative `cadence` values. Compare callbacks per second, intervals over 20 or 34 ms, and callbacks without another renderer presentation. The observer measures intervals between adjacent browser callbacks and changes in the existing presentation counter. Its time boundaries differ slightly from the QA session. A callback gap can include work done by the game and by other processes.

The observer runs only inside the benchmark. It cannot change the render loop or the QA acceptance result. A 900-second run with `--strict` must still meet the original per-minute limits. A recorded callback or Canvas submission cannot establish display refresh, input-to-photon latency, battery or temperature.

## 3.47.0 · Reviewing a session on the phone

Open the Practice site with `?deviceQa=1`. Open QA, set the device label, optionally enable **توقف خودکار پس از ۱۵ دقیقه بازی فعال** and press **شروع ثبت**. Close QA and play. Auto-stop ends the recorder only. It never pauses the game, submits a result or uploads the recording. A fresh recording defaults to manual stop. The iPhone wrapper controls its own session and uses manual stop. Export before starting another run.

The progress bar counts active time across rates. The verdict uses the existing 60 Hz windows only. In a mixed run the metrics show the 60 Hz samples if present. At 30 Hz, or when fewer than 900 seconds target 60 Hz, a completed timer alone cannot give a passing 60 Hz result. Keep the game, quality and display settings fixed for field comparisons. Record real Android or iOS samples separately using the instructions above.

Each `frameRates[].pacing.windows[]` entry carries offsets in milliseconds from recording start. `startOffsetMs` is the previous submission for its first interval. `endOffsetMs` is its last submission. The difference can exceed `activeMs` across pauses. `slowestOffsetMs` identifies the end of the first longest interval. `precedingWorkP95Ms` and `slowestPrecedingWorkMs` summarize loop work observed after the previous submission and before the next one, including callbacks without a draw. `workIntervals` counts intervals with work measurements. Missing measurements are null. These diagnostics cannot separate GPU execution, OS scheduling, browser composition and game work, and never alter acceptance.

The summary and both sides of a comparison expose `windowTimeline`. A continuous single-rate, single-game trace can align QA timestamps with discharging OS samples. Each sample belongs to at most one window. An exact end timestamp belongs to the following window, except at the end of the recording. Coverage needs at least two readings, the first and last within 20 seconds of the window edges and no gap over 25 seconds. Inspect `coverage`, `sampleCount` and `observedMs` before interpreting a change. Unavailable readings remain null. Window drops exclude gaps between observations and do not sum to the whole-device total. Increasing or flat readings cannot prove a saving. OS pressure is categorical. Only Android reports battery temperature. The separate external surface probe keeps its own summary.

Interrupted or mixed records cannot establish per-minute correlations. Older exports with no offsets retain aggregate comparisons. Partial or inconsistent offsets invalidate the paired analysis. The timestamps cannot attest to device identity or the cause of a slowdown.

### Reproducible two-game browser checks

Run these commands from `demian` after building `_site`. Use unused filenames in a private folder.

```sh
node tools/device-lab/benchmark.mjs phone "$HOME/demian-lab/world.json" 900 --game=open-world --strict
node tools/device-lab/benchmark.mjs phone "$HOME/demian-lab/runner.json" 900 --game=dino-run --strict
```

Open World is the default for existing callers. Dino Run uses the Ultimate practice course with seed 127 and sends jump and slide inputs through touch or keyboard. A loss restarts through the game with the other character. The runner requires both the requested active time and the equivalent number of simulated running ticks across rounds. Read `samples[].runningSeconds` separately from the QA active time. The auxiliary browser callback probe spans round transitions. These multi-round sessions test rendering and controls. For a field timeline use a single continuous session.

On a performance branch that changes the packaged release metadata or a matching pull request, the workflow measures the Practice routes in separate jobs. It checks the committed Practice package and records outside-target measurements as warnings. Manual strict mode fails when a window misses the target. Each artifact pairs the captured report with its package version. These software-rendered tests do not authorize production or certify a physical device.

### 3.47.1 · Eight-game frame checks

Use the same command with `--game=after-hours`, `--game=cafe-rush`, `--game=cafe-critters`, `--game=coffee-crash`, `--game=cafe-drift` or `--game=boss-arena`. Build Practice with the combat preview enabled. The six routes send movement, guest selections, tile swaps, tray steering or combat inputs. An early result starts another round. Each route must record both character identities and 900 seconds of play after entry prompts. Keep `playingMs` separate from the full QA time. The two board games can update their DOM while retaining a static canvas. Compare `cadence.submitted` with the render-loop times before interpreting any board result.

Each matrix job recomputes its status from the raw windows and checks for touch samples, progress, the requested game, target rate, quality, duration, segment overflow and both characters. No aggregate average can conceal a failed minute. The maximum p95 is 20 ms and maximum p99 is 34 ms, with at least 58 submissions/s for each eligible interval. Inspect the printed verdict even on a green automatic run.

## 3.48.1 · Field coverage for the Classic pair

The opt-in recorder attaches the static build's source commit and the active character to each capture. Switching actors during an interval marks it mixed without restarting the frame clock. The iPhone bridge passes the two shipped slugs, timing counters and source revision without the free-text labels. Rebuild the local app from the matching Swift source.

Use the release metadata from the actual deployment being measured. A downloadable preview and a Pages build may have the same version but different commits. Keep all recordings private.

```sh
node tools/device-lab/matrix.mjs /private/release-version.json /private/field --prepare
node tools/device-lab/matrix.mjs /private/release-version.json /private/field
```

Preparation creates empty directories for Android and iOS, all eight games and both characters without replacing recordings. Each folder, such as `android/dino-run/helia`, uses the paired-comparison layout above. Include a stable private device label, scenario and ambient temperature in conditions.json. Store OS samples as device.json and, for Android only, add the QA download as qa.json. The optional surface.json follows the existing probe format.

### 3.50.0 · Active rounds on a phone

1. Use Practice with the combat preview available. Choose high detail, 60 Hz and the required character. Enter the selected game before starting the capture.
2. Expand QA and check **آزمون میدانی · فقط زمان دورهای فعال**. This option is off by default. On Android use the QA start control. On iPhone close the panel and use **Record** in the rebuilt native app. The original automated benchmark and paired-release procedure use the default mode.
3. Play for 15 active minutes with touch input in every round. Restart short games with the same character. Prompts, tutorials, results and loading time do not advance the active meter. Leave at most 30 seconds before play, between rounds or after play. Keep the viewport, settings, app visibility and power source stable. Pausing, changing game or character, charging, incomplete history and overlapping recordings on the same device invalidate evidence. Up to 100 active segments and launches and 400 lifecycle markers fit a field recording.
4. On iPhone use **Stop** and export the recording. On Android download the QA report. Pair each recording with its own OS readings and conditions as above. Captures without the field option remain available to the original tools and cannot fill matrix slots.

The frame target still applies to every eligible active minute. For a minute spanning several rounds, `summary.mjs` reports a segmented timeline with the exact `activeSpans` observed on the wall clock. It excludes measurements in idle gaps from the minute’s thermal and sample counts and leaves that minute’s energy deltas and observation duration unset. Whole-session battery and thermal readings include time between rounds. Compare `outsideGameplayMs`, `observedMs` and `activeMs` before drawing conclusions. A split recording is ineligible for a paired continuous-session comparison.

Missing energy deltas and elevated thermal pressure require review. The matrix prints timing, battery and thermal readings without labels, device identifiers or exact timestamps. Inspect rejected folders privately with `summary.mjs`. Exit 2 indicates outstanding coverage or measurements outside the targets. Exit 1 indicates an invalid invocation or build. Exit 0 on a complete evaluation means ready for human review. Device and production approval stay separate.

Run `node --test tests/js/mobile/DeviceLab*.test.js` and `node tools/check_device_qa.mjs` with a fresh static export. Studio QA planning, evidence review and frame-budget profiling informed these checks. Synthetic fixtures verify the reader only. They are never device observations.
