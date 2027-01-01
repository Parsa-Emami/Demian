# Classic 2D · 29-character practice

Use the [Helia family reference](cqa-01/helia-family.json) for every playable figure and sheet. Helia defines the style, pose and motion. Hannaneh is the finalized second reference, with her own sweater, boots, two-tone bob and eye landmarks. Open `cast.html#hannaneh` with comparison enabled. Step through the same frame on both sides, then select the target appearance. Keep the same direction, contact point and timing. The other 27 characters are selectable appearances for Helia's controller. Wings, companions, clothing and action effects are visual. The existing two-character release and the archived 3.18.4 decision stay intact.

## Helia and Hannaneh in 3.56

Open `cast.html#hannaneh`, choose a movement and direction, then step to the frame to review. **شیت گروهی** pauses on that exact exposure and uses the same renderer and pivot for each appearance. Select a figure to return to the paired view without resetting the frame. **ذخیرهٔ شیت** exports the group as PNG. The full gallery loads only when requested.

The Classic 2D, Pixelorama, game feel, physics tuning and Caspian review used the original sheets for identity. The source comparison against `cc03f765` preserved all 4,250 world, 780 runner and 1,574 combat samples plus 803 Lantern ticks in both motion modes. Positions, rotations and secondary motion are rounded to four decimals before hashing. These are pose measurements, independent of costume pixels. The six world layouts now recover the same 4,226 detail anchors from the Helia crops. The anchor grid uses hundredths of a 160-unit frame. Horizontal crop origins are multiples of 40 in this grid. The 28 vertical crop bottoms are distinct even with the two-unit rounding error in the smallest layout.

Run `node --test tests/js/HeliaFamilyReference.test.js tests/js/HannanehLandmarks.test.js tests/js/ClassicCastReference.test.js` from `demian`. The historical source hashes, previous renderer files, current files and cast bindings are checked by `tools/approved_helia.py`. Compare the output of `node tools/qa/helia_family_reference.mjs` against a reviewed baseline before changing a lock. Do not generate expected pose hashes from the candidate. A new rendering decision must preserve its predecessor and identify the reviewed changes.

## Public Practice

The static unranked 16.18 export adds `play.html` for play and `cast.html` for frame inspection. The sidebar links to this build. The optional gallery loads relative textures from this release. The separately downloadable viewer embeds its own textures. The game loads the selected strip before creating an avatar. There is no leaderboard submission or production roster expansion. Save Data and reduced motion keep the static sheet face in the portrait games. Open World, After Hours, Café Rush, Dino Run and the arena use actors. Café Critters, Coffee Crash and Café Drift use portraits.

The review used Classic 2D and Caspian, animation and collision, game AI, game feel, materials and effects guidance. Checks include `ClassicKinetics.test.js`, `ClassicCastActing.test.js`, `ProjectedGlass.test.js`, `BossPatterns.test.js`, the shared native Lantern simulation, and the browser matrix below. Physical Android, iOS and the Unreal Editor HUD need separate runs. See the [cue sheet and prompts](ENSEMBLE.fa.md).

## Character selection and pacing in 3.52

The selector, lobby and inspection gallery use the same identity. Each of the 27 additional characters has a 176-pixel thumbnail, a 688-pixel transparent portrait and a 1230-pixel-high figure. Seventeen come from the supplied sheets, seven from individual archived covers and three from archived master poses (Ainaz, Amin and Amirreza). Helia and Hannaneh retain their original files. The grid loads on demand and the game loads the large art for the selected character. To reproduce the extra sprites, use ImageMagick 7 and run `node tools/cast/compile-cards.mjs /path/to/original-sheets` with the original filenames. The private source sheets stay outside the build.

The Game Studios performance review covered the Canvas renderer, Classic 2D animation, interface and Caspian. The renderer reuses a pose only when its inputs match. A close-up still draws directly. Dino Run keeps its 320-pixel cells and timings. It separates the 32 run or sprint exposures from 56 other live poses. Memory grows on demand to at most 34.375 MiB of RGBA surfaces for the selected runner. The menu frees both pools. On the 1,800-tick seed 127 trace at interpolation 0.5, the previous 36-cell pool needed 953 paintings. The separated pools needed 128. Open World projects the prepared player layer into the lighting mask. Adjacent furniture bands share a paint only where the sorted queue has no intervening actor or contact mask. After Hours retains up to 3.2 million native pixels for static light plates and draws the moving trim, shadow and glow separately. The scene key tracks floor dependencies independently of sky loading.

Café Rush reuses floor lighting and clipped furniture at the original backing density while the view is fixed. The arena can reuse an identical stationary court background. Moving reflections, fighters, floor cues and station effects still draw live. Furniture and court caches each cap at 1.6 million pixels. The local mixed-camera comparison of the arena layers found zero mismatches across 42,790,800 sampled pixels. In the 780 × 1688 browser comparison, the furniture change reduced median synchronous frame time from 19.1 to 15.8 ms. Lighting and furniture edges differed by up to four channel values out of 255. These isolated measurements do not predict frame pacing on a device.

