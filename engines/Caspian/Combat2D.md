# Lantern practice in Caspian

The Unreal module renders textured rectangles through ACaspianHUD. The browser uses the Classic contour painter. Both consume integer state at 60 Hz. The optional 2.5D appearance comes from overlapping flat layers. Neither path needs a character mesh, a skeleton or a perspective camera. The experiments under CharacterLab stay outside the staged content.

## Play

In the Classic Practice export, open Boss Arena and choose an entry beginning with «تمرین» in the mode selector. The first of 15 drills has ten selectable attack styles. All use the existing Clockwork Guardian art while independent designs await review. The four previous modes keep their existing replay and collision model. Lantern scores stay in the current Practice run. Soul and Tower checkpoints last within a same-character, same-difficulty retry. No ranked upload, subscription, reward or settlement is added.

In Unreal launch DinoRun59 with -game -Combat2D or use Tab from Dino Run. Press 1 to change actor, 2 for technique, C for difficulty, left/right for mode and Enter to start. A/D move, Space jumps and a second press suspends briefly. J/L attack, K guards or parries, C dodges, G charges, F uses a skill, U triggers burst, M toggles motion, P pauses, R returns to selection and Tab returns to the runner. The HUD also accepts touch and controller input. The gamepad menu uses the horizontal stick or D-pad, Y for hero, LB for style, B for difficulty and A to start. The two graphical implementations have different HUDs, lighting and effects. The JS audio and replay systems are not Unreal features.

## Build and verify

Use the repository Node and Python dependencies. In demian/ run

```sh
VITE_DEMIAN_COMBAT_PREVIEW=1 npm run build:static -- --helia-v16-18-preview
node tools/combat/check_lantern.mjs
node tools/combat/check_boss_arena.mjs
node tools/qa/check_runner_pose.mjs
node tools/qa/check_caspian.mjs
node tools/combat/compile_lantern.mjs --check
```

For new character art run node tools/combat/bake_classic.mjs after rebuilding. This overwrites Content/Combat, Reports/combat.sha256 and the frame table. Use a clean review branch. It checks the source sheet hashes, renders Helia before Hannaneh, exports 22 clips per facing and tests 526 nonempty cells per actor. Each 168 px cell has its pivot at (84,152) and body height 106. Both directions are stored independently. Combat cells have their own origin within their crop. The runner keeps its original 192 px grid and 0.50/0.94 pivot. Compare the new images and hashes before promoting them.

Edit LanternTrial.js as the single simulation source. Keep integer fields, explicit branches and fixed-size state. The small code generator only handles the present scalar subset. Avoid implicit numeric conversions, JS-only operators, strings, division, dynamic collections and unbounded arithmetic. Regenerate with node tools/combat/compile_lantern.mjs. From engines/Caspian run bash Tests/check.sh. The C++ test checks draw bounds, pause, input and render schedules. The parity harness compares selected state fields and actor slots at every tick, using the same command stream for each pair. Neither a command-line build nor the browser test loads the Unreal module.

With an installed matching Unreal 5.9 toolchain, set UE_ROOT and run bash Tools/linux.sh check or Tools/windows.ps1 -Target Check. Require Replay, Assets and Combat2D in the automation report. Check the textured HUD in a real viewport and a packaged build, including touch cancellation, focus transitions, both facings, the first load and low memory devices. The atlas pair alone expands to about 114 MiB of RGBA before driver overhead. Measure this separately from the optional browser pack. Browser timing is CPU call duration and cannot establish GPU frame time.

[Practice checks and loading measurements](Reports/lantern-practice.json) · [Direction and limits by phase](../../demian/docs/combat-universe/CLASSIC-2D.fa.md) · [Evidence map](CharacterLab/classic-2d.csv)
