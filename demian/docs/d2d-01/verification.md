# D2D-01 verification

The reference is the 3.4.0 export in [084be19](https://github.com/Parsa-Emami/Demian/commit/084be19e6ff317f4536d5d0d9637c4a357a4c35e). The 3.5.0 practice export comes from [8d771d4](https://github.com/Parsa-Emami/Demian/commit/8d771d4e5b3f9ac2e91d894e0b012050168693ac), release b268d8ec70fdc060. GitHub builds a new fingerprint for the integration commit.

## Project guidance used

| Project guide | Application |
| --- | --- |
| router, threejs-scene-setup | Retained three.js 0.185.1, the 60 Hz simulation and the original FBX-derived collision data. The decorative layers run through the existing Canvas 2D renderer. |
| create-game-assets | Three original WebP images in the Open World pack total 445,956 bytes. The exterior follows the floor mask, the carpet has a world-space anchor and plants use existing placement data. |
| camera-systems | Follow zoom, a stable foot pivot, a reduced-motion path and compact interaction prompts keep the player visible when changing modes. |
| performance-optimization | The room uses the tiered scene cache. The character lighting pass reuses one 128 KiB mask per drawing context. The performance tier skips the moving petals and projected silhouette. |

## Local verification

- All 1,134 JavaScript tests and both Python animation and character suites (36 tests) passed. The motion checks covered 24 installed characters and two families. The project integrity check validated 77 guides and 207 tracked files.
- All 39 targeted motion, version and atomic deployment checks were green against the exported build. Static asset validation checked 699 references and six generations of compatible bundles.
- The floor-mask test examined all 58,576 cells. The café validator checked 142 existing images. The UI validator checked 22 tokens and 21 semantic layers.
- The historical Phase 8 validator now matches the tested 64 chunks, five districts and five save points. It checks that CI runs the recursive suite containing the world manifest tests.
- The source comparison covered 63 paths. The watched movement, replay, collision, game entry points and character art matched the reference. Four watched presentation files changed. New rendering, HUD and transfer code is outside this watch list.

See the [recording protocol](README.md) to compare player movement and contact in five practice routes across three games. Ambient NPCs can move differently across runs. Compare world coordinates as well as screenshots because a camera change can move the same actor on screen.

## Browser observations

All five [recording comparisons](comparison.json) passed against the committed reference. Each version has 652 captured frames across 32.6 seconds. The maximum measured differences were 0 world units on Helia desktop, 0.134 on portrait and 0.114 on Mojtaba landscape when rounded up to three decimals. The Runner difference was at most one tick. After Hours stayed within 0.224 world units.

The existing Open World browser suite passed in four layouts. Six touch and orientation cases passed, including simultaneous input, cancellation, narrow HUD hit targets and losing focus. Mobile-09 also verified selected offline packs, cached practice and cleanup.

The browser loaded the same 2824 × 1544 Mojtaba 16.18 runtime image with normal gzip, an integrity mismatch and a missing decompressor. Both fallback cases fetched the canonical JSON.

The café smoke test serves HTTP 503 at the local origin for the unavailable-model and unavailable-floorplan cases. Both cases must observe the failure in the browser. The test also distinguishes a request from a successful model response. Desktop and phone use software WebGL for the optional model inspector.

## Loading

The practice export offers integrity-checked gzip copies of the default Darya lite atlas and the minimum runtime atlases for the practice roster. Offline clients and browsers without decompression support keep the canonical JSON path. Existing atlas validation, sprite revisions and pixel quality still apply. The transfer for Mojtaba decreased from 475,567 to 41,871 bytes.

Eight focused browser checks passed on the static release. The table shows observed milliseconds using the project loading harness with the scenario list restricted to Open World, Helia and Mojtaba. Network throughput was 8 Mbps with 80 ms latency and a 2× CPU slowdown. Each first-frame column shows the slower of two launches from game selection. Character switches have one observation per profile. CI runs the full matrix separately.

| Emulated viewport | Cold first frame | Warm first frame | Switch to Helia | Switch to Mojtaba |
| --- | ---: | ---: | ---: | ---: |
| 390 × 844 | 1,740.9 | 316.5 | 1,798.0 | 2,776.0 |
| 1366 × 768 | 2,662.8 | 521.6 | 1,592.4 | 2,792.3 |

## Limits

These are software-rendered Chromium runs with emulated touch. The 20 fps capture clock does not measure device frame rate. Independent art review, physical Android and iPhone tests, a complete perspective migration and production authorization remain outside this milestone.
