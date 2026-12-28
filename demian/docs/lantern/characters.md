# Classic character lighting and portraits

The two original source sheets and the five views for each actor stay unchanged. The [technical revision](../character-standards/cqa-01/classic-lantern-light.json) tracks this pass against `fb0b7b7`. Helia 3.18.4 remains the identity reference and 3.23.0 the movement reference. Hannaneh remains available in Practice. The Dino Run movement restored in PR #350 stays in place.

## What to inspect

- In Open World, After Hours and Café Rush, turn each actor through all eight headings. Inspect the amber and cool highlights on the corresponding locks of hair. Compare Helia’s lower trouser folds at both contacts. She should retain her original waist, supporting foot and left watch.
- In Boss Arena, compare the two profile views at rest, through a hit and during recovery. The palette stays attached to the actor. The brightest lock faces the same light after the turn.
- In Dino Run, compare normal play with `#runner=classic`. The live reaction now uses both eyes in the three-quarter slot. The 708 original exposures still use their original poses.
- In Café Drift, stop steering and wait four seconds for a blink. Reverse the steering direction. Both portraits should turn through the front view. In Café Critters and Coffee Crash trigger a clue or a chain, then watch the portrait return to centre. Switching on reduced motion or Save Data should leave only the selected static portrait visible.

## Checks

From `demian/` run the following against the same candidate as the other release checks. Set `DEMIAN_BROWSER_EXECUTABLE` if Chromium is outside Playwright's browser cache.

```sh
export DEMIAN_QA_SITE=../playable
node --test tests/js/ClassicPortrait.test.js tests/js/ClassicRunnerReference.test.js tests/js/HeliaEightWay.test.js tests/js/HannanehClassic.test.js
node tools/qa/check_classic_light.mjs
node tools/qa/check_runner_ink.mjs
node tools/qa/check_runner_pose.mjs
node tools/qa/check_hannaneh_games.mjs
node tools/qa/check_scene_graphics.mjs --software
python3 tools/enforce_character_generation.py --base fb0b7b746e0d86b2bbeb9f0580c1f26d9ef87413
```

The Caspian, Pixelorama and character art guides informed the 2D sheet registration, exposure comparison and alpha checks. The browser test checks 20 combinations of subject, view and light direction. It checks the untransformed sheet at full density. Review moving hair and sleeve contact at game scale separately. Hardware performance, an Unreal Editor capture and owner art review remain open. To roll back, restore the previous source, renderer checks and matching Practice export together.
