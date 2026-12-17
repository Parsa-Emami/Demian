# Helia 16.15 · Practice movement review

[Source](https://github.com/Parsa-Emami/Demian/commit/aef49ae3aa626c26107d94e2e80ebc6c93d0af83) · [Reference sheet](../../../sources/helia-v1615/helia.webp) · [16.13 baseline](helia-v1613.md) · [Pack fingerprints](helia-v1615.json)

The revision starts at `7246d4e7`. Only Helia’s Practice movement and appearance change. The 16.13 controller, speeds, fixed-step physics, collision shapes and combat packs stay in place. The project router, create-game-assets, game-feel and threejs-scene-setup informed the sheet preparation, gait timing and separation between rendering and simulation.

Idle uses the four full-body views. Moving poses use the sheet’s face, bob and shirt with drawn trouser folds, cuffs, shoes and hands. Opposite views use reflection. Both rear diagonals use the back of the head. The atlas palette and pixel size limit small details. Existing non-locomotion actions such as emotes keep their prior art.

## Movement

Each gait has 32 distinct poses in eight world directions and two Runner facings. Foot contacts alternate at poses 0 and 16. Walk keeps a foot down through the half cycle. Run and sprint shorten support to allow a flight phase. The ankle path compensates for forward travel during support. The source rig keeps 21 + 21 unit legs and 15 + 14 unit arms, constrains the direction of each bend and eases the knee near full extension. Sleeves and trousers follow a continuous curve across the joints. Runner also has updated slide, recovery and landing poses.

The rig checks measure source coordinates before projection. Screen-space length changes with foreshortening, rotation and pixel rounding.

## Local verification

Two independent 16.15 generations from the verified 16.13 pack matched byte for byte. All 1,010 files in the static export matched their copies in `playable/`. The snapshot retains earlier compatibility assets.

| Check | Result |
| --- | --- |
| [Animation replay](evidence/helia-v1615-geometry.json) | Seven profiles, 1,480 transitions, 1,536 direction cases and 2,236 clips. Desktop is a review profile. |
| Regression tests | 1,113 JavaScript tests, 32 character generation tests and three playable animation tests passed. A separate run of 32 JavaScript movement tests used the newly generated pack. |
| [Chromium 143](evidence/helia-v1615-browser.json) | The 390×844 touch layout and 1440×900 desktop passed across eight games. An initial desktop pass timed out observing the first Runner landing. The unchanged suite passed on rerun. |
| [Dino Run](evidence/helia-v1615-dino.json) | The standalone Runner checks passed at 320×568, 390×844, 844×390 and 1440×900. |
| [Offline update](evidence/helia-v1615-rollover.json) | 16.13 → 16.15 → 16.13 kept the selection and verified the world and Runner textures on upgrade and rollback. |
| [Static audit](evidence/helia-v1615-release.json) | Local export `bb77ec97a4e7d190` passed for all eight games. Character policy, asset, lazy PWA, UI, motion, skill, build and final checks passed. |

The checks used software rendering and mobile emulation. Physical iOS and Android, independent art review and production deployment remain unverified.

## Reproduction

Use the application directory with Node 24, locked dependencies, the Python art requirements, PHP CLI, Chromium, full first-parent history and the prior compatibility archive. Set `PREVIOUS_SITE` to a 16.13 export. The optional `DEMIAN_HELIA_1613_PACK` accepts a verified baseline to skip rebuilding it.

```sh
export VITE_DEMIAN_COMBAT_PREVIEW=1 DEMIAN_PUBLIC_ORIGIN=https://demiancafe.ir
export DEMIAN_QA_SITE=_site DEMIAN_QA_HELIA_ALL_GAMES=true
export DEMIAN_QA_REPORT_DIR="$PWD/storage/app/qa/helia-1615"
export DEMIAN_QA_SCREENSHOT_DIR="$DEMIAN_QA_REPORT_DIR/screens"
export DEMIAN_HELIA_REVIEW_PACK_DIR="$DEMIAN_QA_REPORT_DIR/pack"
npm run build:static -- --helia-v16-15-preview
python3 tools/check_helia_v1615.py --site _site
node tools/qa/helia_motion.mjs "$DEMIAN_HELIA_REVIEW_PACK_DIR" helia "$DEMIAN_QA_REPORT_DIR/geometry.json" 16.15
npm run test:ci
DEMIAN_QA_HELIA_ASSETS="$DEMIAN_HELIA_REVIEW_PACK_DIR" node --test tests/js/HeliaMotionContinuity.test.js tests/js/HeliaEightWay.test.js
python3 tests/test_character_generation_gate.py
python3 tests/test_playable_human_animation.py
npm run test:helia:browser
npm run test:dino-step23:browser
DEMIAN_QA_BASE_SITE="$PREVIOUS_SITE" node tools/check_helia_v16_rollover.mjs helia --world-motion --runner-motion
```
