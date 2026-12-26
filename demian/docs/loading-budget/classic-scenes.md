# Classic 2D opening scenes

Practice | 26 December 2026

A fresh phone-sized Chromium context at 8 Mbps and 80 ms latency caught five missing backdrops on first presentation. Dino Run drew a temporary wall and shelves, followed by a different café before Caspian arrived. The other late arrivals were Coffee Crash, Café Critters, Café Rush and Café Drift.

The menu stays lazy. A game selection starts its small backdrop alongside the module request. Five café games share one decoded floor plan. Café Drift picks its terrace after layout, with at most 1.1 seconds of additional waiting inside a 2.4 second launch window. The runner and floor plan stop waiting 850 ms from selection. Failed loads can retry. A slow thumbnail never prevents mounting the full runner scene. Save Data, reduced motion and both Classic hero assets remain independent of this loading path.

The 47,730-byte runner preview combines two original Caspian sources. To rebuild from the repository root, use the same Lanczos filter and WebP encoder.

```sh
ffmpeg -v error -i engines/Caspian/Content/Run/Arcade.png -i engines/Caspian/Content/Run/Kit.png \
  -filter_complex "[0:v]scale=612:256:flags=lanczos,format=rgb24[bg];[1:v]crop=768:192:0:800,scale=256:64:flags=lanczos,format=rgb24,pad=612:68:0:4:color=0x130f23[f];[bg][f]vstack=2[out]" \
  -map '[out]' -c:v libwebp -quality 76 -compression_level 6 demian/public/assets/environments/cafe-runner-v1/arcade-preview.webp
```

## Verification

Run the browser checks from `demian` against a fresh Practice export with the combat preview enabled.

| Check | Observation |
| --- | --- |
| `npm run test:ci` | 1,375 passed, including retries, teardown, bounded waits and projection continuity |
| `npm run test:fast-loading:browser` | No game art requested for the initial menu. Dino Run reached play in 1,866 ms in the simulated 4G run. Delayed art did not block Coffee Crash. |
| `node tools/check_loading_budget.mjs` | Two Classic heroes, eight games, phone and desktop, cold and warm starts. All 64 launches drew their scene by entry. The slowest time through play and backdrop was 2,675 ms with 2× CPU throttling. |
| `node tools/qa/check_scene_graphics.mjs --software` | Records Chromium device details, first frame, buffer sample and screen. The two cached puzzle scenes use a stable background and an animated portrait. The other scenes sample 30 presentations. |
| `bash engines/Caspian/Tests/check.sh` from the root | Shared C++ checks passed with sanitizers, including portrait, landscape and ultrawide coverage. The simulation suite covered 390,127 ticks and 150 scenarios. |

The browser times measure application events. SwiftShader runs on the CPU. The Unreal automation now checks the same opening geometry and validates the loaded texture sizes. Unreal Editor 5.9, physical GPU and memory profiling, physical devices and independent review remain open. No ranked or production acceptance is implied.
