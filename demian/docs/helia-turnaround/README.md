# Helia in eight directions and Dino Run Ultimate

## Character direction

The supplied sheet is byte-identical to [the project source](../../sources/helia-v1615/helia.webp). Front, side, front three-quarter and back views come from its standing row. The [rear three-quarter drawing](../../sources/helia-v1619/rear-quarter.webp) was generated from the same reference for the two missing angles. Each heading uses a single head throughout the stride. Blinking changes the eyelids. Breathing moves the upper body while the shoes stay planted. A watch follows the anatomical left wrist where visible.

The existing 16.18 animation clock, pivot, floor contacts and 16.19 art descriptors remain in use. The world painter uses the matching side frame to resolve foreshortening. It draws the far arm behind the back, follows a continuous curve through each sleeve and trouser leg, and allows cloth and hair to extend beyond the old packed crop. The camera keeps the 3.17 framing. The same painter serves avatars that use the world rig. Boss Arena keeps the dedicated combat pack. Dino Run keeps its approved 16.9 runner. Portrait games retain their existing portraits.

Run `node tools/helia19/turnaround.mjs` with the local art toolchain, @napi-rs/canvas and ImageMagick to rebuild the lossless WebP and pins from the two sources. Run `node tools/helia19/checkTurnaround.mjs` to check connected silhouettes and packed bounds. This checks one logical resolution for disconnected regions larger than five pixels at alpha 110 or greater. It projects the measured bounds into five profiles. Human review still covers posture, likeness, foot sliding, fabric motion and pose transitions.

The extra texture and contour table load asynchronously. The entry sheet remains playable during transfer. Data Saver or an unavailable texture can leave the prior presentation visible. The release includes the new texture in its offline core. The slower-network startup path fetches the four entry resources together with the motion table and lets the player load before optional café decoration.

## Ultimate rules v3

Dino Run opens in Ultimate. The ten waves begin at 0, 10, 25, 45, 75, 110, 155, 220, 320 and 480 seconds. Speed rises from 355 to 730 track units per second. The course mixes 16 original encounters and 16 new chains. A recovery window and a short pause every ninth group allow controls to reset. Each candidate goes through the gameplay collision code at five input offsets. The last hazard must clear the runner before the next group takes control. Best scores and replay inputs use a separate v3 rules key. Older data stays stored. Scores remain local.

| Signal | Move |
| --- | --- |
| Green chevrons | Stay upright on the ground through both posts |
| Red shutter | Slide until the trailing edge clears |
| Striped canopy above a hurdle | Tap jump and release early |
| Stacked crates with two arrows | Jump again in the air |
| Falling cup followed by a low gate | Jump, then press down to drop and slide |

## Design references

The animation review compares poses across headings and checks where movement changes, informed by [the GDC motion matching talk](https://www.gdcvault.com/play/1026472/ML-Tutorial-Day-From-Motion). It uses the project’s fixed pose library. [Thomas Vasseur’s Dead Cells breakdown](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-) informed the separation of pose data and final pixel rendering. [Sandfall’s art direction interview](https://www.unrealengine.com/developer-interviews/inside-the-development-journey-of-clair-obscur-expedition-33?lang=en-US) informed the review of visual identity. All runtime artwork comes from Demian or the character reference.

## Runtime checks for 3.18.0

![Eight pairs of standing and running poses captured on the touch route](eight-directions.webp)

The [touch samples](poses.json) used a 390 by 844 CSS pixel viewport at 2× with software-rendered Chromium. Each direction was entered with the touch stick, held to reach the intended gait and released. The route covered 24 combinations of direction and gait with 24 stops. The [source](https://github.com/Parsa-Emami/Demian/commit/c0b5b0aea2cd01436b812e001b7b15572504e405) rendered 4,226 world frames. The raster check found one connected silhouette per frame under its stated threshold. All 21,130 projected crops fit the padded surface. The largest measured extension outside a legacy crop was 4.44 logical units.

![Same-size comparison of east, west, rear sprint and front poses](comparison.webp)

Both releases used the same route, camera scale and crop. The upper row shows 3.17.0, the lower row 3.18.0. Animation sampling and particles can differ by a frame.

### Course measurements

The [simulation report](courses.json) compares [the previous release](../helia-ultimate/courses.json) on the same twelve seeds. The count includes obstacles and gaps the player cleared. A series of three obstacles counts as three. Individual minutes vary by seed.

| Mean count | 3.17.0 | 3.18.0 |
| --- | ---: | ---: |
| First minute | 38.92 | 70.25 |
| Fifth minute | 96.83 | 199.25 |
| Tenth minute | 106.67 | 219.42 |
| Full 15 minutes | 1,433.42 | 2,905.42 |

A second pass ran each seed at all five input offsets from two ticks early to two ticks late. It mapped the commands through the live input function and played each recording back. All 60 runs reached 54,000 ticks. Final score, hazards passed, end reason and render state matched in every replay. The maximum was 3,165 input transitions and five active encounter groups. This checks reachability with scripted controls. Human reaction time and physical phone performance need independent playtesting.

### Release checks

The [release audit](audit.json) covers the local 3.18.0 export. The published build can have a different release ID because Pages rebuilds from the merged commit. The course uses local Ultimate v3. The audit’s café runner v2 label describes the unchanged shared rules file.

| Area | Observations |
| --- | --- |
| [Game routes](playtest.json) and [character checks](helia-browser-checks.json) | Exercised all eight entries on desktop and a phone viewport. Checked the selected art and the offline runner. |
| [Camera](camera.json) | Idle drift below 0.001 CSS pixels on desktop and in both phone orientations. |
| [Dino Run](dino-run-browser.json) | Exercised touch and keyboard along with the approved 16.9 character. |
| [Boss Arena](browser-report.json) and [combat rendering](starlight.json) | Tested touch cancellation, simultaneous inputs, offline reload and directional jumps across 26 characters. |
| [Upgrade and rollback](rollover.json) | Loaded 3.17.0, installed 3.18.0, verified the new pose texture and rolled back. |

The local JavaScript suite passed 1,260 tests with zero skips. The generation and human animation suites passed 33 and 3 tests respectively. Motion, UI layers, skill integrity, offline packs, static assets and the atomic release bundle also passed. Project guidance covered scene setup, camera systems, level design, procedural generation and game assets. These tests used software-rendered Chromium and emulated mobile viewports. No physical iPhone or Android, public host or real rewards were tested locally.

The [simulated 4G launch check](startup-and-game-loading.json) used 8 Mbps with 80 ms latency. The first playable frames took 1,758.8 ms in Dino Run, 1,529.1 ms in Café Rush and 908.9 ms in Open World. These are separate from the desktop first launch timings.