Local checks covered 244 pose comparisons and 7,302 effect draws. The lighting comparison sampled five positions and three power states at each of 390 × 844 and 780 × 1688. The largest mean absolute RGB channel difference from direct painting was below 0.6 on a 0–255 scale. Pixel edges can differ after compositing. Timings from the shared local software browser vary with host load and some miss 60 FPS.

Use the following checks with a refreshed public export. The ensemble workflow repeats the route command for each of the eight game IDs, then recomputes the combined report from the raw files. The default browser emulates touch at DPR 2 and records density transitions. The 3.52 pull request tests both default and fixed High density with separate artifacts. Set `DEMIAN_PIN_HIGH=true` for a separate fixed High run. `STRICT=true` makes timing misses fail the command. Missing routes, incorrect identities and invalid evidence always fail. The short check requires at least 30 seconds of active play per combination, 58 FPS per window, p95 at most 20 ms and p99 at most 34 ms. The 15-minute route check, physical devices and Unreal Editor HUD remain separate.

```sh
node tools/cast/check-picker.mjs _site --public --all
node tools/cast/verify-exposures.mjs
DEMIAN_VIEWS=normal,save,desktop node tools/cast/check-practice.mjs _site --batch
node tools/cast/records.mjs _site
for game in open-world dino-run after-hours cafe-rush cafe-critters coffee-crash cafe-drift boss-arena
do
    DEMIAN_QA_RELEASE_DIR=_site node tools/device-lab/ensemble-pacing.mjs "$game" storage/app/qa/ensemble-pacing
done
node tools/device-lab/ensemble-report.mjs storage/app/qa/ensemble-pacing
```

## Run

Use the project's Node version and npm dependencies in the inner `demian/` directory, with the matching `playable/` export alongside it. The standalone viewer opens from disk. For the eight games start the local server.

```sh
node tools/cast/build.mjs storage/app/qa/ensemble/review.html
node tools/cast/practice.mjs
node storage/app/qa/ensemble/serve.mjs --open
```

The practice builder also accepts a target directory. Give it a new directory named `Practice` to install the local launchers next to it. The server listens on loopback. A busy port selects a temporary origin with separate browser settings. Python 3 can also serve the Practice directory. No API credentials, account, network or worker installation are needed for play. Local review packages must stay separate from the published PWA.

Select a character, motion family, action and direction. Compare with Helia, slow the clock or use the arrow keys to step. The viewer repeats even one-shot actions. The reduced-motion preference starts playback paused. The joint overlay is available on the 27 new rigs. PNG export omits the overlay and background, uses up to eight columns and preserves each family's pivot. Use the embedded timeline for exact durations.

Choose ورود به بازی‌ها to open the game menu. The character tile, in-game selector and P shortcut share all 29 choices. Changing appearance starts a new session. Cancel or select the same person to keep the current one. The local URL selects the controller even if storage is unavailable.

## Reference and scope

The [motion table](../../tools/cast/timeline.mjs) validates the timing digests of the [reference pair](cqa-01/classic-pair-3.42.0.json). The [identity lock](../../tools/cast/lock.mjs) checks both master sheets, both turnarounds, the runner atlas and texture, and the shared joint data. A mismatch stops the build. Artists can compare the approved pair side by side with each new rig in the same frame.

| Family | Directional clips | Unique slots | Exposures with holds | Cell | Pivot |
| --- | ---: | ---: | ---: | ---: | --- |
| World | 376 | 4,226 | 4,250 | 256 | 0.50, 0.94 |
| Dino Run | 76 | 708 | 780 | 192 | 0.50, 0.94 |
| Combat and directional jump | 84 | 1,574 | 1,574 | 256 | 0.50, 0.88 |

World, After Hours and Café Rush use live body poses. The runner uses measured gaze, pitch and foot landmarks. Caspian keeps the 2D scene and uses the live character layer for custom appearances. Boss Arena preserves combat windows and named half frames. Café Critters, Coffee Crash and Café Drift use portraits, with static portraits for Save Data or reduced motion. The world and runner tick rate remains 60 Hz. Browser comparisons cannot establish physical refresh rate or device endurance.

## Sheet register

The 20 supplied files contain 19 unique sheets. Sadro appeared twice. The pair matched their two original masters byte for byte. Seventeen additional subjects use supplied images. Ten use their previous individual archives. The [layout](../../tools/cast/heads/layout.json) records each original digest and filename, eight source mappings, eye positions, eyelids, chin and encoded bytes. Missing angles use that subject's archive, reflected or composed views. Each of the 27 strips measures 1344 × 208, with 168 × 208 cells ordered S, SE, E, NE, N, NW, W, SW. Only the selected strip is required for play. A decoded strip costs 1,118,208 RGBA bytes. The live runner bounds the cache at 36 canvases of 320 × 320.

