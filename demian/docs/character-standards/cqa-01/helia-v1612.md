# Helia 16.12 in Practice

[Character sheet](../../../sources/helia-v1612/helia.webp) · [Pack fingerprints](helia-v1612.json) · [Previous version](helia-v1611.md)

![One synchronized cycle of the three gaits in eight directions](evidence/helia-v1612-motion.webp)

The comparison uses the game's Canvas draw function and the 88 px runtime cells at 2×. Each row advances at 16 samples per second so the poses can be compared side by side. Actual game speed follows distance.

## Character and scope

The supplied sheet has SHA-256 `8b7ef330b4de75af3ef543cfe7422371fa30f4ccd915f9cca17e94e6c4ddf579`. The compiler reads the four turnaround panels, removes the connected paper background and attaches the head and hair at the neck. It mirrors the lateral views and retains the existing rear three-quarter view, torso and rig. The buckle and pendant follow the body. Existing neutral poses, portraits, social actions and dedicated arena actions are retained.

Open World, After Hours and Café Rush use the new world gait art. The two side-facing gait routes share the matching east and west frames. Boss Arena retains its own contact logic and jump library. Café Critters, Coffee Crash and Café Drift continue to use portraits. Dino Run's atlas and texture stay byte-identical to 16.9. The export guards reject a Practice refinement with a Ranked API.

## Grounding and transitions

The animation compiler uses a two-segment leg solve with fixed 21 px segments. During support it limits the target to a reachable radius of 41.85 px, compensates for body lean and travel, and eases off over five samples into swing. Each arm moves opposite its leg. Contacts alternate at samples 0 and 16 in 32-pose cycles across eight headings. Running and sprinting both have a flight interval. This is a flat-ground solve baked into sprites. Sloped surfaces would require an independent height query and leg compositing at runtime.

| World gait | Distance per cycle | Support samples | 16.11 RMS | 16.12 RMS |
| --- | ---: | ---: | ---: | ---: |
| Walk | 3.4 | 0–16 | 0.739 | 0.111 |
| Run | 6 | 0–10 | 1.371 | 0.840 |
| Sprint | 6.4 | 0–8 | 0.587 | <0.001 |

RMS measures the change in horizontal ankle position between samples in 160 px authoring coordinates after root travel and hip offset. The estimate excludes shoe roll, camera projection and texture quantization. Check visible shoe contact separately on real displays.

The animator uses shared endpoint poses and joint-space intermediates. A request for a third gait during a transfer lets the active bridge finish at an accelerated rate before resolving the latest input. Returning to the source reverses the bridge. Takeoff cancels the transition on the input tick. The behavior is scoped to 16.12 world animation.

## Asset budgets

| Profile | Decoded bytes | Limit in MiB | Output |
| --- | ---: | ---: | --- |
| Lite | 5,683,096 | 6 | Practice |
| Compact | 7,204,152 | 8 | Practice |
| Runtime | 18,075,072 | 18 | Practice |
| Mobile | 25,249,104 | 25 | Practice |
| Desktop | 23,104,356 | 24 | Review |
| Detail | 37,568,512 | 38 | Practice |

## Reproduction

Use Node 24, the locked npm dependencies, Python 3.12 with `tools/requirements-ci-art.txt`, and Chromium. Run from `demian` with full first-parent history and the previous hashed module archive for rollover checks.

```sh
export VITE_DEMIAN_COMBAT_PREVIEW=1
export DEMIAN_PUBLIC_ORIGIN=https://demiancafe.ir
npm run build:static -- --helia-v16-12-preview
python3 tools/check_helia_v1612.py --site _site
python3 tests/test_character_generation_gate.py
python3 tests/test_playable_human_animation.py
npm run test:ci
DEMIAN_QA_HELIA_ASSETS=_site/assets/characters/helia node --test tests/js/HeliaMotionContinuity.test.js
DEMIAN_QA_SITE=_site DEMIAN_QA_REPORT_DIR=storage/app/qa/helia npm run test:helia:browser
DEMIAN_QA_BASE_SITE="$PREVIOUS_SITE" DEMIAN_QA_SITE=_site node tools/check_helia_v16_rollover.mjs helia --world-motion
```

The rollover command above expects a 16.11 baseline with the same Runner pack. The historical 16.4 gate also uses `--runner-motion` because its Runner files differ.

The project router, threejs-scene-setup, create-game-assets, input-systems and game-feel guidance informed the separation of simulation, input and art, the source registration and the review at game scale. The pinned three.js version remains 0.185.1.

## Validation of the checked-in build

Practice 2.24.0, release `b895051f8d439ff1`, was exported from game source `dd8b998eb8ccb42d41d04540dd99ffbe8fb252d0`. The accompanying test and documentation changes do not change the runtime. A subsequent Pages build can have a different release identifier.

| Check | Result |
| --- | --- |
| Regression suites | 1,108 JavaScript tests passed with PHP 8.4 available to the deployment fixtures. The 30 generation, three playable character and 22 motion continuity tests also passed. |
| [Clip geometry](evidence/helia-v1612-geometry.json) | 2,236 clips, 1,536 heading checks and 1,480 transition checks passed. |
| [Acceleration](evidence/helia-v1612-acceleration.json) | All 72 isolated Open World replays stayed below or at the target speed. Travel and final pose matched at synthetic 30, 60 and 120 Hz. Walk and Sprint used full input. Run used 80% stick travel to stay below the Sprint threshold. |
| [Browser checks](evidence/helia-v1612-browser.json) | Software Chromium passed eight games at 390×844 and 1440×900. The walking probe now samples state and frame together to avoid crossing a transition between two browser calls. |
| [Boss Arena](evidence/helia-v1612-arena.json) | Both desktop and emulated phone sessions completed, including phone rotation. |
| [PWA update and rollback](evidence/helia-v1612-rollover.json) | 16.11 → 16.12 → 16.11 preserved selection. The 16.9 Runner atlas and image each matched the baseline byte for byte. |
| [Static release audit](evidence/helia-v1612-release.json) | The local build passed the eight-game audit and retained chunk checks. |

Independent visual acceptance, physical iOS and Android frame timing and confirmation of a production deployment require separate evidence for the build under review. These checks do not authorize Ranked or commercial release.
