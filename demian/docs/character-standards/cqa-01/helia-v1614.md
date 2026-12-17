# Helia 16.14 · Practice 2.27.1

[Implementation](https://github.com/Parsa-Emami/Demian/commit/007fc1e64d83c8f780146c1cb6decc22552a3a65) · [Character sheet](../../../sources/helia-v1612/helia.webp) · [Previous movement review](helia-v1613.md) · [Pack hashes](helia-v1614.json)

The [final gameplay source](https://github.com/Parsa-Emami/Demian/commit/4959d85e6c6133638e120131ebf291094651b218) produced local release `de5eb77c58ba2157`. All 1,011 files matched their copies in the playable snapshot. The deployment workflow rebuilds against its own source commit. For the final timing change the local exporter reused the complete seven-profile pack after verifying its hashes against the seal. The shipped character files matched the full generation run byte for byte. Ranked configuration, combat damage, reach, collision geometry and jump physics are unchanged.

## Movement and sound

Helia's character record carries the sheet height of 164 cm. Her foot anchor remains at 94% of the logical cell. The joints follow the existing weighted stride paths. The near and far arms have separate drawing layers, a bent elbow and a fitted wrist cuff. Each viewing direction uses the same head throughout the action. Open World, After Hours, Café Rush and the arena share the body design. Dino Run uses a separate 96 px atlas with its own timings and slide recovery. Café Critters, Coffee Crash and Café Drift display the portrait.

The arena uses a guard, recoil, jab, cross, power strike, aerial strike and two additional jump poses. The forward jump carries the shared movement poses. Attack poses reach full extension on the first active tick and recover after the last active tick. Walk, run and sprint in the arena reflect sustained travel time at the existing movement speed.

A sustained-travel test caught an early gait change during the start animation. The arena now counts six simulation ticks of the visible walk or run before requesting the next gait. Transition time is excluded. Each facing must display at least four distinct frames in each gait and emit all three cues. The first frame of a new clip can land on either support foot.

Foot contacts use the two support markers. Takeoff and landing follow grounded state. Each cue has three synthesized variants. The sound engine limits voices, suppresses repeats and respects pause, visibility and mute. Arena replays suppress contact audio.

## Local verification

| Check | Result |
| --- | --- |
| [JavaScript log](evidence/helia-v1614-javascript.txt) | 1,119 tests passed across 249 files with zero failures or skips. This includes nine atomic deployment tests. The missing-character 404 in the log exercises a fallback. |
| [Animator and geometry](evidence/helia-v1614-geometry.json) | 1,480 transitions, 1,536 direction cases, 2,236 clip checks and 249,552 canvas draw cases. The focused run against the exported atlases passed 38 tests. |
| Identity and bounds | All 21,720 logical frame keys across seven profiles passed connected-silhouette, central head-patch and ground-bound checks. This includes reused poses. The desktop atlas is review-only. |
| [Acceleration](evidence/helia-v1614-acceleration.json) | All 72 fixed-step trials agreed across synthetic 30, 60 and 120 Hz schedules. |
| [Helia in eight games](evidence/helia-v1614-browser.json) | Both 390×844 touch emulation and 1440×900 desktop passed with no page or asset errors. Includes 33 isolated Open World jump trials, phone offline checks and three arena jump directions. |
| [Dino Run](evidence/helia-v1614-dino.json) | Selected Helia through the UI at 320×568, 390×844, 844×390 and 1440×900. Confirmed the Runner revision, slide, jump, pause, restart and Ultimate replay. The default Step 23 run passed too. |
| [Arena regression](evidence/helia-v1614-arena.json) | The separate cross-character suite covered keyboard, gamepad simulation, touch, rotation, replays and return to the world. |
| [Contact audio](evidence/helia-v1614-audio.json) | Web Audio started sources in each of the five games with an animated actor on both viewports. |
| [Update and rollback](evidence/helia-v1614-rollover.json) | 16.13 → 16.14 → 16.13 preserved the selection and switched the world and Runner assets. [The same test from 16.4](evidence/helia-v1614-rollover-legacy.json) passed. |
| [Release audit](evidence/helia-v1614-release.json) | Static validation checked 698 runtime references and six generations of compatible chunks. PWA, lazy loading, build, UI layers, master motion, pinned files and final validation passed. |
| [Additional browser scenarios](evidence/helia-v1614-games.json) | Open World, After Hours, Café Rush and audiovisual feedback passed. |
| Python | 31 character generation tests and three playable animation tests passed. The generation policy and exported Practice pack checks passed. |

The browser runs used software-rendered Chromium 143.0.7499.0. Phone input was emulated. Physical devices, independent art review and production deployment are outside these results. Pixel checks measure a fixed patch in each head direction and cannot judge every pose artistically.

The project router, threejs-scene-setup, create-game-assets, game-feel and audio-design guidance informed the separation of simulation, rendering, sound and asset limits.

## Reproduce the focused checks

Run from the application directory with the pinned art dependencies, Node dependencies, PHP CLI, Chromium and full first-parent Git history available. The compatible build archive used locally came from the previous playable build.

```sh
export VITE_DEMIAN_COMBAT_PREVIEW=1
export DEMIAN_PUBLIC_ORIGIN=https://demiancafe.ir
export DEMIAN_QA_SITE=_site
export DEMIAN_QA_REPORT_DIR=storage/app/qa/helia
export DEMIAN_HELIA_REVIEW_PACK_DIR=storage/app/qa/helia/pack
npm run build:static -- --helia-v16-14-preview
npm run test:ci
python tests/test_character_generation_gate.py
python tests/test_playable_human_animation.py
python tools/check_helia_v1614.py --site _site
node tools/qa/helia_motion.mjs "$DEMIAN_HELIA_REVIEW_PACK_DIR" helia "$DEMIAN_QA_REPORT_DIR/geometry.json" 16.14
DEMIAN_QA_HELIA_ASSETS=_site/assets/characters/helia node --test tests/js/HeliaMotionContinuity.test.js tests/js/HeliaEightWay.test.js tests/js/HeliaContact.test.js
npm run test:helia:browser
npm run test:dino-step23:browser -- --helia
DEMIAN_QA_REPORT_DIR=storage/app/qa/helia/arena node tools/combat/check_boss_arena.mjs
```
