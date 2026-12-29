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
