# D2D-04 · Ground movement and café navigation

The Open World simulation uses x and z for the floor. Jump height is separate. GroundVector is mutable for local calculations. Use point2 to take an independent snapshot, writePoint2 for an owned destination, and clampGroundPoint for bounded positions. The collision module still exports the previous point helpers for callers. Saved positions retain their legacy y field. The camera and optional model inspector retain Three.js.

CafeSpatialModel builds the 317 FBX obstacles and four perimeter walls once per world. The grid rasterizes those same colliders. The game still owns the scopes and disposes them on exit. The .72 grid spacing, .68 raster padding, .72 player radius and .324 maximum movement substep retain the previous tuning. The café integration test walks the surveyed route through the solver and checks scope disposal.

Grid searches use integer cell indexes and preserve the cardinal and diagonal visit order. A moving blocker scans only cells inside the grid. NPC steering reads the actor's ground position and reuses independent per-brain vectors. Camera and sprite transforms no longer supply NPC coordinates. The project scene setup, physics tuning and game AI guidance informed the separation of rendering, fixed-step contacts, A* routing and steering.

## Release regression

Both release workflows failed on the 3.7.0 revision when a browser probe called the retired Three.js texture clone API. The isolated direction, acceleration and weighted jump probes now construct a simulation actor from the live character definition and atlas. They never borrow the live image or allocate a scene. The existing assertions and the checks on actual rendered art remain in place.

## Reproduction

From demian, use the locked dependencies, Node 24 and a Chromium installation available to Playwright. DEMIAN_BROWSER_EXECUTABLE can point to the browser executable. Serve the original playable directory at commit 5bfcecd5 and the new practice export on separate loopback ports.

```sh
npm run test:ci
node tools/d2d/baseline.mjs --verify
node tools/d2d/baseline.mjs --compare-d2d-04
node tools/d2d/check-character-parity.mjs
node tools/d2d/check-spatial-parity.mjs http://127.0.0.1:4341/ http://127.0.0.1:4342/
node tools/d2d/check-runtime.mjs --url http://127.0.0.1:4342/
DEMIAN_QA_SITE=_site DEMIAN_QA_REPORT_DIR=/tmp/demian-helia npm run test:helia:browser
DEMIAN_QA_REPORT_DIR=/tmp/demian-world npm run test:open-world-step24:browser
```

The 63-path baseline still protects the original art. D2D-04 pins CollisionMath, CollisionWorld and NavigationGrid alongside the earlier SpriteCharacter change. The historical comparisons intentionally continue to flag later migrations.

## Verification on the 3.8.0 practice build

Source commit `82eb3fe01461176971c66a7170464071c2ffa39c` produced release `6c14f997cdea6c80`. All 1,027 files matched the corresponding playable files byte for byte. The repository also keeps 185 earlier compatibility files outside this export. The static checks covered 699 runtime references, six generations of compatible chunks, deferred PWA loading, a release audit tied to the source commit and 39 motion, deployment and version checks. The full JavaScript run passed 1,158 tests and the three Python suites passed 40 tests.

- [Spatial comparison](spatial-parity.json) used the 3.7.0 and 3.8.0 exports in separate browser pages. All 321 static colliders and 14,672 cell values matched. Raw and smoothed paths in both directions matched across 22 destinations. The 176 radial moves replayed against isolated copies of the live static shapes with the player radius. All final positions, displacements, blocked axes and ordered contact IDs matched. The test placed and removed 22 dynamic blockers separately.
- [Source comparison](source-comparison.json) passed the phase-specific pins. Art and FBX layout data remained unchanged.
- [Character replay](character-parity.json) matched the 3.6.0 motion reference across all 26 characters, 34,164 Open World steps and 3,354 runner steps. The isolated runner replay disables obstacles.

Browser tests used software-rendered Chromium and emulated touch. These results cover the static practice build. They do not certify physical devices, live score submission or production deployment.

The [session checks](runtime.json) passed all eight modes on desktop and emulated touch. The [Open World runs](open-world-browser.json) covered four viewports, camera modes, free exploration and quick save. All reported zero loaded chunks, handles and tracked NPCs after disposal.

The Helia browser gate passed at 390 × 844 and 1440 × 900, and Boss Arena passed its separate Chromium checks. For the Phase 6 screenshots the harness waits for fonts and an animation frame, stops the simulation only during capture and verifies restart in a finally block. This avoids continuous rendering during software readback. The final local run captured all 13 images in 26.7 seconds with the original timeouts and viewport assertions. This timing describes the test harness on one machine, not game performance.
