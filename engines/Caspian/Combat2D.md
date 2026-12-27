# Lantern practice in Caspian

The Unreal module renders textured rectangles through ACaspianHUD. The browser uses the Classic contour painter. Both consume integer state at 60 Hz. The optional 2.5D appearance comes from overlapping flat layers. Neither path needs a character mesh, a skeleton or a perspective camera. The experiments under CharacterLab stay outside the staged content.

## Play

In the Classic Practice export, open Boss Arena and choose an entry beginning with «تمرین» in the mode selector. The first of 15 drills has ten selectable opponents. The Guardian keeps its own atlas. Nine additional opponents share a directional atlas and a nine-panel painted background. The browser rasterizes just the current pair of rows on a reusable 2592 by 324 canvas. Baking checks every pixel in those rows against the native atlas. Jump directly over an enemy and tap light attack to plunge. A confirmed contact restores the hover and allows a dash cancel during the rebound. The four previous modes retain their collision model. Only automated tests can play back saved inputs. Lantern scores stay in the current Practice run. Soul and Tower checkpoints last within a same-character, same-difficulty retry. No ranked upload, subscription, reward or settlement is added.

In Unreal launch DinoRun59 with -game -Combat2D or use Tab from Dino Run. Press 1 to change actor, 2 for technique, C for difficulty, left/right for mode and Enter to start. A/D move, Space jumps and a second press suspends briefly. J/L attack, K guards or parries, C dodges, G charges, F uses a skill, U triggers burst, M toggles motion, P pauses, R returns to selection and Tab returns to the runner. The HUD also accepts touch and controller input. The gamepad menu uses the horizontal stick or D-pad, Y for hero, LB for style, B for difficulty and A to start. The two graphical implementations have different HUDs, lighting and effects. The browser audio system runs only in the web build.

## Build and verify

Use the repository Node and Python dependencies. In demian/ run

```sh
VITE_DEMIAN_COMBAT_PREVIEW=1 npm run build:static -- --helia-v16-18-preview
node tools/combat/check_lantern.mjs
node tools/combat/check_court.mjs
node tools/combat/check_boss_arena.mjs
node tools/qa/check_runner_pose.mjs
node tools/qa/check_caspian.mjs
node tools/combat/compile_lantern.mjs --check
```

For new character art run node tools/combat/bake_classic.mjs after rebuilding. This overwrites Content/Combat, Reports/combat.sha256 and the frame table. Use a clean review branch. It checks the source sheet hashes, renders Helia before Hannaneh, exports 22 clips per facing and tests 526 nonempty cells per actor. Each 168 px cell has its pivot at (84,152) and body height 106. Both directions are stored independently. Combat cells have their own origin within their crop. The runner keeps its original 192 px grid and 0.50/0.94 pivot. Compare the new images and hashes before promoting them.

To rebuild the court, use node tools/combat/bake_court.mjs from demian with the same Chromium executable as the art review. The script draws the source paths into 12 poses for each facing. The two rows per opponent use a 216 by 162 cell with feet at (108,153). Both renderers use the same 144 by 108 destination. The generated room grid in Rooms.jpg is also the web source. Preserve the four-pixel panel insets when sampling. Check the atlas margins and all eight digests with python3 -B engines/Caspian/Tests/lantern_review.py from the repository root.

Edit LanternTrial.js as the single simulation source. Keep integer fields, explicit branches and fixed-size state. The small code generator only handles the present scalar subset. Avoid implicit numeric conversions, JS-only operators, strings, division, dynamic collections and unbounded arithmetic. Regenerate with node tools/combat/compile_lantern.mjs. From engines/Caspian run bash Tests/check.sh. The C++ test checks draw bounds, pause, input and render schedules. The parity harness compares selected state fields and actor slots at every tick, using the same command stream for each pair. Neither a command-line build nor the browser test loads the Unreal module.

With an installed matching Unreal 5.9 toolchain, set UE_ROOT and run bash Tools/linux.sh check or Tools/windows.ps1 -Target Check. Require Replay, Assets and Combat2D in the automation report. Check the textured HUD in a real viewport and a packaged build, including touch cancellation, focus transitions, both facings, the first load and low memory devices. Eight flat textures expand to about 154.2 MiB of RGBA before driver overhead or mipmaps. This is a size estimate. Measure this separately from the optional browser pack. Browser timing is CPU call duration and cannot establish GPU frame time.

