# Helia 16.15 · Demian 3.0.0 Practice integration

[Integration source](https://github.com/Parsa-Emami/Demian/commit/d85528df55c942a30a9d01f89b4217e7ebe82f22) · [Sheet](../../../sources/helia-v1615/helia.webp) · [Pack hashes](helia-v1615.json) · [Prior release](helia-v1614.md)

This build joins the 16.15 movement candidate at `d40d86ca` with the deployed 16.14 code at `7d0e20e5`. The character uses the four views on the supplied sheet for the face, bob, shirt and standing poses. Opposite views use reflection, and the two rear diagonals share the back view. Cuffs and trouser folds follow curves across the joints. The rig preserves segment lengths and the direction of knee and elbow bends before projection. Each gait has 32 distinct poses with contacts at 0 and 16. Run and sprint shorten support and lengthen flight. Runner has its own slide recovery and landing clips.

The eight dedicated Arena actions and the additional gestures retain the 16.14 choreography with the 16.15 head. Contact sounds, collision, damage windows and the fixed-step simulation retain main's behavior. The project router, threejs-scene-setup, create-game-assets and game-feel guidance informed the original art pass and its separation from the simulation. Ranked settings and other characters are unchanged.

## Local evidence

The integration commit carries the requested major release intent. The static export produced version 3.0.0 with release ID `ceea9299e9ea5e4d`. Its 1,011 files matched the corresponding playable files. The checked-in snapshot retains earlier compatible chunks. Pages rebuilds the release identifier from the actual merge commit.

| Check | Observed result |
| --- | --- |
| [Animation replay](evidence/helia-v1615-geometry.json) | Seven profiles including review-only desktop, 1,480 transitions, 1,536 direction cases and 2,236 clips. |
| Pixel comparison | All 4,800 decoded gait exposures matched the 16.15 candidate across six eight-way profiles and the two Runner facings. All 16,646 frame keys had one connected silhouette inside the cell and above or on the ground. |
| Playback | All 38 focused JavaScript tests passed, including slide handoffs, both support sounds, Arena strikes and directional jumps. |
| [PWA update and rollback](evidence/helia-v1615-rollover.json) | Chromium retained the selected character across 16.14 → 16.15 → 16.14 and switched both the world and Runner textures. |
| [Static audit](evidence/helia-v1615-audit.json) | All eight games passed. The asset validator covered 698 references and six generations of compatible chunks. |

Local browser runs use software-rendered Chromium 143 with touch emulation. They do not measure physical phone performance or provide independent art approval.

## Reproduction

Use Node 24, PHP CLI, Chromium, the locked npm and Python art dependencies, full first-parent history and the previous compatibility archive. Set `PREVIOUS_SITE` to the 16.14 export. The optional `DEMIAN_HELIA_1613_PACK` can reuse the hash-checked 16.13 motion source.

```sh
export VITE_DEMIAN_COMBAT_PREVIEW=1 DEMIAN_PUBLIC_ORIGIN=https://demiancafe.ir
export DEMIAN_QA_SITE=_site DEMIAN_QA_HELIA_ALL_GAMES=true
export DEMIAN_QA_REPORT_DIR="$PWD/storage/app/qa/helia-1615"
export DEMIAN_HELIA_REVIEW_PACK_DIR="$DEMIAN_QA_REPORT_DIR/pack"
npm run build:static -- --helia-v16-15-preview
python3 tools/check_helia_v1615.py --site _site
node tools/qa/helia_motion.mjs "$DEMIAN_HELIA_REVIEW_PACK_DIR" helia "$DEMIAN_QA_REPORT_DIR/geometry.json" 16.15
npm run test:ci
DEMIAN_QA_HELIA_ASSETS=_site/assets/characters/helia node --test tests/js/HeliaMotionContinuity.test.js tests/js/HeliaEightWay.test.js tests/js/HeliaContact.test.js
python3 tests/test_character_generation_gate.py
python3 tests/test_playable_human_animation.py
npm run test:helia:browser
npm run test:dino-step23:browser -- --helia
DEMIAN_QA_REPORT_DIR="$DEMIAN_QA_REPORT_DIR/arena" node tools/combat/check_boss_arena.mjs
DEMIAN_QA_BASE_SITE="$PREVIOUS_SITE" node tools/check_helia_v16_rollover.mjs helia --world-motion --runner-motion
```
