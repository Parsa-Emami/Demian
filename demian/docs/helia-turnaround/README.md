# Helia in eight directions and Dino Run Ultimate

The owner [approved Helia in the published 3.18.4 build](../character-standards/cqa-01/helia-3.18.4.json) on 22 December 2026. The [authoring workflow](../character-standards/SHEET-TO-GAME.fa.md) applies to every new character and redesign. The approval covers this exact version. Subsequent motion changes are reviewed separately.

## Helia in 3.19.0

Select Helia in the character manager and open the 360° view. Drag to turn or tilt, use the left and right arrow keys for 15° steps, or start a full rotation. The front button resets the view. Choose **شناوری در بازی** to enable flight explicitly. Settings offers automatic, floating and classic movement. This choice is stored on the device.

### Art, movement and scene layout

The [approved 3.18.4 reference](../character-standards/cqa-01/helia-3.18.4.json) still defines the character. The 3D interpretation has its own technical checks and carries no new owner approval. The model uses the [supplied design sheet](../../sources/helia-v1615/helia.webp) and the existing [turnaround](../../public/assets/starlight/helia/16.19/world/turnaround.webp). The face uses projected artwork. The bob, separate curls, nose, ears, pendant, belt, trousers, cuffs, hands, left watch and soles have depth. The 396-unit design grid puts the shoulder pivots at ±31, the hip pivots at ±16 and the belt at row 221. The same indexed mesh and 13 joint transforms drive the viewer and gameplay. Vertices blend across elbows, waist and knees. Joint offsets are constant through hover, gliding, banking, jumping, waving, celebration and crouching.

