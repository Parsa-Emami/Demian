# D2D-06 · The magnolia reading salon

Open **Practice → Open World** in character follow mode. Start on the entrance marker and walk north over the magnolia inlay. Look for the lamp and open book on the left and the brass espresso machine on the right. Approach the guardrail from inside the café to see the light fall across the parquet. Press **F** for the room overview or **R** to return to the default framing.

| Entrance in 3.9.0 | The same position in 3.10.0 |
| --- | --- |
| ![Previous entrance with a long runner](before.webp) | ![Parquet, pearl inlay and stained glass](entrance.webp) |

![Reading table, central aisle and espresso counter](library.webp)

## What changed here

This is a sample room. The project level design and camera guidance informed the clear aisle, low foreground and three-quarter furniture anchored to existing ground coordinates. The materials and lighting pass uses cool tiles on the water side, warm wood and window light inside, brass along the edges and contact shadows under the furniture. The same magnolia appears on the rug, inlay and terrace. The upper lounge retains its previous presentation.

- The room uses the existing Canvas 2D camera and the original FBX collision survey. The ground projection, navigation, spawn, controls and character artwork are unchanged. The terrace across the railing is a separate part of the footprint. Its inspection image is a direct placement.
- The floor, edge trim, back bar, window shafts and contact shadows share the existing static cache. The table, counter, railing, planters and hanging foliage enter the same sorted drawing queue as actors. Each silhouette rises from its own ground edge. A nearby obstruction fades over the selected actor. The effect is local to this sample.
- Following the performance guidance, offscreen props are culled. Reduced motion and performance quality suppress moving steam and lamp modulation. A zoom below eight logical pixels per world unit uses the previous low-detail view.
- [Original artwork and encoding details](artwork.json) cover three WebPs totaling 597,660 bytes. Their combined RGBA footprint is 11,362,304 bytes before any browser overhead. These are additional decoded images. The static cache has the same dimensions as before.
- The images load at low priority in Open World and are included in its optional offline pack. Save Data, 2G and 3G skip the new automatic requests. A cached copy can load offline. A missing layer leaves the previous floor and relief together until all three images are available.

## Reproduce the comparison

From the demian directory, run the unit tests. Serve a clean 3.9.0 practice export from main at 98514a75 on port 4355 and the new export on 4356 in separate terminals. Use the same Playwright Chromium binary for both runs. Set DEMIAN_BROWSER_EXECUTABLE if using a local Chromium binary.

```sh
node --test tests/js/open-world/*.test.js
python3 -m http.server 4355 --bind 127.0.0.1 --directory /path/to/3.9.0/playable
python3 -m http.server 4356 --bind 127.0.0.1 --directory _site
```

```sh
node tools/d2d/check-foyer.mjs --url http://127.0.0.1:4355/ --out /tmp/previous --reference
node tools/d2d/check-foyer.mjs --url http://127.0.0.1:4356/ --out /tmp/current --compare /tmp/previous/foyer.json
node tools/d2d/check-camera.mjs --url http://127.0.0.1:4356/ --out /tmp/camera
```

The comparison selects Helia through the menu, pauses simulation, isolates the player, fixes the effects clock and places the camera at four known positions. It hashes a 96 × 64 sample of the static cache at each stop. The images above show the rendered canvas, including the foreground. They were encoded as WebP for review. The [portrait gameplay frame](portrait.webp) includes the interface and nearby characters.

## Verification of 3.10.0

Practice release **c65513ab616d58b6** was exported from **40e50b29**. The [3.9.0 reference](reference-3.9.json) and [new room report](foyer.json) use software-rendered Chromium 158. Each of the twelve paired views preserved the same actor foot position, nominal 90 CSS pixel body height, cache byte count and framing. Each warm repeat hit the static cache. The entrance and library changed in all three viewports. The north lounge samples matched. Blocking all three new WebPs reproduced the previous portrait entrance sample.

| Viewport | Static cache bytes | Foreground checks | Motion |
| --- | ---: | ---: | --- |
| Desktop 1280 × 720 | 5,369,856 | 6 of 6 | Standard |
| Portrait 390 × 844 | 3,822,632 | 6 of 6 | Standard |
| Landscape 844 × 390 | 2,411,808 | 6 of 6 | Reduced |

| Behind the counter | In front of the counter |
| --- | --- |
| ![Counter fades to reveal Helia](behind.webp) | ![Opaque counter behind Helia](front.webp) |

An additional [foreground trace](depth.json) records the order and alpha of image draws on the renderer's back buffer at six placements per viewport. The counter, table and railing drew over Helia with reduced opacity on the far side and before her at full opacity on the near side. The trace uses direct placements on both sides of the barriers. Only selected review frames are stored here.

- [Camera inputs](camera.json) cover follow, overview, zoom, reset, resize and relocation. This test isolates NPC contacts on the test aisle.
- [Spatial comparison](spatial-parity.json) matched 321 colliders, 14,672 grid cells, 88 routes, 176 moves and 22 blocked probes against 3.9.0.
- [Character replay](character-parity.json) covers 26 characters and 34,164 world ticks. The separate runner replay disables obstacles. The D2D baseline comparison found no gameplay or character art differences among the 63 tracked paths.
- [Open World sessions](open-world-browser.json) exercised four viewports, the map, exploration and quick saves. All four disposed with zero loaded chunks, handles and tracked NPCs.
- The [offline run](offline.json) downloaded the game packs, disconnected, reloaded and launched eight games. The test checked the three images in the live renderer while offline. Removing the packs restored the offline fallback. The Open World pack went from 26,959,720 to 27,565,485 bytes. The common core grew by one byte.
- The [release audit](release-audit.json) matched the source SHA and release fingerprint. The source suite passed 1,174 JavaScript and 40 Python tests. The export passed 39 targeted checks. All 1,028 exported files matched the corresponding files under playable. Historical files in that directory were preserved.
- The [runtime checks](runtime.json) started eight games on desktop and again with emulated touch. The separate Helia browser checks covered 390 × 844 and 1440 × 900.

These tests measure the static practice export in Chromium. Hardware frame rates, independent art approval, live score submission and production deployment remain outside this evidence. The remaining rooms and a global occlusion system belong to D2D-07 and D2D-08.
