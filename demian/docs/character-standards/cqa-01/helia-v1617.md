# Helia 16.17 · Demian 3.2.0 Practice

[Source commit](https://github.com/Parsa-Emami/Demian/commit/6259945d0c9d33067697d4ff0348704b3a384f3d) · [Original 16.9](https://github.com/Parsa-Emami/Demian/commit/0ce3daf69fda8d7c407729ff36f2a79fb6a9ca6d) · [Integration seal](helia-v1617.json) · [Rollback](helia-v1616.md)

![The previous Runner, the original 16.9 and the integrated Runner in the same sprint frame, above the eight world headings.](evidence/helia-v1617-review.png)

The owner selected the 16.9 Dino Run movement. The previous renderer regenerated the poses with new limb shapes. Its clip lengths and contacts could agree while the silhouette, forward lean and hand path changed. This build retains the original Runner bytes and uses decoded frame comparison for lateral travel. Release metadata identifies the whole character as 16.17. The Runner loader deliberately expects 16.9.

## What to compare

| View | Reference and acceptance check |
| --- | --- |
| Dino Run and Ultimate | Compare [the old seal](helia-v169.json) with the Runner entry in [the new one](helia-v1617.json). Both files match commit 0ce3daf6. The atlas Git blob is `5f1be98f186a71e8c8a525f5d7de08118df61ea2` and the WebP blob is `d55270e35ab71c950d3afac0678b151b47f81fa1`. All 38 clips in two facings, 780 exposures, 96 px cells, both contacts, slide entry and all eight ten-frame exits are preserved. |
| Open World, After Hours and Cafe Rush | Compare 32 poses per gait in eight directions. Each profile's 192 lateral poses match the decoded logical frames in its original 16.9 world sheet. The six other headings use the 16.9 costume and head, constrained joints and the measured Runner clearance track. Support changes at 0 and 16. In the new projections both feet leave the ground on samples 10–14 and 26–30 in run and sprint. The gait clock follows travel distance in the world. |
| Boss Arena | The side-view routes reference the same lateral travel poses. The eight dedicated combat clips use the directional head and costume. Guard, recoil, attacks and jumps remain simulation-driven. The rabbit and Moonstep retain their existing visibility and reveal rules. |
| Cafe Drift, Coffee Crash and Cafe Critters | Check the restored 16.9 identity preview and selection persistence. These games present the portrait. |
| Authoring | The [character prompt](../DCS-V16-ULTIMATE-MASTER-PROMPT.md) and [combat prompt](../DCS-V16-C-ULTIMATE-COMBAT-MASTER-PROMPT.md) require the Runner comparison, distinct identity, accessory sockets and effect checks. The missing span from §42.3 through FA-08 in §60.1 was recovered from [010fe8f4](https://github.com/Parsa-Emami/Demian/commit/010fe8f42aac3ab9f2dd35fd64cd512f3c26fb1f). |

## Reproducible checks

The local Practice export has release ID `52454bd3270db3ce`. A later build from the merge commit gets its own release ID. Chromium 156.0.8078.149 ran headless with desktop and emulated mobile viewports. No physical device or GPU benchmark was taken.

- [Animator and geometry](evidence/helia-v1617-geometry.json) covered seven profiles including the review-only desktop sheet, 2,236 clip routes, 1,480 transitions, 1,536 heading cases and 249,552 draw cases. Each world profile also exercised 1,536 changes of gait with immediate takeoff interruption, or 9,216 cases altogether. The logical scale and aspect errors stayed below 1e-8.
- [Browser](evidence/helia-v1617-browser.json) covers all eight modes at 390 × 844 and 1440 × 900. [Dino Run](evidence/helia-v1617-dino.json) covers four widths, input, pause, restart and replay. [Acceleration](evidence/helia-v1617-acceleration.json) records fixed steps grouped at different display schedules.
- [Arena](evidence/helia-v1617-arena.json) includes a keyboard run, touch emulation with reduced motion and directional jumps. Compare [rabbit visible](evidence/helia-v1617-rabbit.jpg), [concealed](evidence/helia-v1617-hidden.jpg) and [revealed](evidence/helia-v1617-return.jpg).
- [PWA update and rollback](evidence/helia-v1617-rollover.json) exercised 16.16 → 16.17 → 16.16 and the companion Runner change 16.16 → 16.9 → 16.16. [Bundle audit](evidence/helia-v1617-bundle.json) binds the export to its source SHA.
- Local checks passed for 1,127 JavaScript tests, 22 exported continuity tests, 32 generation checks and three playable animation tests. Release, motion, UI layers, skill integrity, static assets, selective PWA and atomic bundle validators ran against the project or completed export as appropriate.
- The router, threejs-scene-setup, create-game-assets and game-feel guidance informed camera stability, atlas generation, contacts, phase continuity and keyboard and touch review. Engine and dependency versions stayed fixed.

Run from `demian/` with the locked dependencies and the project's compatibility archive available.

```sh
VITE_DEMIAN_COMBAT_PREVIEW=1 DEMIAN_HELIA_REVIEW_PACK_DIR="$PWD/storage/app/qa/helia-1617-pack" npm run build:static -- --helia-v16-17-preview
python tools/check_helia_v1617.py --site _site
node tools/qa/helia_motion.mjs storage/app/qa/helia-1617-pack helia storage/app/qa/geometry-1617.json 16.17
DEMIAN_QA_HELIA_ASSETS=_site/assets/characters/helia node --test tests/js/HeliaMotionContinuity.test.js
DEMIAN_QA_SITE=_site DEMIAN_QA_HELIA_ALL_GAMES=true npm run test:helia:browser
npm run test:dino-step23:browser -- --helia
DEMIAN_QA_SITE=_site node tools/combat/check_boss_arena.mjs
```

For rollback use the complete 16.16 export from [0ad812ac](https://github.com/Parsa-Emami/Demian/commit/0ad812ac77328d2bb130c662c083d9e8bfce88e6), including its worker and manifest, or rebuild with `--helia-v16-16-preview`. Keep the old 16.6-final-rc1 technical baseline independent. Art sign-off, real Android and iPhone playtesting, measured world-space foot slip and controller-to-display latency are still unverified. Practice only. No ranked activation or scoring changes.