In an [interview with Unreal Engine](https://www.unrealengine.com/developer-interviews/inside-the-development-journey-of-clair-obscur-expedition-33), Sandfall describes binding battle actors to animation, camera and effects tracks in Sequencer. That account covers combat presentation. The implementation of Lune's traversal is private. Demian uses independently authored geometry, lighting, delayed limb motion and a shared flight phase for pose, height and ground effects. No external game code or assets were used.

The application loads a presentation service on demand. A WebGL 2 surface uses depth testing, weighted deformation, directional light and rim shading. The Canvas scene composites that surface in the existing depth and occlusion queue. The original follow and overview cameras, fixed-step collision, map, input and replay logic retain the floor position. Only the displayed body and its label rise. The ground shadow stays at the floor point and fades with elevation. Footstep feedback is suppressed in the air.

Open World uses an independent rabbit path with a trailing target, walkability checks and alternatives around blocked tiles. After Hours and Café Rush use a smaller companion offset beside the player. The viewer supports rotation without moving the level camera. Dino Run Ultimate and Boss Arena retain their dedicated action packs and the other three games retain their portraits.

### PWA and rendering budget

Automatic mode uses hardware WebGL 2 when compatible. Data Saver, the performance quality setting and software graphics keep the classic sheet in automatic mode. A missing sheet, unsupported context or context loss leaves sprite rendering available. The classic renderer keeps its eight directions. Reduced motion removes continuous oscillation and particles. The loop releases the model buffers, program and texture on exit. The two optional chunks for the viewer and the surface total 28,546 gzip bytes in the local build. They stay outside the initial import graph and are included in offline core.

| Local practice check | Observed result |
| --- | --- |
| [Rotation and travel](flight/views.json) | Chromium at 1400×860 and touch-emulated 390×844. Three roaming games per layout. In Open World the test read the depth-rendered surface every 15° while varying movement and bank. All 48 samples stayed inside the frame and had no empty horizontal row within the body. The rabbit moved and forced context loss restored sprite drawing. |
| [Redraw budget](flight/budget.json) | High used 34,822 triangles in two passes at 320×384. Balanced used 17,238 in one pass at 176×212. Over 120 controlled ticks after settling, each used 60 redraws in steady glide, 119 while turning and zero for unchanged reduced motion. A simulated late-frame stream activated throttling and then recovered. These are command counts, independent of physical frame throughput. |
| [Offline flight](flight/offline.json) and [rollback](flight/rollover.json) | With the Open World pack installed, the browser went offline before reload. The viewer and flying player ran with the lite sheet and rabbit. Upgrading from 3.18.5 and rolling back retained the runner art and double jump. |
| [Movement](flight/locomotion.json), [game routes](flight/games.json) and [combat](flight/arena.json) | The classic fallback passed the movement comparison against 3.18.5. Eight game routes ran at two viewport sizes. Online and offline combat each drew 1,574 poses. |
| [Startup](flight/startup.json) and [bundle](flight/bundle.json) | Local practice export `f339677e743e6b83` reached the menu in 592 ms and first launched Open World in 2,570 ms. All eight routes passed. The published release ID can differ because GitHub builds the merge commit. |

The geometry and animation checks cover both detail levels and 360 blended poses. The local suite passed 1,276 JavaScript tests, 46 generation tests, three human animation tests, the owner reference gate, motion, UI layers, skill integrity, release and atomic bundle checks. The review used software Chromium 158 with WebGL explicitly enabled and the mobile viewport emulated. Physical Android, iOS Safari, thermal behavior and sustained device frame rates remain unmeasured. The silhouette check detects clipping and full row gaps. It cannot certify every finger or every possible pose.

Run these from `demian` against the built practice site on localhost. Use an HTTP origin that can register a service worker.

```sh
node --test tests/js/HeliaFlight.test.js tests/js/D2DArchitecture.test.js
node tools/helia19/checkFlight.mjs http://127.0.0.1:8341/ /tmp/helia-flight
node tools/helia19/checkFlightBudget.mjs http://127.0.0.1:8341/ /tmp/helia-flight/budget.json
node tools/helia19/checkOfflineFlight.mjs http://127.0.0.1:8341/ /tmp/helia-flight/offline.json
node tools/check_lazy_pwa_manifest.mjs
```

## 3.18.5 motion update

[3.18.4](../character-standards/cqa-01/helia-3.18.4.json) remains the owner-approved reference. The [archived renderer](../../sources/helia-v3184/) reproduces that selection. The [live renderer record](../character-standards/cqa-01/helia-world-anatomy.json) tracks this separate technical update. New characters and redesigns require their own sheet and individual review, including both north and south runs, wrist and sleeve contact and joint motion across speed changes.

The art review used the supplied front, profile and back poses for proportions and the action row for the shape of the fist. At the existing camera scale, a projected forearm can become short while the hand remains visible. The stride now takes hand size from the view and uses forearm length only to fit the cuff. The hands swing in opposite phases. In the back view they clear the legs while the torso can still occlude the wrists. The watch stays on the left wrist. The resting sheet, face, shoulder sockets, foot contacts, game timing and Dino Run 16.9 remain unchanged.

[Hand coverage](stride/hands.json) samples the actual world render at 160 logical units, in a 4.5 unit radius around each hand. The count measures visible skin near the joint and varies with the watch, rotation and overlaps. A zero means no skin was detected in that area. The regression check requires at least 16 qualifying pixels for either hand, including midpoints.

| Walk, run and sprint together | Hands sampled | Below 16 pixels | Zero pixels | Minimum |
| --- | ---: | ---: | ---: | ---: |
| 3.18.4 with sheet | 768 | 456 | 128 | 0 |
| 3.18.5 with sheet | 768 | 0 | 0 | 18 |
| 3.18.4 fallback | 768 | 471 | 208 | 0 |
| 3.18.5 fallback | 768 | 0 | 0 | 18 |

[Joint changes](stride/flexion.json) compare successive signed flexion angles for each elbow and knee. The eight directions include both contacts, the loop seam and every available midpoint. The comparison uses the [approved source](https://github.com/Parsa-Emami/Demian/commit/5a41e95fe0cfa3704bf13a347c9b0e80b5f66875) and [candidate source](https://github.com/Parsa-Emami/Demian/commit/b6a9bff57bb93eb419f9428539eee24ca2565421).

| Sample | Maximum elbow change | Maximum knee change |
| --- | ---: | ---: |
| 1,536 loop pairs | 9.02° → 8.04° | 14.42° → 13.87° |
| 632 pairs within 752 transition poses | 38.15° → 34.36° | 36.89° → 33.43° |

The three stricter pose checks failed against the archived projection and passed against the update. Each [sheet](stride/contours.json) and [fallback](stride/fallback.json) pass found a connected silhouette on 4,226 world and 1,574 arena poses and checked 34,800 crop boxes. Run `node --test tests/js/HeliaWorldPose.test.js` for the projection tests. Run `node tools/helia19/checkTurnaround.mjs` once with the default artwork and once with `--without-turnaround` for the raster checks. The raster tool requires `@napi-rs/canvas` in the test environment.

Local checks passed for 1,269 JavaScript tests, 46 generation tests, three human animation tests, the generation gate, motion, UI layers, installed project guidance integrity and release validation.

| Practice build `31412f3b3f82d578` | Result |
| --- | --- |
| [Movement and stops](stride/routes.json) | 24 direction and speed pairs on desktop and on portrait phones with normal and Save Data settings. Resting idle captures matched the 3.18.4 images in all eight directions. |
| [Locomotion](stride/locomotion.json) | 56 checkpoints and 2,016 fixed steps per layout. Desktop, portrait and landscape with reduced motion retained 68 contacts each. |
| [Games](stride/playtest.json) and [arena](stride/arena.json) | Eight routes at two viewport widths. Boss Arena drew 1,574 poses in each of the online detail and offline lite runs. |
| [Update and rollback](stride/rollover.json) | The runner sprite hash stayed identical across the update and rollback. Ultimate accepted a second touch jump. |
| [Startup](stride/startup.json) and [bundle](stride/bundle.json) | The menu appeared in 367 ms. Each of the three simulated 4G launches completed in under two seconds. The matching HTML, offline packs, service worker and game modules passed the atomic bundle audit. |

Replay the browser checks below with the 3.18.4 export on port 8342 and 3.18.5 on port 8341. The checks used software Chromium 158 and emulated mobile input. Physical Android and iOS devices and independent art review remain unverified.

## 3.18.4 joint continuity

Parsa Emami selected the [published release](https://github.com/Parsa-Emami/Demian/actions/runs/50995434817) at `5a41e95fe0cfa3704bf13a347c9b0e80b5f66875` with release ID `8958dcf75031303e` as the final reference. The [archived renderer](../../sources/helia-v3184/) preserves the reviewed code. The earlier [3.18.1 decision](../character-standards/cqa-01/helia-3.18.1.json) remains available for rollback.

The art and scene review followed the project guidance on proportion, silhouette, camera framing and grounded movement. The projected elbow and knee now sit between the two ends of each limb with a bounded sideways bend. Short guards use a consistent elbow direction. The cuff overlaps the wrist at its displayed size. When the foot lifts, the boot follows an excessive shin angle and the trouser hem turns between the two. The supporting boot retains its original pitch. The standing illustration, animation clock, gameplay, camera and Dino Run assets are unchanged.

The [angle comparison](joints/flexion.json) uses the 3.18.3 renderer at `c9c66844` and the candidate at `dbdda038`. For each elbow and knee, measure the signed angle from the upper segment to the lower one and take the shortest angular change between successive poses. Each of the 24 loops includes 32 frames, their midpoints and the wrap. The 120 transition clips use their own consecutive frames. Counts of opposite elbow bends exclude full standing art and front and back projections.

| Sample | Maximum elbow change | Maximum knee change | Side and diagonal elbows bending the wrong way |
| --- | --- | --- | --- |
| 1,536 loop poses | 15.13° → 9.02° | 22.35° → 14.42° | 146 → 0 |
| 752 transition poses | 52.59° → 38.15° | 58.84° → 36.89° | 112 → 0 |

All three new pose tests reproduced failures on the previous renderer and passed on this build. The full JavaScript suite passed 1,268 tests. The character gate, 44 generation tests, three animation tests, motion, skill integrity, UI layers, café presentation, static release and bundle checks passed.

| Evidence for practice build `653dd8f689a955e3` | Observed |
| --- | --- |
| [Turnaround](joints/contours.json) and [fallback](joints/fallback.json) | Both passes checked 4,226 world and 1,574 arena silhouettes across 34,800 crop boxes each. Every sampled point along 45,024 articulated limb paths was covered. Full standing artwork uses the silhouette check. |
| [Movement](joints/routes.json) and [comparison](joints/locomotion.json) | 24 move and stop pairs per layout. Desktop and both phone layouts matched all 56 previous movement checkpoints over 2,016 fixed steps. The landscape phone used reduced motion. |
| [Game routes](joints/playtest.json) and [arena](joints/arena.json) | Open World, After Hours, Café Rush and Boss Arena used the revised renderer at both widths. The three portrait games retained their portraits. Both normal and offline arena runs drew 1,574 poses. |
| [Update and rollback](joints/rollover.json), [startup](joints/startup.json) and [bundle](joints/bundle.json) | The runner sprite hash matched through both changes. Ultimate accepted the second jump. The three simulated 4G launches each took less than two seconds. |

Use the replay commands below with 3.18.3 on port 8342 and 3.18.4 on port 8341. The checks used software Chromium 158 with emulated phone input, including Save Data. Physical device and independent art review remain open.

## 3.18.3 rendering correction

The [supplied sheet](../../sources/helia-v1615/helia.webp) and the original [3.18.1 decision](../character-standards/cqa-01/helia-3.18.1.json) are unchanged. The four approved renderer files are preserved under [sources/helia-v3181](../../sources/helia-v3181). The gate checks both the original files and the [current rendering revision](../character-standards/cqa-01/helia-world-anatomy.json) independently. This technical revision carries no new owner approval.

The moving body used to change shoulder geometry, clothing and waist construction as soon as the full standing illustration disappeared. The new painter anchors the same view-specific shirt, collar, belt and boots to a rigid torso. It clips away the pocket hands, carries the watch on the anatomical left wrist and joins both sections of each sleeve and trouser leg before shading. The projected passing foot can lift on diagonal starts while the support foot keeps its original height. Arena uses the same construction with its authored head expressions and attack timing. The sheet, rear view, original motion, pivots, collision, camera and Dino Run 16.9 data remain unchanged.

The asset and scene review followed the repository guidance on source identity, joint continuity, camera framing and grounded movement. These checks cover source commit `51c063903c98eb00ce12a55fa3ae9aef8dae1bfa` and practice build `fa44c2ec5ea4e9b9`.

| Evidence | Observed |
| --- | --- |
| [Sheet](anatomy/contours.json) and [missing sheet](anatomy/fallback.json) | Each pass checked 4,226 world and 1,574 arena silhouettes against 30,574 crop boxes. No disconnected body or clipped frame was detected. |
| [Browser movement and stops](anatomy/routes.json) | 24 heading and gait pairs per layout on desktop and emulated phones with and without Save Data. Every stop retained the heading and displayed frame width. |
| [Locomotion comparison](anatomy/locomotion.json) | Each of three layouts matched 56 position and state checkpoints from 3.18.2 across 2,016 fixed steps. The landscape phone used reduced motion. |
| [Game routes](anatomy/playtest.json) and [arena](anatomy/arena.json) | Open World, After Hours, Café Rush and Boss Arena used the fitted renderer at both widths. Three portrait games used portraits. The arena exercised 1,574 draws each online and offline. |
| [PWA upgrade and rollback](anatomy/rollover.json) and [bundle](anatomy/bundle.json) | Identical runner image hashes across the update and rollback. Ultimate accepted the second jump. The release audit passed. |

Reproduce from the demian directory using the local canvas toolchain and a locally served practice export. Set DEMIAN_BROWSER_EXECUTABLE for a custom Chromium installation. The locomotion comparison takes a second local server running 3.18.2.

```sh
node --test tests/js/HeliaWorldPose.test.js
node tools/helia19/checkTurnaround.mjs
node tools/helia19/checkTurnaround.mjs --without-turnaround
node tools/helia19/checkAnatomy.mjs http://127.0.0.1:8341/ /tmp/helia-routes.json
node tools/d2d/check-locomotion.mjs --url http://127.0.0.1:8341/ --baseline http://127.0.0.1:8342/ --out /tmp/helia-locomotion.json
node tools/qa/check_nocturne.mjs --url http://127.0.0.1:8341/ --out /tmp/helia-games
node tools/qa/check_helia_starlight.mjs http://127.0.0.1:8341/ /tmp/helia-arena
```

The JavaScript suite passed 1,265 tests. Motion, UI layers, skill integrity, release and atomic bundle validation passed. The browser checks used software Chromium 158, deterministic movement input and emulated touch. Physical Android and iOS, independent visual approval and production deployment remain unverified.

## Character direction

The supplied sheet is byte-identical to [the project source](../../sources/helia-v1615/helia.webp). Front, side, front three-quarter and back views come from its standing row. The [rear three-quarter drawing](../../sources/helia-v1619/rear-quarter.webp) was generated from the same reference for the two missing angles. Each heading uses a single head throughout the stride. Blinking changes the eyelids. Breathing moves the upper body while the shoes stay planted. A watch follows the anatomical left wrist where visible.

The existing 16.18 animation clock, pivot, floor contacts and 16.19 art descriptors remain in use. The world painter uses the matching side frame to resolve foreshortening. It draws the far arm behind the back, follows a continuous curve through each sleeve and trouser leg, and allows cloth and hair to extend beyond the old packed crop. The camera keeps the 3.17 framing. The same painter serves avatars that use the world rig. Boss Arena keeps the dedicated combat pack. Dino Run keeps its approved 16.9 runner. Portrait games retain their existing portraits.

Run `node tools/helia19/turnaround.mjs` with the local art toolchain, @napi-rs/canvas and ImageMagick to rebuild the lossless WebP and pins from the two sources. Run `node tools/helia19/checkTurnaround.mjs` to check connected silhouettes and packed bounds. This checks one logical resolution for disconnected regions larger than five pixels at alpha 110 or greater. It projects the measured bounds into five profiles. Human review still covers posture, likeness, foot sliding, fabric motion and pose transitions.

The extra texture and contour table load asynchronously. The entry sheet remains playable during transfer. The lightweight path in 3.18.1 keeps the pose correction when the supplemental image fails to load, provided the joint table is available. The release includes the new texture in its offline core. The slower-network startup path fetches the four entry resources together with the motion table and lets the player load before optional café decoration.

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

## Mobile refinement in 3.18.1

![Helia on the same Data Saver touch route, before and after the patch](save-data.webp)

On 3.18.0, enabling Data Saver skipped the joints and reference sheet. Helia reverted to a small raster with bent knees in profile. The [patch](https://github.com/Parsa-Emami/Demian/commit/6eb720b5bdb72843bfd15807bad626349bfbf226) pairs the smaller entry sheet with the compressed joints and reference artwork when the browser supports decompression and both integrity pins are available. The character remains playable while those two resources arrive. Browsers without compressed support can still use the original lite path. Offline play uses the installed pack. Data Saver still limits optional NPC loads.

The renderer chooses a scale per world profile so that a small input frame can still resolve the eyes, curls and trouser edges. It keeps both the 768-pixel work surface and the 1,048,576-pixel crop cache limit. The detail profile retains its original sampling. A missing turnaround image now uses the corrected joints with the previously loaded head. If the motion table is unavailable the base sheet remains playable.

### Measurements

The test used software-rendered Chromium at 390 × 844 CSS pixels and 2× density with Data Saver enabled and 2 GB reported device memory. The two rows use the same touch commands, including a return to idle. The counts cover response bodies for the Helia world assets. They exclude headers, UI, environment, lobby portraits and connection overhead.

| Helia world asset | 3.18.0 bytes | 3.18.1 bytes |
| --- | ---: | ---: |
| Motion, face index and face artwork | 174,948 | 174,948 |
| Packed body index | 32,542 | 32,546 |
| Base sheet | 1,038,742 | 517,374 |
| Compressed joints | 0 | 232,940 |
| Turnaround WebP | 0 | 279,512 |
| Total | 1,246,232 | 1,237,320 |

Run `node tools/helia19/checkTurnaround.mjs --without-turnaround` to test the alternate head. Run the same command without the flag to check the supplied artwork. Both passes covered 4,226 poses and 21,130 projected crops each. The largest measured extensions beyond the old packed crop were 0.81 and 4.44 logical units respectively. For upgrades between builds with identical turnaround art, use `node tools/check_helia_v16_rollover.mjs helia --world-motion --retain-turnaround` with the baseline and candidate site directories.

The [earlier](mobile/before.json), [patched](mobile/after.json) and [normal quality](mobile/normal.json) routes cover each of the eight headings at walk, run and sprint. Each movement returned to a stationary pose after release. The [network change check](mobile/save-data-resume.json) showed one foreground actor before the network change and resumed optional character loading afterwards. The [upgrade check](mobile/rollover.json) compared the installed turnaround hashes and restored the previous release. The [game routes](mobile/playtest.json) and [bundle audit](mobile/audit.json) ran against the patched export.

The updated suite passed 1,263 JavaScript tests including tests using the exported Helia pack. The mobile review used the project guidance on game assets, camera framing and scene setup. The automated tests do not establish device performance or human approval of the likeness.
