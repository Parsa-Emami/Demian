# Helia · Classic 3.35

This [technical revision](../../cqa-01/classic-performance-335.json) keeps the [3.18.4 identity](../../cqa-01/helia-3.18.4.json), [3.23.0 motion reference](../../cqa-01/helia-3.23.0.json) and [previous painters](../../../../sources/helia-pre-performance-335) available for comparison. Owner review, physical phones and the Unreal viewport remain separate checks.

## Sheet and motion review

The project router, Classic studio, Caspian, Pixelorama and Jolt guides informed the pose review, sprite layout, anchor checks and input timing. The runtime still uses Canvas 2D and the existing fixed simulation. The Rally lighting pass remains behind the same accessibility and effects settings.

| Surface | Evidence and review focus |
| --- | --- |
| Open World, After Hours, Café Rush | The same garment contours and proportions carry from idle through each stride. Check both hands on north and south frames and the planted heel on stop. Chromium covered 144 starts and stops across the three scenes, eight directions, three gaits and two quality settings. |
| Dino Run | Compare the planted right palm, shoulder, trailing left watch, bent knee and toe as the arm releases. The Caspian tests check both run textures and the published motion WebP. The controls share the dusk palette and keep their original input actions. |
| Combat Universe | Classic uses 526 baked cells across both facings. The expanded review includes the directional jump variants. Inspect the grip during reach, the elbow on recovery and the coat on landing. Collision, contact ticks and opponent sheets stay independent. |
| Other games and shell | Keep each game's original camera and avatar placement. Results present score and retry first. Expand the details for individual statistics. User playback is removed. Server verification still requires ranked input evidence. |

## Reproduce

From demian, build the Classic Practice site with the Helia 16.18 preview pack and combat preview enabled. Run `node tools/qa/export_helia_sheets.mjs`. Read atlas.json beside the PNG pages in storage/app/qa/helia-sheets. Use clip order and timing for playback. A cell can appear more than once. The export checks for missing or clipped poses. It is an offline review aid and adds no atlas requests to gameplay.

Run `node tools/qa/check_helia_continuity.mjs`, `node tools/qa/check_runner_pose.mjs --webkit` and `node tools/combat/check_boss_arena.mjs` with the same site. Inspect at normal speed and then step through contact frames. The automated checks cover geometry and playback contracts. Human review still determines how each movement reads.

For a rollback, revert the complete integration including the Caspian hashes, published assets, validation record and playable export together.
