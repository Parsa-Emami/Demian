# Helia vertical stride review

The [stride record](../../cqa-01/classic-stride.json) links the [continuity revision](../../cqa-01/classic-continuity.json) to the [archived painter](../../../../sources/helia-pre-stride/HeliaTurnaround.js). The Classic 17.0 turnaround, [supplied sheet](../../../../sources/helia-v1615/helia.webp), [3.18.4 reference](../../cqa-01/helia-3.18.4.json) and [3.23.0 movement standard](../../cqa-01/helia-3.23.0.json) retain their existing decisions. This is a technical revision pending owner review. Physical device and production acceptance remain separate.

## Review at game scale

Use the studio camera, Jolt, Pixelorama, Material Maker and Caspian guides with the [existing eight-direction and game review](continuity.md). Run check_helia_continuity.mjs on the Classic Practice build. Compare the south and north rows of Helia-Continuity.png at 1× and 2×, particularly the first three steps, passing pose and opposite contacts. Watch the pocket edge as the hand emerges, the near cuff over the belt, the left wrist, trouser folds and the outline of the lifted heel. Check the same positions with Save Data and reduced motion. The renderer reuses the supplied sheet and adds no downloaded texture or parallel character layer.

In the 32 authored sprint poses the range of collar height above the support plane fell from 5.1 to 2.3 sheet units going north and from 5.0 to 2.4 going south. HeliaStride.test.js also samples intervening half steps, fixes the distance between hip and collar, checks planted feet and tests hand dimensions independently of forearm projection. Three-quarter poses absorb half of the vertical correction on the way into a turn. Side runs retain their own leg projection. The runner and arena keep independent clocks.

In the Chromium preview, 2,488 frames in each mode held the sole boundary at y=301 on the 320 px canvas. The largest separate region above the alpha threshold occupied four pixels in normal mode and one in reduced mode. The contact check covered 832 views per mode with zero measured gap. These checks detect breaks and ground drift. They do not grade the shape of a bend.

## Follow and reversal

Start at rest, sprint north, reverse south, interrupt a turn, then release on either foot. Look for an uninterrupted cycle through the side row and a stationary frame after stopping. Replay at 30, 60 and 120 Hz, four viewport sizes and three magnifications in CameraController.test.js. At 390 × 844, 1× and 60 Hz the simulated forward space after one second at 7.6 units/s rose from 4.12 to 11.40 CSS pixels. Half a second after stopping the offset from rest fell from 5.23 to 0.13 CSS pixels. The camera follows planar travel and damps its lead separately. It never uses the height of the animated head to aim.

For runtime timing, run check_city_motion.mjs with DEMIAN_CITY_BASELINE pointing to a copy of the previous Practice build. Check the fixed-step simulation separately from browser timing and the paired runner comparison. Retain the (0.50, 0.94) pivot, existing input mapping, map bounds, collision and score logic.
