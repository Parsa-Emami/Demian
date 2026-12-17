# Helia 16.13 · Practice movement review

[Implementation](https://github.com/Parsa-Emami/Demian/commit/3684ac9b0640043ffe5cef9af04a1ceb5286751f) · [Reference sheet](../../../sources/helia-v1612/helia.webp) · [Baseline](helia-v1612.md) · [Pack fingerprints](helia-v1613.json)

![Eight directions for each gait, a running jump, and Dino Run running and sliding](evidence/helia-v1613-motion.webp)

The top three rows display all 32 poses of each gait in the 88 px runtime atlas. The rows loop at different preview rates for comparison. The lower left follows a fixed-step Open World sprint, jump, input release and landing, sampled at 30 Hz without obstacles. The lower right shows frames from the 96 px Runner atlas. The canvas is a review layout with enlarged sprites.

## Open World

Helia loads the support leg after contact, shifts the hips and counters the leading knee with the opposite arm. Forward pitch and arm flexion increase with speed. Distance drives stride phase. Eight directions share the same contact schedule. Starts, gait changes and stops use the matching support foot. Ground acceleration builds with current speed. A full reversal has its own response rate.

The controller keeps earned horizontal speed at takeoff up to the sprint cap. A standing directional push is bounded by walk speed. Releasing the stick carries momentum through flight. Reverse input has less authority on ascent and gains authority through the apex. A position-based heading follows travel during correction. The sprite loads, extends the rear leg, drives the leading knee, reaches for the floor and compresses on contact. Hard landings bend farther. Moving landings connect to the target gait.

Only Helia’s 16.13 world controller gets this handling. The input mapping, jump force, gravity, collision radius, maximum speeds and café and Arena game rules are unchanged. The updated atlas also supplies movement poses wherever the shared world art is selected. The existing rig and the supplied turnaround sheet are the sources of the new animation.

### Support check

| Gait | Contact interval in the 32-pose cycle | 16.12 RMS | 16.13 RMS |
| --- | --- | ---: | ---: |
| Walk | 0–16 | 0.111 | 0.044 |
| Run | 0–10 | 0.840 | 0.522 |
| Sprint | 0–8 | <0.001 | <0.001 |

The unit is projected ankle displacement in model pixels per sample at a 160 px reference size. The test adds the distance travelled to the ankle position and compensates for body pitch. Two 21 px leg segments keep their lengths throughout. The result estimates side-view support in the source rig. Pixel rounding, collisions, camera projection and uneven terrain require separate visual review.

## Dino Run

All 38 actions in both directions use the revised lossless texture. A shallow contrast curve and a mix with nearby opaque colors in the sheet-derived 16.12 palette separate the jacket, trousers, shoes and highlights. In the decoded texture 685,232 of 685,764 visible pixels changed color. The alpha plane is identical. The two atlas files differ only in art and image revision metadata. The 780 frame exposures, trims, contact indices, pivots, cadence and slide routes remain those shipped with 16.12, whose Runner art revision was 16.9. Obstacle rules and collision code are unchanged.

## Runtime fixes

The first 16.13 export surfaced a shared revision check in the animator. Runner had inherited the world contact deadline. The [clock fix](https://github.com/Parsa-Emami/Demian/commit/9ba2788c7226223da6126b97581141d426be092c) excludes the Runner variant even when an animator is constructed without an explicit side-view flag. The continuity test starts at every run and sprint pose in both facings and verifies the 128 handoffs, including interruption by a jump.

A second issue was reproduced on both the 16.12 and development builds in Chromium 143. A touch release on the duck control was followed by a zero-detail touch click that latched slide again. The [touch fix](https://github.com/Parsa-Emami/Demian/commit/6c4bfead37ed2ab0948e25d8cf39c2b405a74866) leaves duck input to the touch pointer handlers and keeps keyboard and accessibility activation on the click path. The regression test exercises hold, toggle and accessible activation separately.

## Reproduce the checks

Use Node 24, locked npm dependencies, Python 3.12 with `tools/requirements-ci-art.txt`, the previous build compatibility archive and Chromium. Run in `demian` with full first-parent history. Set `PREVIOUS_SITE` to an exported 16.12 site. The Python and standard JavaScript suites also read the checked-in `playable/` snapshot.

```sh
export VITE_DEMIAN_COMBAT_PREVIEW=1
export DEMIAN_PUBLIC_ORIGIN=https://demiancafe.ir
export DEMIAN_QA_SITE=_site
export DEMIAN_QA_REPORT_DIR=storage/app/qa/helia
export DEMIAN_QA_SCREENSHOT_DIR=storage/app/qa/helia/screens
export DEMIAN_HELIA_REVIEW_PACK_DIR=storage/app/qa/helia/pack
npm run build:static -- --helia-v16-13-preview
python3 tools/check_helia_v1613.py --site _site
node tools/qa/helia_motion.mjs "$DEMIAN_HELIA_REVIEW_PACK_DIR" helia "$DEMIAN_QA_REPORT_DIR/geometry.json" 16.13
npm run test:ci
DEMIAN_QA_HELIA_ASSETS=_site/assets/characters/helia node --test tests/js/HeliaMotionContinuity.test.js tests/js/HeliaEightWay.test.js
python3 tests/test_character_generation_gate.py
python3 tests/test_playable_human_animation.py
npm run test:helia:browser
npm run test:dino-step23:browser
DEMIAN_QA_BASE_SITE="$PREVIOUS_SITE" node tools/check_helia_v16_rollover.mjs helia --world-motion --runner-motion
DEMIAN_QA_REPORT_DIR=storage/app/qa/helia/arena node tools/combat/check_boss_arena.mjs
```

The project router, threejs-scene-setup, create-game-assets, game-feel and input-systems guidance informed the separation of simulation, authored poses and touch handling.

## Observed results for Practice 2.26.2

The [source snapshot](https://github.com/Parsa-Emami/Demian/commit/6c4bfead37ed2ab0948e25d8cf39c2b405a74866) produced local release `bcc0c639bba1dc78` from a clean checkout. The exported snapshot also picks up Mojtaba 16.11 from [PR #290](https://github.com/Parsa-Emami/Demian/pull/290). Existing compatibility files are retained in the repository. The seven-profile review pack matched the independent first build byte for byte. Desktop is a review-only profile.

| Check | Observation |
| --- | --- |
| [Seven-profile animator and drawing](evidence/helia-v1613-geometry.json) | 1,480 bridge checks, 1,536 direction cases, 2,236 clip checks and 249,552 canvas draws. |
| [Acceleration](evidence/helia-v1613-acceleration.json) | All 72 cases matched across synthetic 30, 60 and 120 Hz schedules with 60 Hz simulation. |
| [Jump and game checks](evidence/helia-v1613-browser.json) | 33 isolated jump trials on the exported desktop actor. Both the 390×844 emulation and 1440×900 desktop loaded Helia across eight games. |
| [Dino Run](evidence/helia-v1613-dino.json) | Helia selected through the UI at 320×568, 390×844, 844×390 and 1440×900. Slide release, jump, pause, restart and Ultimate replay passed. |
| [PWA rollover](evidence/helia-v1613-rollover.json) | 16.12 → 16.13 → 16.12 retained selection, changed both sprite revisions and restored the original assets on rollback. |
| [Release audit](evidence/helia-v1613-release.json) | The release and source match. The static asset validation checked six generations of compatible chunks. |

[In-game Open World capture](evidence/helia-v1613-world.png) · [Dino Run slide capture](evidence/helia-v1613-slide.png)

The Open World replay holds jump, releases movement after launch and leaves collisions disabled on the isolated actor. All eight headings agreed. At a fixed 60 Hz, each trial landed in 48 ticks and reached 1.269 world units. Horizontal travel was 0 from rest, 2.550 from a full walk, 3.966 from a run at 80% stick and 5.460 from a sprint. Four ticks of reverse input after a sprint launch shortened travel to 4.875 and kept the initial direction.

The local suite passed 1,113 JavaScript tests including nine atomic deployment tests. The exported atlas passed 22 motion continuity checks. Python passed 31 character generation tests and three playable animation tests. Character policy, skill integrity, UI layers, master motion, build bundle, lazy PWA manifest and final validation passed.

[Boss Arena regression](evidence/helia-v1613-arena.json) passed on desktop and a phone-sized viewport rotated from portrait to landscape. The standard Step 23 Dino Run browser scenario also passed all four viewports.

Chromium 143.0.7499.0 used software rendering. The phone layouts use touch emulation. Physical iOS and Android performance, independent art sign-off, integration into main and a new production deployment remain unverified for this candidate.
