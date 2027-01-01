# Helia · Mesh2Motion in Classic 2D

Practice revision against 3.60.0 at 47503012e20043dd32fbf9424865d1f35dffe7fb. See [the asset record](../../cqa-01/helia-mesh2motion.json) and [reproduction notes](../../../../tools/mesh2motion/README.md). The original sheet, prior technical decisions and the sealed compatibility profiles remain available.

## Design

The reference is `sources/helia-v1615/helia.webp`. The new transparent masters in `sources/helia-mesh` were generated with the supplied sheet and the prior turnaround as visual references. Keep the short wavy dark hair with warm edges, brown eyes, pendant, belt, wide black trousers and dark boots. The large hero also shows the watch on the left wrist. Five registered views cover the front, three-quarter, profile, back and rear three-quarter. Mirror for the other directions. The portrait and lobby figure come from the same hero master. The action strip samples the renderer export. It shows the attack at extension and the low part of the slide.

The character uses the same 384 × 800 origin grid as the existing renderer. Register the head, torso, legs and soles independently during the bake. Compare the eye line with the right-facing three-quarter runner and keep the compact transfer head pixel-identical. The runtime file path is a layout identifier. The asset hashes identify this revision.

## Movement

The authoring tool decoded all 250 human animations at the pinned revision. It keeps 38 tracks in the game as 17 samples of 13 joint and height channels per track. No online request or 3D character is required at play time. The mapping in `MeshMotion.js` selects a curve for each existing game action and uses local phase. The renderer limits the change in joint positions and preserves planted feet, hand targets, body anchors and authored holds.

- During walk, run and sprint, align the leading leg before sampling the opposite arm. Close the last interval back to the first sample.
- During jumping and sliding, preserve contact frames and clearance. Stop slide entry at three quarters of the source motion. Let the sustained pose and separate recovery follow the controller.
- For the Lantern route, sample the wall, ladder, ledge hang and mantle at their own progress. Both wrists stay on the authored holds.
- Leave combat windows and steering input under simulation control. Portrait games show reactions in their existing head views. Hannaneh shares the body projection in the world, traversal and combat to keep joint positions aligned. Her own art and separate runner stay in place.

## Reproduce

Run in `demian/` after installing dependencies and fetching the verified authoring cache as described above. Use the project Chromium and ImageMagick 7. Build the Practice site before exporting. The browser export requires a writable directory outside the site.

```sh
node tools/mesh2motion/extract.mjs "$CACHE" --all --check
node tools/heliaMesh/bake.mjs
node --test tools/mesh2motion/curves.test.mjs tests/js/MeshMotion.test.js
npm run build:static -- --helia-v16-18-preview
DEMIAN_QA_SITE=_site node tools/qa/export_helia_sheets.mjs /tmp/helia-export helia
node tools/heliaMesh/sheet.mjs /tmp/helia-export
```

Rebuild the site if the display sheet changes. Follow the [native bake notes](../../../../../engines/Caspian/Reports/cast.md) for the texture HUD. Review changed digests before updating a record. For a rollback restore the baseline source and corresponding playable build together, including their transfer manifest and native textures. The pre-mesh files serve as the comparison inputs for the technical checks.

## Evidence

The Classic 2D review covered motion timing, sprite registration, physics, browser presentation and offline recovery. The export contained 536 clips with 6,604 frame references and 6,508 stored cells across 46 pages. The before and after capture compared 480 Dino Run ticks and 420 world ticks. Action names and character positions matched. The eight-direction travel comparison stayed below a 5.5 px step at the tested size. Chromium exercised the eight games and Lantern in desktop, phone and reduced-data phone layouts. The phone checks were emulated. The native simulation and texture checks do not cover Unreal Editor, physical hardware, battery, thermal or production acceptance. Owner review of the new art is pending.
