# Helia and Dino Run Ultimate in Demian 3.17.0

![Open World at 390 × 844 CSS pixels, with 3.16.2 above and 3.17.0 below](helia-comparison.webp)

The top row shows 3.16.2. The bottom row shows 3.17.0. Chromium captured equal 200 × 220 CSS pixel regions at 2× device scale during a front idle, a diagonal walk and a side step. The camera followed the same keyboard route. Animation phases and ambient particles vary slightly. [View the full portrait screen](open-world.webp).

## How Helia is drawn

The 16.18 motion and 16.19 face sheets keep their existing timing, anchors and image hashes. A compact joint file drives new sleeves, cuffs, belt, fabric folds, boots and the left wristwatch. The browser requests it after the first artwork, verifies it and caches the result. The opening sheet and data saver path retain the established drawing. The renderer can fall back to the original sprites when extra detail is unavailable.

World poses use a 3× drawing surface. Combat uses 2×. These factors describe the intermediate canvas. Screen resolution still depends on the device and render budget. The camera frames a 127.5 CSS pixel reference body on a 390 × 844 screen, up from 90. The underlying body size, collision geometry and foot pivot stay constant. Portrait duels keep both fighters in frame. Reduced motion retains the fixed arena view. Café Rush keeps the full task board in view. Three games use the existing 688 pixel portrait in the toolbar.

The authoring command `node tools/helia19/compileDetail.mjs` uses the existing pose generator and painter with Python and the local art toolchain. The shipped joint file and integrity pin are checked in. Normal game builds read them directly.

## Ultimate

Dino Run opens directly into Ultimate and keeps Helia's 16.9 runner. The lesson teaches jumping and sliding on the same physics. Scores and replays are local to the new rule version. Existing records stay separate. No score goes to the weekly competition.

![Eight-wave course at late speed with a triple obstacle above and a double jump below](wave-eight.webp)

The first wave introduces ground objects, overhead signs and gaps. Later waves add moving obstacles, attackers, pairs, triples, long gaps and slide tunnels. The eight wave boundaries are 0, 15, 35, 65, 110, 180, 300 and 480 seconds. The course interpolates spacing between boundaries, reserves landing and recovery time and gives a short breather after each ninth group. Two arrows at a long gap signal a second jump.

[Seeded runs](courses.json) used simulated inputs at 60 ticks per second. Each of the 12 runs reached the 15 minute limit. They averaged 38.9 obstacles in minute one, 96.8 in minute five and 106.7 in minute ten. The mix varies by seed. The [late-course captures](peak.json) fast-forwarded the same simulation with seed 1379. These samples test reachability. Human difficulty and physical device performance still need playtesting.

## Verification

The source revision is [3a5f48e](https://github.com/Parsa-Emami/Demian/commit/3a5f48e2deb485603ce2fe6e970da1fbc5715730). The [public-origin bundle audit](production-audit.json) and [upgrade and rollback test](rollover-public.json) cover the canonical export. The browser reports below use the local export from the same commit. The two exports have identical application chunks and artwork. Site metadata, release identifiers and worker manifests vary with the origin.

| Check | Observed result |
| --- | --- |
| JavaScript release suite | 1,254 passed with the preview motion assets, including 100,000 generated encounter checks and complete seeded courses with timing offsets |
| Animation and character generation | 36 Python tests passed, along with the generation gate and 16.18 motion checks |
| [Game screens](playtest.json) and [Helia](helia-browser-checks.json) | All eight game screens opened on desktop and emulated mobile. The jump test now waits for idle and starts observing takeoff before sending input. |
| [Camera](camera.json) | Desktop, portrait, landscape, pinch, wheel, overview, resize and reduced motion passed |
| [Runner](dino-run-browser.json) | Four layouts passed including touch, keyboard, pause, recovery and replay |
| [Combat](combat.json) and [frame coverage](starlight.json) | 84 clips and 1,574 draws each online and offline. Both views kept the fighter visible. |
| Release integrity | Skill integrity, UI layers, motion, release checks, versioned chunks, static assets, lazy packs, PWA integrity and offline startup passed |

Chromium used software rendering and emulated phone input. The project guidance applied covered scene setup, camera systems, level design, procedural generation and game assets. The game retains its existing Canvas 2D and three.js runtime.
