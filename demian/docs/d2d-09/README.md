# D2D-09 · Helia and the depth of the café

Watch the counter as Helia steps past the brass machine. The face remains legible while the shoes disappear behind the cabinet. On the gallery floor the shelves and the flowering branches cover different parts of her silhouette.

| Behind the machine | In front of the counter |
| --- | --- |
| ![Only the head clears the machine](counter-behind.webp) | ![Helia in front of the bar](counter-front.webp) |

## What changed

- Dino Run uses Helia 16.9. The 16.18 world sheets retain 16.9 motion. The loader pins the approved atlas bytes for these profiles and checks decoded dimensions and revisions before caching a pair. The release tests verify the image bytes separately. Earlier preview revisions retain their own selection rules. No character art or motion data changed.
- Feet in the interpolated ground plane determine order. Over the last 0.56 world units before a crossing, a smooth curve brings the higher tie priority silhouette forward over the nearer object. At a tie the normal stable painter takes over. Reversing uses the same curve. Zoom, frame time and jumping cannot change its width in the world.
- Each nearby front layer samples the current scene through the overlapping bodies' actual alpha. The operation includes frame blends, rotated poses and transparent gaps. Baked details use the same curve on the clipped restoration pass. Fixed overheads stay overhead. The reveal follows the current crop and fades above the shoes. On higher quality settings the contact shadow softens and weakens as the character rises.
- The compositor shares the existing canvas except where a baked patch still needs it. Three reusable 512 × 512 surfaces bound the total RGBA scratch space to 3 MiB. The [200-position background sweep](depth.json) peaked at 240 KiB and found zero changed positions with a suppressed body. Missing contexts and regions exceeding the limit retain strict ordering. Baked scenery has approximate edges. Runtime rendering does no pixel readback.
- The optional 3D map viewer loads when requested. Its module stays in the saved world pack. The world game module shrank from 218,267 to 58,555 gzip bytes in the two local exports. That comparison excludes shared dependencies and artwork. Closing the map during import cancels the pending open.

Camera systems, game feel, scene setup and performance guidance informed the common projection, stable contacts, bounded canvases and separation of the optional model viewer. Fixed-step simulation, collisions, controls, saved data and engine versions are unchanged.

## Measurements

The [same nine crossings](crossings.json) were rendered at a fixed scene time in Chromium at 1152 × 648. The probe moves the feet from 0.0008 units behind each contact to 0.0008 units ahead and back. A changed pixel has an absolute difference greater than 24 in at least one RGB channel within the five-unit square. These are isolated renderer placements, including points blocked during normal movement.

| Contact | 3.12.0 | 3.13.0 |
| --- | ---: | ---: |
| Entrance table | 1,341 | 164 |
| Counter | 1,509 | 172 |
| Shelves | 1,486 | 191 |
| Basin | 1,515 | 154 |
| Dining | 1,267 | 214 |
| Lamp | 313 | 237 |
| Service | 469 | 29 |
| Post | 29 | 29 |
| Planter | 1,039 | 158 |
| **Total** | **8,968** | **1,348** |

The thresholded count fell by 84.97%. All return samples matched within the threshold. This measures a narrow contact discontinuity. It does not measure overall image quality or frame rate.

| Through the lamp | Under the flowers | Behind the shelves |
| --- | --- | --- |
| ![Lamp occlusion](dining-behind.webp) | ![Overhead flowers](garland-behind.webp) | ![Shelf occlusion](gallery-behind.webp) |

## Verification

The practice export came from `7df38918e8d0ba7e066cae7b3a59c1f424825c9f`, release `7637c1362746233b`. All 1,033 exported files matched their copies in `playable/`. Historical compatibility files remain available.

- The [integrity probe](integrity.json) decoded five world tiers and the dedicated runner. A trailing space preserved valid JSON but caused both the mobile and runner atlas requests to be rejected. Clean requests then loaded again. The same browser session requested the optional inspector once across a close during download and a reopen.
- The crossing probe checked the first pose of all 45 world clips in eight directions, rotating among three zoom levels. All 360 had a visible mask and the expected ground contact, including 24 lifted poses. [Character parity](character-parity.json) covered 34,164 world ticks and 3,354 runner ticks across 26 characters and eight dedicated runner sheets.
- [Depth](depth.json) includes 54 behind, front and return measurements across desktop, portrait, reduced-motion landscape, missing salon artwork and offline legacy scenery. Another 78 measurements cover all 26 characters at the counter. [Separate counter passes](companions.json) check the rabbit, Pishi, an NPC and a collectible.
- All 39 [salon survey](salon.json) records matched the [previous release](../d2d-08/salon.json), including static samples and actor scale. [Spatial parity](spatial-parity.json) matched 321 colliders, 14,672 navigation cells, 88 routes, 176 moves and 22 blockers. [Camera](camera.json) idle drift stayed below 0.001 CSS pixels on all three profiles.
- The [world](open-world-browser.json), [visual](visual.json), [offline](offline.json) and [release](release-audit.json) checks passed. The first combined browser run timed out at the Dino Run start input. An independent rerun of the unchanged [eight-game runtime check](runtime.json) passed on desktop and emulated touch. All eight modes launched from cache and all 11 environment images were present.
- The local run passed 1,209 JavaScript tests, 40 Python tests and 47 release-focused tests, with overlap between suites. The 16.18 reference audit, motion, café presentation, UI layer, project integrity, asset, PWA and atomic bundle checks passed. These measurements use software Chromium and emulated phones. Physical device performance, independent artistic approval and production deployment remain unverified.

## Repeat the browser checks

Serve a preserved 3.12.0 export on port 4376 and the 3.13.0 export on 4375. Run from `demian/` with Playwright available.

```sh
node tools/d2d/check-crossings.mjs --baseline http://127.0.0.1:4376/ --url http://127.0.0.1:4375/ --out /tmp/crossings.json
node tools/d2d/check-depth.mjs --url http://127.0.0.1:4375/ --out /tmp/depth
node tools/d2d/check-spatial-parity.mjs http://127.0.0.1:4376/ http://127.0.0.1:4375/
DEMIAN_QA_HELIA_ASSETS=_site/assets/characters/helia node --test tests/js/HeliaReference.test.js tests/js/open-world/ContactBlend.test.js
```
