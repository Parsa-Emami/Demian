# Helia in motion

This [technical revision](../../cqa-01/classic-continuity.json) preserves the [original sheet](../../../../sources/helia-v1615/helia.webp), the [3.18.4 decision](../../cqa-01/helia-3.18.4.json), [3.23.0 motion reference](../../cqa-01/helia-3.23.0.json) and the [previous painter](../../../../sources/helia-pre-continuity/HeliaTurnaround.js). The new render remains pending owner review. Physical device, Unreal Editor and production acceptance are separate.

## Review the silhouettes

Run `node tools/qa/check_helia_continuity.mjs` in demian after building Classic Practice. Inspect the transparent 320 px cells of Helia-Continuity.png under storage/app/qa/helia-continuity at 1× and 2×. The sheet samples the live renderer with the same pivot (0.50, 0.94) and doesn't add a runtime download. Rows face S, SW, W, NW, N, NE, E and SE. Columns show idle, run start 1–3, walk 8, run 0/8/16, sprint 0/8/16 and sprint stop 5. Use the original game clock for playback. The columns sample poses from different clips.

Check the dark bob, eyes, warm outer edge, pendant, left watch, belt, pocket opening and the sole on the lifted boot. The profile view hides the pendant behind the collar. When the arms leave the pockets, the cuffs and fingers emerge together. One continuous contour encloses each sleeve and trouser leg. Run the HeliaTailoring, WorldLocomotion, CharacterFollowRig and CameraController tests for the joint positions, contact phases, reversals, framing and reduced motion.

The initial Chromium check covered 2,488 samples per mode including half steps, both stops and all eight headings. All sole boundaries were at y=301. At alpha 80, the largest secondary connected region occupied five pixels in normal mode and one in Save Data with reduced motion. The test rejects a second component of 16 pixels or more. This measures gaps and doesn't judge the look of a bend. Confirm the transition at normal speed and in slow motion. Use check_city_contact.mjs for the actual on-screen support and the independent runner sheet.

## Integration

| Surface | Motion and CITY-10 checks |
| --- | --- |
| Open World | Track the ground position through vertical direction changes. Check overlapped café layers, rim light, wet reflection, glow, haze, face colour, cast shadow, boot contact, parallax and reduced effects. |
| After Hours and Café Rush | Check the handheld light, stage and board margins. Preserve the board's fixed interaction targets. |
| Dino Run | Retain the approved Caspian side exposures and slide timing. Verify landings and jumps with check_runner_pose.mjs and check_caspian.mjs. |
| Boss Arena | Rebuild both directions of the Helia texture from Classic Practice with tools/combat/bake_classic.mjs. Verify all 526 frames, grip alignment and combat.sha256. Keep Hannaneh's previous approved bytes. |
| Café Critters, Coffee Crash and Café Drift | Check the animated portrait in the existing lighting. Keep the playfield fixed so the camera never moves controls or puzzle targets. |

Compare identical inputs against the parent build with DEMIAN_CITY_BASELINE and tools/qa/check_city_motion.mjs. Log frame time separately from the fixed-step simulation. See the studio camera, Pixelorama, Jolt, Material Maker and Caspian guides for the corresponding checks.
