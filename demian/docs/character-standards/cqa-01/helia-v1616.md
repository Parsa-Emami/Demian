# Helia 16.16 · Demian 3.1.0 Practice

[Implementation](https://github.com/Parsa-Emami/Demian/commit/d9aa92629e14c7f5fb002502ebbf1d5ccaf704a0) · [Five-view source and rabbit poses](../../../sources/helia-v1616/turnaround.png) · [Asset hashes](helia-v1616.json) · [Character prompt §63.23](../DCS-V16-ULTIMATE-MASTER-PROMPT.md) · [Combat prompt](../DCS-V16-C-ULTIMATE-COMBAT-MASTER-PROMPT.md)

![Identical logical scale in the previous and new eight-way views, gait samples, slide recovery, combat poses and the five poses of the companion](evidence/helia-v1616-review.png)

The first two rows use the same facing, 128 px cell, ground line and idle index in the 16.15 and 16.16 detail atlases. The Runner row uses the separate 96 px cell. The bottom row pairs the eight east-facing Arena clips with the companion strip for inspection. The live renderer positions the rabbit independently.

## Art and animation

The supplied arcade sheet informed the new transparent turnaround. The rig samples the face and shirt, projects articulated arms and legs, and adds the belt, pendant and a watch bound to the anatomical left wrist. The source is concept art. Limb placement and left-right accessory ownership are resolved by the rig. The crown, eye line, dark outfit and 164 cm identity stay with Helia. Wings, cloaks and elemental sockets are authoring options in the two prompts.

The generator starts from the hash-checked 16.13 pack layout, uses 16.14 and 16.15 choreography as inputs and redraws every body pose. Five views supply the eight headings with reflection and an explicit left arm. Both rear diagonals now have distinct projected views. Every walk, run and sprint cycle has 32 distinct decoded poses per direction with contacts at 0 and 16. The pure motion module selects the next support for compatible transitions and maps simulation windows to strike poses. The controller retains movement authority. Runner has its own anticipatory stance, landing handoff and a recovery route from each slide exposure. The shared logical pivot is (0.50, 0.94).

The rabbit routes around café obstacles on the navigation grid. The other modes use a player-relative follower, with a stationary pose for reduced motion. The pet is cosmetic and has no collision, score or attack. A shared path follower also preserves Pishi's existing behavior.

## Moonstep

Choose Helia in the Clockwork Guardian Practice arena. Use C, the touch dodge button or standard gamepad B. When ready, a successful dodge grants 90 ticks of concealment with a 480-tick cooldown measured from activation. The Guardian suspends new targeting. Committed attacks still resolve. Only the original ten dodge ticks protect against damage. An attack, guard, charge, hit or round end breaks concealment. Both sprites and their shadows disappear together. A local marker and the HUD give the player position and remaining time. The replay format binds this rule to Helia and preserves old v1/v2 recordings.

| Before dodge | Concealed | Visible again |
| --- | --- | --- |
| ![Helia and her rabbit](evidence/helia-v1616-rabbit.jpg) | ![Only the owner's locator remains](evidence/helia-v1616-hidden.jpg) | ![Both return and the HUD shows cooldown](evidence/helia-v1616-return.jpg) |

## Evidence from the implementation commit

The [local Practice export](evidence/helia-v1616-bundle.json) carries release ID `18a372c6ca2647c1`. All 1,012 exported files matched their corresponding playable files byte for byte. Older compatible chunks remain available. Pages derives a new release ID from the merge commit.

| Check | Observation |
| --- | --- |
| [Decoded profiles and animator replay](evidence/helia-v1616-geometry.json) | Seven profiles, including review-only desktop. 1,480 transitions, 1,536 direction cases and 2,236 clips. One connected silhouette per stored frame inside the logical cell. The frame bounds check includes the ground line. |
| [Browser playback](evidence/helia-v1616-browser.json) | All eight game routes on Chromium 156.0.8078.79 at 390 × 844 and 1440 × 900. Character selection, eight headings, airborne and slide routes, offline Runner and lite world re-entry passed. |
| [Dino Run](evidence/helia-v1616-dino.json) | Browser checks for touch and keyboard movement, collision, pause, restart and Ultimate replay passed. |
| [Arena](evidence/helia-v1616-arena.json) | Keyboard and emulated touch triggered concealment and return. The broader suite exercised offline reload, cancellation, victory, defeat and three jump directions across 26 roster entries. |
| [Update and recovery](evidence/helia-v1616-rollover.json) | 16.15 → 16.16 → 16.15 preserved selection and changed both world and Runner textures. |
| Automated checks | 1,126 JavaScript tests, 32 generation tests, 3 human-animation tests and 22 continuity tests on the exported assets passed. Release, motion, UI layer, pinned skills, static asset, chunk, deferred PWA and phase 11 checks passed. |

The initial Runner idle exceeded the browser scale tolerance. Its stance and start and stop transitions were adjusted, then the pack was rebuilt. A HUD initialization fault was caught on Arena entry and fixed before the recorded export. The team used the project router, threejs-scene-setup, create-game-assets, game-feel and input-systems guidance with the existing Canvas and fixed-step implementation.

These browser runs used software rendering and emulated touch. Physical Android, iOS Safari, a hardware controller, device frame-time percentiles, input-to-display latency, measured world-space foot drift and independent art review remain unverified. The exact first regression and last independently approved visual build are UNKNOWN. The comparison pins the shipped 16.15 at `de4e508d`, its 16.14 predecessor at `7d0e20e5` and the implementation above. RC1 remains the structural reference. The Practice export grants no ranked or production authorization.

## Reproduce and roll back

Use the repository's Node 24, PHP CLI, locked art dependencies, Chromium, full first-parent history and previous compatibility archive. Run from `demian/`. Set `PREVIOUS_SITE` to an independent copy of the previous release. The optional `DEMIAN_HELIA_1613_PACK` cache is verified before use.

```sh
export VITE_DEMIAN_COMBAT_PREVIEW=1 DEMIAN_PUBLIC_ORIGIN=https://demiancafe.ir
export DEMIAN_QA_SITE=_site DEMIAN_QA_HELIA_ALL_GAMES=true
export DEMIAN_QA_REPORT_DIR="$PWD/storage/app/qa/helia-1616"
export DEMIAN_HELIA_REVIEW_PACK_DIR="$DEMIAN_QA_REPORT_DIR/pack"
npm run build:static -- --helia-v16-16-preview
python3 tools/check_helia_v1616.py --site _site
node tools/qa/helia_motion.mjs "$DEMIAN_HELIA_REVIEW_PACK_DIR" helia "$DEMIAN_QA_REPORT_DIR/geometry.json" 16.16
npm run test:ci
DEMIAN_QA_HELIA_ASSETS=_site/assets/characters/helia node --test tests/js/HeliaMotionContinuity.test.js
python3 tests/test_character_generation_gate.py
python3 tests/test_playable_human_animation.py
npm run test:helia:browser
npm run test:dino-step23:browser -- --helia
DEMIAN_QA_REPORT_DIR="$DEMIAN_QA_REPORT_DIR/arena" node tools/combat/check_boss_arena.mjs
DEMIAN_QA_BASE_SITE="$PREVIOUS_SITE" node tools/check_helia_v16_rollover.mjs helia --world-motion --runner-motion
```

For a complete rollback restore the [previous coherent Practice snapshot](https://github.com/Parsa-Emami/Demian/tree/de4e508d5af8b46e2aec1c4770102604a9ff469c/playable) including its JavaScript, worker and manifests. For an art-only comparison use the retained `--helia-v16-15-preview` exporter and [16.15 hashes](helia-v1615.json). Recheck the offline path in both directions. Keep any unrelated later changes on main.
