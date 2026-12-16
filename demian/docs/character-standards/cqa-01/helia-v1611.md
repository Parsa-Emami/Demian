# Helia 16.11 · Eight-way movement

[Profile and file hashes](helia-v1611.json) · [Previous world pack](helia-v1610.md) · [Dino Run](helia-v169.md)

![Helia walking, running and sprinting in each heading](evidence/helia-v1611-motion.webp)

This comparison shows each 88 px world cell at 2× scale with the three rows synchronized by pose index. The marks below identify contact at frames 0 and 16. In game, actual distance advances the stride. Walking, running and sprinting cover 3.4, 6 and 6.4 world units per cycle.

## How it plays

- **Open World** resolves the direction of travel after collision. Helia can face along a wall while you push into it. On a moving reversal the sprite follows the shorter arc, up to one sector per 60 Hz tick. The action direction follows the current input immediately, even on a simultaneous turn and dash.
- **After Hours and Café Rush** use the same eight headings. The visual direction follows displacement through collisions and slippery turns. Stopping holds the last visible direction. The existing games still own speed, noise, tray balance and score.
- With run held, the stick enters the sprint band above 86% travel and leaves it at 76%. The gap prevents flicker near the boundary. Open World also checks actual speed. Keyboard diagonals retain the existing normalized velocity limit.
- **Boss Arena Practice** keeps its two facings, full-body fallback and separate jump pack. World pose changes apply wherever the arena samples these clips. The simulation still owns contact and recovery ticks.
- **Café Critters, Coffee Crash and Café Drift** show portraits. **Dino Run** retains both original 16.9 files, including the slide and speed handoffs.

## Motion and art

The 32-sample paths in `helia_v1611_motion.py` separate heel strike, weight transfer, toe-off and swing. The support interval shortens from walk to run to sprint. The opposite arm uses a delayed elbow bend. Both leg segments stay 21 authoring pixels long before projection. The pose generator reuses Helia’s original face, hair, costume, palette and body rig. All eight views share the same anatomical phase.

A speed change or stop starts with the currently displayed pose. The approach to the next contact takes at most 100 ms. Ground bridges use 75% of their authored duration. Airborne frames follow vertical velocity. Takeoff, apex, fall and landing clips share their adjoining poses. A hard landing uses deeper compression. Dash follows the same drag curve as its movement. Slide and dodge use separate recovery curves. Four leaning dash poses lead into shared sprint artwork.

The design draws on the relationship between pose and trajectory discussed in [Ubisoft’s motion matching work](https://static-wordpress.ubisoft.com/montreal.ubisoft.com/wp-content/uploads/2020/07/09154101/Learned_Motion_Matching.pdf) and the [Lyra animation documentation](https://dev.epicgames.com/documentation/unreal-engine/animation-in-lyra-sample-game-in-unreal-engine). Demian uses its own deterministic joint curves, fixed-step movement and sprite lookup. No external game assets, animation database or neural model are required.

## Side-view support

The table measures the root-translation-compensated horizontal motion of the support ankle. Values are root mean square displacement per sample in 160 px authoring coordinates. The test uses the same interval for both revisions, the projected hip offset and the world stride. This isolates the joint path. Shoe roll, perspective, collision and texture quantization can still affect visible foot slide.

| Gait | Sample interval | 16.10 | 16.11 |
| --- | --- | ---: | ---: |
| Walk | 0–16 | 0.900 | 0.739 |
| Run | 0–10 | 1.730 | 1.371 |
| Sprint | 0–8 | 1.017 | 0.587 |

## Verification

The project’s router, threejs-scene-setup, input-systems, create-game-assets and game-feel guidance informed fixed-step control, pose review and separation of artwork from simulation. Each world profile has 768 distinct gait samples across 24 routes. The generator checks the six profiles for per-route uniqueness, ground contact, silhouette connectivity, vertical continuity and texture budgets. Desktop is included in review only.

| World profile | Decoded MiB | Budget MiB |
| --- | ---: | ---: |
| Lite | 5.41 | 6 |
| Compact | 6.86 | 8 |
| Runtime | 17.27 | 18 |
| Mobile | 24.05 | 25 |
| Desktop | 22.10 | 24 |
| Detail | 35.80 | 38 |

The [browser run](evidence/helia-v1611-browser.json) used the exported unranked build `e421a603aac5195f` from `a2f5f44f` in software-rendered Chromium 158. Both the emulated touch viewport at 390 × 844 and desktop at 1440 × 900 passed without page errors. The live actor probe moved from east through southeast, south and southwest to west, held sprint through the lower stick band, then dashed north on the input tick.

All 1,105 JavaScript tests, 29 character generation tests, three playable animation tests and 22 exported continuity checks passed locally. The turn matrix covers 168 gait and heading changes. Releasing at each of 96 gait samples settles to idle within 300 ms. The local UI layer, skill integrity, motion, release, asset, retained chunk and atomic bundle checks passed.

Run from `demian` with the locked art dependencies, Node 24 and Chromium.

```sh
python3 tests/test_character_generation_gate.py
node --test tests/js/HeliaEightWay.test.js
VITE_DEMIAN_COMBAT_PREVIEW=1 npm run build:static -- --helia-v16-11-preview
python3 tools/check_helia_v1611.py --site _site
DEMIAN_QA_HELIA_ASSETS=_site/assets/characters/helia node --test tests/js/HeliaMotionContinuity.test.js
VITE_DEMIAN_COMBAT_PREVIEW=1 DEMIAN_QA_SITE=_site npm run test:helia:browser
```

Independent art review and physical device measurements remain open. The release is limited to unranked Practice.
