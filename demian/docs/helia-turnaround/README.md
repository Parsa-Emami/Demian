# Helia in eight directions and Dino Run Ultimate

## Character direction

The supplied sheet is byte-identical to [the project source](../../sources/helia-v1615/helia.webp). Front, side, front three-quarter and back views come from its standing row. The [rear three-quarter drawing](../../sources/helia-v1619/rear-quarter.webp) was generated from the same reference for the two missing angles. Each heading uses a single head throughout the stride. Blinking changes the eyelids. Breathing moves the upper body while the shoes stay planted. A watch follows the anatomical left wrist where visible.

The existing 16.18 animation clock, pivot, floor contacts and 16.19 art descriptors remain in use. The world painter uses the matching side frame to resolve foreshortening. It draws the far arm behind the back, follows a continuous curve through each sleeve and trouser leg, and allows cloth and hair to extend beyond the old packed crop. The camera keeps the 3.17 framing. The same painter serves avatars that use the world rig. Boss Arena keeps the dedicated combat pack. Dino Run keeps its approved 16.9 runner. Portrait games retain their existing portraits.

Run `node tools/helia19/turnaround.mjs` with the local art toolchain, @napi-rs/canvas and ImageMagick to rebuild the lossless WebP and pins from the two sources. Run `node tools/helia19/checkTurnaround.mjs` to check connected silhouettes and packed bounds. This checks one logical resolution for disconnected regions larger than five pixels at alpha 110 or greater. It projects the measured bounds into five profiles. Human review still covers posture, likeness, foot sliding, fabric motion and pose transitions.

The extra texture and contour table load asynchronously. The entry sheet remains playable during transfer. Data Saver or an unavailable texture can leave the prior presentation visible. The release includes the new texture in its offline core. The slower-network startup path fetches the four entry resources together with the motion table and lets the player load before optional café decoration.

## Ultimate rules v3

Dino Run opens in Ultimate. The ten waves begin at 0, 10, 25, 45, 75, 110, 155, 220, 320 and 480 seconds. Speed rises from 355 to 730 track units per second. The course mixes 16 original encounters and 16 new chains. A recovery window and a short pause every ninth group allow controls to reset. Each candidate goes through the gameplay collision code at five input offsets. The last hazard must clear the runner before the next group takes control. Best scores and replay inputs use a separate v3 rules key. Older data stays stored. Scores remain local.

| Signal | Move |
| --- | --- |
| Green chevrons | Stay upright on the ground through both posts |
| Red shutter | Slide until the trailing edge clears |
| Striped canopy above a hurdle | Tap jump and release early |
| Stacked crates with two arrows | Jump again in the air |
| Falling cup followed by a low gate | Jump, then press down to drop and slide |

## Design references

The animation review compares poses across headings and checks where movement changes, informed by [the GDC motion matching talk](https://www.gdcvault.com/play/1026472/ML-Tutorial-Day-From-Motion). It uses the project’s fixed pose library. [Thomas Vasseur’s Dead Cells breakdown](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-) informed the separation of pose data and final pixel rendering. [Sandfall’s art direction interview](https://www.unrealengine.com/developer-interviews/inside-the-development-journey-of-clair-obscur-expedition-33?lang=en-US) informed the review of visual identity. All runtime artwork comes from Demian or the character reference.
