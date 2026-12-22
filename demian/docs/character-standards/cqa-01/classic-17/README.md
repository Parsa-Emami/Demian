# Helia Classic 17.0 · Demian 3.22.0

This technical review covers the Practice export from [2821c135](https://github.com/Parsa-Emami/Demian/commit/2821c135fe8b271bf108d8e3fe7f6746132e7418), bundle `e9c4c1bf844c8e69`. A deployment rebuild may have a different release ID. [Art record](../helia-classic-17.json) · [Character workflow](../../CLASSIC.md)

The classic viewer and the player use Canvas 2D with high detail by default. Previous 3D viewer preferences migrate to classic. Keep the optional map inspector separate. The playable roster remains Helia only. No competition, authority or reward settings changed.

- The new key art and five views preserve the dark bob, warm skin, pendant, black top, belt and wide trousers. The reverse three-quarter angle is inferred. Opposite directions use paired views. Check the anatomical left watch, wrist size and boot contact in the movement previews.
- Existing pose timing, hit windows and Dino Run 16.9 contacts remain in place. The side runner uses new head detail over the original body. Hair and clothing respond to the gait phase. Input can interrupt breathing immediately. The rabbit and foreground plants keep clear of the player.
- The arena retains its own animation map while following late texture delivery. The browser test requires the live avatar's high-resolution sheet in both online and offline play.
- The prior presentation and original owner decision remain pinned. Use a complete prior export to revert. PWA upgrade, offline runner, corrupt artwork recovery and rollback were exercised with a real service worker on localhost.

## Reproduction and limits

The project-local router, create-game-assets, game-feel and threejs-scene-setup guidance informed the sheet preparation, response timing and separation of simulation from character rendering. Run `npm run test:ci` (1,292 passed), `python3 tests/test_character_generation_gate.py` (47 passed), the generation gate against the base SHA, and the unranked export with `VITE_DEMIAN_COMBAT_PREVIEW=1 npm run build:static -- --helia-v16-18-preview`. Run the Phase 11 bundle audit and `tools/check_helia_release.mjs` on that output. Serve the same directory locally for `tools/helia19/checkAnatomy.mjs` and `tools/qa/check_helia_starlight.mjs`.

The silhouette report measures connected limbs, visibility and crop margins across 4,226 world and 1,574 combat samples. Desktop, phone and Save Data checks used Chromium 158 in software. Device measurements, human art acceptance, online rewards and production authorization are outside this review.

## Delivery build

[41058163](https://github.com/Parsa-Emami/Demian/commit/410581639b0c58fc1f8b112575daf2d7f4267493) contains the same artwork, timings and simulation with one loading change. The earlier capture above records the visual review. On a constrained network, Dino Run now starts loading the café while the player sprite decodes. Only the player is awaited. The scenery can still fail independently. The [delivery audit](delivery/phase11.json) and [update and rollback capture](delivery/upgrade.json) belong to the refreshed Practice bundle `dc532b33ebae0d96`.

With uncompressed transfers capped at 8 Mbps, 80 ms latency and 2× CPU slowdown in emulated Chromium, the first two cold mobile checks showed the environment at 3.147 and 3.240 seconds. The delivery build showed it at 2.645 and 2.699 seconds. Time to play changed from 2.203 and 2.335 seconds to 2.511 and 2.559 seconds. These measurements come from a local simulation.