[Practice checks and loading measurements](Reports/lantern-practice.json) · [Direction and limits by phase](../../demian/docs/combat-universe/CLASSIC-2D.fa.md) · [Evidence map](CharacterLab/classic-2d.csv)

## Character and device review

Keep 3.18.4 identity and 3.23.0 timing. Work on the source sheets in roster order. Verify glove scale against the pose independently of projected forearm length. Check the left wrist under occlusion and keep the pendant under the front arm. The grip table stores the leading hand in sixteenths of a gameplay unit from the foot pivot for each facing. The contact effect connects the rendered hand to the enemy position captured on a successful hit. Collision reach, scoring and facing use the simulation. The room reveal fades on the first command. Jump shortens the recovery after clearing a room. Choices, checkpoints and the time limit still apply.

From engines/Caspian run the following checks after building the web candidate and baking from the same source.

```sh
python3 -B Tests/lantern_review.py
bash Tests/check.sh
python3 Tools/lantern_review.py audit ../../playable
(cd ../../demian && DEMIAN_QA_SITE=../playable node tools/combat/check_lantern_soak.mjs)
```

The offline soak launches both actors in all drills ten times. It measures JavaScript heap samples and DOM retention in Chromium. Inspect the wrist, pendant, hair, sleeves and attack trail on both sides at gameplay scale. Compare the first turn, both braking directions, hit stop, pause and retry. Always compare the latest images to the earlier approved sheets. A fully opaque grip pixel alone cannot identify a finger or approve a drawing.

## Hardware run

Use a Linux host with the project dependencies, enough local storage and an installed graphics driver. Set UE_ROOT to the 5.9 install or run `bash Tools/linux.sh install-engine` to build from the pinned source without Emscripten. Run `bash Tools/linux.sh check` for editor automation and `bash Tools/linux.sh linux` for the packaged client. Open the package with `-Combat2D` and record the viewport separately. The editor automation runs with NullRHI and cannot measure a GPU.

On the same GPU host run `bash Tools/linux.sh profile` in a dedicated game process. The opt-in development flag `-LanternBench` starts a two-cycle capture after warm-up, using 600 frames for each of 15 drills for each actor. It exits the benchmark process after allowing the CSV writer to finish. The report requires rendered frames, GPU pass columns and resident memory samples throughout both cycles. Keep the original CSV. Inspect allocations and texture residency separately in Unreal Insights. There is no automatic performance sign-off.

## External evidence

The audit command hashes the candidate files, native inputs and review matrix. Record its candidate digest with the captured evidence. Run `python3 Tools/lantern_review.py accept ../../playable --review /path/to/review`. All evidence references use a path relative to the review directory and a sha256 value calculated from the file.

The directory contains review.json. Include candidate, engine, automation (the Unreal JSON report), gpu (the raw CSV), packagedViewport, devices, operator, reviewer, accepted, items, approval, deployRehearsal and rollbackRehearsal. Each device records platform (android, ios or desktop), physical, model, os and actors. Each of helia and hannaneh has coldMs, controls, resume, offline, reducedMotion and a unique capture. Record controls and recovery on actual hardware. Each of the 70 item IDs has a passed boolean and an evidence reference. Recheck fingerprint and observations whenever the candidate changes.

The tool checks consistency and coverage. The reviewer must inspect the footage, machine, identity, authorship and release records independently. Synthetic parser tests and completed CI do not constitute approval. Existing art and production release gates still apply. Keep review material outside the public bundle.

## Classic touch and motion checks

The browser presentation follows the Caspian Classic 2D and studio QA guides. The lobby, game introductions and result panels use the UI and effects guides. Review static and reduced motion views for both active characters. Changing direction retains elapsed animation time, the initial combat stride advances during entry, and the chase camera settles after a sprint. A quick slide press survives the interval between simulation ticks.

The touch default preserves the high artwork profile. Only the presentation pixel budget responds to frame pressure. User-selected quality takes precedence. The portrait duel caches its static backdrop and keeps combatants, contact shadows and telegraphs in the live pass.

Before export, run the combat reference, character follow, world locomotion, runner, touch, quality and settings tests. After export, run `node tools/combat/check_arena_touch.mjs` from `demian`. Compare all 100 samples per viewport using the same browser and throttling. Measure the interval from the pointer timestamp to the canvas draw separately from accepted simulation ticks. Retain physical Android and iOS, GPU and Unreal texture checks as independent external evidence.
