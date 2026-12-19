# Helia 16.18 · Demian 3.3.0 Practice

[Source](https://github.com/Parsa-Emami/Demian/commit/304d2dca7743672b075e1858af2c6f216d60eee1) · [Decoded asset hashes](helia-v1618.json) · [Dino Run reference](helia-v169.json) · [Rollback](helia-v1617.md)

## Eight directions, one stride

The 16.17 world exporter inserted lateral 16.9 images into an otherwise projected eight-way set. A turn into east or west could change the silhouette and arm swing even with the phase held steady. In 16.18 each direction projects the same joints for every walk, run and sprint sample. Side views reuse those east and west frames. Dino Run and Ultimate still load the original [16.9 Runner](helia-v169.md). Both its atlas and texture must compare byte for byte.

| Check | Expected result |
| --- | --- |
| Ground contact | Opposite feet land at samples 0 and 16 of 32. Walking retains support. Running and sprinting lift off at 10–14 and 26–30 where resolution permits. |
| Limb chains | At authoring scale the leg segments measure 21 and 21 and the arm segments 15 and 14. Both sides preserve bend direction through the loop seam. The watch stays on the anatomical left wrist. |
| Knee and elbow | Raising the recovering sprint foot 1.15 units at local phase 28 reduces the largest adjacent knee displacement from 8.07 to 7.18 units. Elbow flexion above 84 degrees eases toward 100. |
| Framing | All world poses use one four-unit border around the 160-unit artwork before rasterization. The pivot stays at (0.50, 0.94). The exporter tests median standing height in every heading and quality tier. |
| Gameplay | Keep speeds, simulation ticks, collisions, attack windows, Moonstep and hitboxes unchanged. Recheck direction changes, interrupted transitions, landings and both views of each Arena action. |

The motion references are Motion Twin's [account of the Dead Cells animation workflow](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-) and Epic's [marker synchronization guide](https://dev.epicgames.com/documentation/unreal-engine/animation-sync-groups-in-unreal-engine?lang=en-US). Demian uses its own artwork, contact markers and offline projection code.

## Selection and lobby

The Helia card, selection panel and lobby thumbnail share a cached 344 × 344 portrait from the supplied three-quarter view. The source matches `sources/helia-v1615/helia.webp` with SHA-256 `a0a0055590c81cf24ec3b3faa0eba02c673f1a2fe7079c575f72c28667875a8e`. The standing player uses the current character preview. Switching characters while the portrait loads must preserve the newer selection. The café backdrop and existing player illustrations are local assets. Preserve keyboard navigation, touch targets, reduced motion and the compact landscape layout.

## Reproduction

Run in `demian/` with the locked dependencies and compatibility archive.

```sh
export VITE_DEMIAN_COMBAT_PREVIEW=1
export DEMIAN_PUBLIC_ORIGIN=https://demiancafe.ir
export DEMIAN_HELIA_REVIEW_PACK_DIR="$PWD/storage/app/qa/helia-1618-pack"
npm run build:static -- --helia-v16-18-preview
python tools/check_helia_v1618.py --site _site
node tools/qa/helia_motion.mjs "$DEMIAN_HELIA_REVIEW_PACK_DIR" helia storage/app/qa/geometry-1618.json 16.18
DEMIAN_QA_HELIA_ASSETS=_site/assets/characters/helia node --test tests/js/HeliaMotionContinuity.test.js
DEMIAN_QA_SITE=_site DEMIAN_QA_HELIA_ALL_GAMES=true npm run test:helia:browser
npm run test:dino-step23:browser -- --helia
DEMIAN_QA_SITE=_site node tools/combat/check_boss_arena.mjs
node tools/check_project_identity.mjs
node tools/check_lobby_layout.mjs
node tools/check_phase6_step31_mobile_home.mjs
```

The project router, game-feel, create-game-assets, threejs-scene-setup and game-ui-ux instructions informed contact timing, atlas quality, camera stability and input handling. The technical baseline remains 16.6-final-rc1. Physical Android, iPhone, gamepad and independent art review remain separate from this Practice change. Ranked eligibility is unchanged.

## Local evidence

[Selected player in the lobby](evidence/helia-v1618-lobby.png) · [Helia in the picker](evidence/helia-v1618-selection.png)

| Scope | Observation |
| --- | --- |
| [Animator replay](evidence/helia-v1618-geometry.json) | Seven profiles, 2,236 clip routes, 1,536 direction changes, 1,480 transitions and 249,552 draw cases. |
| [Practice build](evidence/helia-v1618-bundle.json) | The canonical export passed the Phase 11 bundle audit on the source commit. The checked-in launcher also retains older hashed assets for installed clients. |
| [All games](evidence/helia-v1618-browser.json) · [Acceleration](evidence/helia-v1618-acceleration.json) | Helia was selected through the UI at 390 × 844 and 1440 × 900. Both views covered all eight games. |
| Dino Run and Boss Arena | Four Runner profiles and Arena keyboard and touch checks passed on the portable export of the same source. |
| [Installed update](evidence/helia-v1618-rollover.json) | The service worker upgraded 16.17 to 16.18 and restored 16.17 while keeping the selected character and the 16.9 Runner. |
| [Lobby](evidence/helia-v1618-lobby.json) | Tested game launch targets, player changes and the 26-card grid. Project identity checks passed at 15 viewport sizes with software-rendered Chromium 158. |
| Local regression suites | 1,127 JavaScript tests, 33 generation tests, three playable-animation tests and the exported movement suite passed. Build, UI layer, skill integrity, motion, offline asset and PWA validation passed. |
