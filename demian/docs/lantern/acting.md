# Classic character acting · Practice 3.40.0

The [technical revision](../character-standards/cqa-01/classic-prism-acting.json) follows [the 3.39.0 lighting pass](characters.md). The source sheets, Helia 3.18.4 identity, 3.23.0 movement benchmark and Dino Run poses restored in #350 stay intact. The preceding renderer files are preserved under `sources/helia-pre-prism`. Owner review remains pending. The revision grants no production authorization.

## Motion to inspect

- In Open World, After Hours and Café Rush, turn both actors in a circle. The key light should stay on the same side of the screen. The roots of the two highlighted curls stay fixed while their tips follow the current stride and settle when braking.
- In Café Drift, Coffee Crash and Café Critters, watch each portrait return to centre. The blink closes quickly and releases over the original six sampled poses. During movement Helia also uses her existing 120 ms blink window. Jumps skip that automatic blink.
- In Boss Arena, compare a light strike, recovery and hit reaction facing both ways. Both actors narrow their eyes during the strike. The existing win, hurt and loss drawings take precedence.
- In Dino Run, look for a warm highlight on the upper edge and a blue reflection on the opposing edge, strongest near the shoes. Caspian stores 39 completed tiles and one shared work surface per active cache. Reduced motion, Save Data, performance mode and the classic fallback skip this pass.

## Checks

From `demian/`, set `DEMIAN_BROWSER_EXECUTABLE` if needed. The optional preview is a contact sheet of the head layers and sample Caspian frames.

```sh
export DEMIAN_QA_SITE=../playable
node --test tests/js/Classic*.test.js tests/js/Helia*.test.js tests/js/Hannaneh*.test.js tests/js/RunnerEdge.test.js
node tools/qa/check_classic_light.mjs
DEMIAN_ACTING_PREVIEW=/tmp/classic-acting.png node tools/qa/check_prism_acting.mjs
node tools/qa/check_runner_ink.mjs
python3 tests/test_character_generation_gate.py ApprovedHeliaTest
python3 tools/enforce_character_generation.py --base b8bbf3657c40485ec110dbaa9573e174c07c7233
```

The Chromium check renders current source modules against the selected export's sheets. It compares head transforms and body pixels with the previous renderer across 152 world and combat frames. It also checks 600 face overlays against the ten original cuts and tests both light colors inside all 348 Caspian silhouettes. The independent runner check compares 708 Helia exposures. Physical device performance requires separate verification.