| Sheet | Reference | Visible checks |
| --- | --- | --- |
| Helia | Matched master | Hair contour, silver pendant, belt, wrist and foot support |
| Hannaneh | Matched master | Blonde locks, dark bob, ribbed turtleneck, boot laces and gaze |
| Negar | Supplied | Floral scarf and tail, yellow overshirt and left watch |
| Mojtaba | Supplied | Glasses, dark beard, ember wings and violet spirit |
| Rez | Supplied | Curls, rings, cargo pockets and cream shoes |
| Zohre | Supplied | Red knit, ivory collar and bangs |
| Sinoo | Supplied | Black hood and two hand-bound flames |
| Matin | Supplied | Bun, tattoos and left silver watch |
| Pezhman | Supplied | Pale glasses, apron, straps and coffee splash |
| Darya | Archive | Dark tee, loose trousers and tuxedo cat |
| Arsal | Archive | Slicked hair, moustache and gold detailing |
| Ainaz | Archive | Long straight hair and cream tailoring |
| Amin | Archive | Turquoise polo and metal watch |
| Amirreza | Archive | Blue shirt, ivory feathers and back emblem |
| Dandelox | Supplied | Pleats in jump and slide, black cat and book |
| Elaheh | Supplied | Short curls, high collar, worn denim and cup |
| Hanna | Supplied | Sunglasses, gold-trim bag, skirt and heels |
| Hossein | Archive | Aviators, close beard and silver buckle |
| Iman | Archive | Red accents on polo and round watch |
| Kiana | Supplied | Long dark hair with violet highlights and trailing strands |
| Marjan | Supplied | Rolled cuffs, chestnut hair and heart mug |
| Mobina | Supplied | Red curls, cat print and paw burst |
| Mohana | Supplied | Red glasses, navy knit and light shoes |
| Mori | Supplied | Round glasses, blue knit and idea effect |
| Sadro | Supplied | Earrings, cross and dark trousers |
| Setayesh | Archive | Copper curls, pendant and forearm detail |
| Tiam | Supplied | Plaid, black glasses and archived shoulder companion |
| Uzudi | Archive | Raven wings, shorts and arm tattoo |
| Yalda | Archive | Navy zip jacket and pale shoe tips |

## Reproduce the checks

Set `DEMIAN_BROWSER_EXECUTABLE` for a local Chromium executable when needed. WebKit uses the Playwright browser installation. ImageMagick with WebP support is required for strip verification and optional recompilation. Compiling from original sheets accepts a private input directory and an optional separate output directory. Original uploads are unnecessary when building from the checked strips.

```sh
node --test tests/js/ClassicPairStandard.test.js tests/js/ClassicCastLab.test.js
node tools/cast/check-heads.mjs
node tools/cast/check.mjs storage/app/qa/ensemble/review.html
node tools/cast/check-effects.mjs --full
site=storage/app/qa/ensemble/Practice
node tools/cast/check-picker.mjs storage/app/qa/ensemble
node tools/cast/check-practice.mjs "$site" --batch
DEMIAN_QA_SITE="$site" node tools/qa/check_runner_pose.mjs --ensemble
node tools/cast/records.mjs "$site"
node tools/cast/check-draw-cost.mjs "$site"
node tools/validate_build_bundle.mjs --build-root "$site/build"
```

For focused runs use `DEMIAN_LOOKS`, `DEMIAN_VIEWS` and `DEMIAN_WORKERS`. The batch option sends browser clicks to the start dialogs. Omit it for touch input on every dialog. Add `--webkit` to the practice check for WebKit. Runner comparisons use the same logical viewport and a fixed device scale for the ensemble. The original pair test retains its high-density mobile profile.

The records command requires successful Chromium results in both normal and Save Data modes. It writes one record per subject, plus shared tick windows, seam displacement and movement coverage. Only the 27 new drawings use the adapter's draw counter. The original pair uses its own renderer.

This review used the project guidance for classic sprite authoring, motion and collision, Canvas presentation and Caspian. See the [sheet workflow](SHEET-TO-GAME.fa.md) before any promotion. Owner likeness decisions, physical Android and iOS, the Unreal Editor HUD, independent review and ranked release remain separate from this local exercise.

## Review run on the 3.50.0 base

The 29 identities produced distinct drawings. The offline viewer passed 1,044 samples across the action families, PNG export and desktop and phone layouts. The 27 additional strips yielded 216 distinct directional cells, 200 visible eye landmarks and 1,919,686 encoded bytes. The local browser matrix passed 464 Chromium cases across eight games, 29 looks and two data profiles. WebKit exercised both Hannaneh and Mojtaba in all eight games in both profiles. The picker returned the expected appearance after keyboard and touchscreen selection.

The paired runner trace compared 28 subjects against Helia in each of two viewports. Each trace checked 536 fixed steps and 79 drawn poses, broken down into 32 running, 32 sprinting, eight sliding and seven jumping frames. The shared native simulation matched 270,939 JavaScript ticks. Native controls passed the address and undefined-behavior checks with leak detection disabled on the traced host. The game tests passed 1,678 checks. Deployment and device certification were outside this run.

The drawing benchmark samples uncached 256-pixel Canvas 2D actors after warmup and forces a synchronous pixel read. Its timings exclude the surrounding level, the HUD and display refresh. Run it with other tests idle to separate rendering from host contention.
