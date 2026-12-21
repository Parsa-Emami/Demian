# D2D-07 · From the magnolia hall to the observatory

Choose **Practice → Open World**, follow Helia north from the magnolia inlay and pass the glass pastry case. The long reading desk and open book mark the west side of the hall. Beyond the brass threshold, the view outside changes from a sunlit canal to a blue terrace. A tiled passage leads to the washroom. The moon dial marks the far gallery, which is also visible in the overview.

| Lounge in 3.10.0 | Same camera in 3.11.0 |
| --- | --- |
| ![Previous booths and dining area](before-lounge.webp) | ![Four-place tables, velvet seats and a garden terrace](lounge.webp) |
| ![Previous far gallery](before-gallery.webp) | ![Moon dial beneath the stained glass](gallery.webp) |

## How the layers fit

- The level layout follows the existing FBX survey. Beyond the foyer, 222 interior collider strips form 23 pieces of furniture and 66 groups of walls, posts and trim. No new blocker, door or shortcut was added. The rear gallery is inspected by direct placement. These images do not establish a walkable route through a closed partition.
- The panoramic views move a short distance as the camera tracks the player. A world-space lintel hides the join at the floor threshold. Each view is opaque to keep architectural details distinct. The overview uses one night panorama.
- The static camera cache holds the floor, runners, moon inlays, edge trim, pools of light, window shafts and contact shadows. The room is clipped to the building footprint. Walnut and amber give way to lapis and cool tile along the north passage.
- The furniture and hanging foliage share the character draw queue. Objects sort at the ground contact and nearby cover fades when the player steps behind it. Speech stays in front. This is a local treatment for the café. D2D-08 covers general depth ordering and occlusion.
- The level design, camera, materials, lighting and performance guidance informed the open aisle, pinned foot coordinates, differences in surface color, and separate budgets for the static cache and moving effects. Movement, navigation and character art remain independent of the new rendering code.

![Reading hall and the view through the outer windows](hall.webp)

| Portrait at the counter | Portrait in the corridor | Landscape with reduced motion |
| --- | --- | --- |
| ![The pastry case at the main counter](counter.webp) | ![Blue tile and the passage rug](corridor.webp) | ![Washroom and twin basins](washroom.webp) |

## Loading and cost

The [five WebPs](artwork.json) total 1,097,426 bytes. Their decoded RGBA surfaces would occupy 18,841,920 bytes before browser overhead. The existing preview draws first. The renderer starts at most two optional requests at a time, after a quarter second without foreground sprite work following the first playable frame. A new selection holds the queue again. The five new images follow the three foyer images. Only a complete set promotes the new halls and retires the superseded tile stream. The fallback tiles wait until the optional queue finishes. With an incomplete set, the previous renderer stays available. Automatic requests skip Save Data, 2G and 3G. The optional Open World download includes the art for offline play.

Offscreen furnishings are culled, room textures are drawn within visible vertical bands, and zooming out below eight logical pixels per world unit omits fine lights, garlands and sparks. Reduced motion suppresses parallax and animated steam, glints and light modulation. Performance quality also omits steam, glints and the new shafts of light. At high quality the new particle pass considers at most 18 sparks per draw.

## Reproduce the visual comparison

Serve the original 3.10.0 practice export from main at `f40188fa` and the new practice export on separate ports. From the demian directory, run the following commands with the same Chromium executable for both versions.

```sh
node --test tests/js/open-world/*.test.js tests/js/mobile/Mobile09OfflineManifest.test.js
node tools/d2d/check-salon.mjs --url http://127.0.0.1:4366/ --out /tmp/salon310 --reference
node tools/d2d/check-salon.mjs --url http://127.0.0.1:4367/ --out /tmp/salon311 --compare /tmp/salon310/salon.json
```

The harness selects Helia 16.18 in the menu, pauses the simulation and places her at ten survey points, the far gallery and an overview. The comparisons use an isolated actor and a fixed visual clock. The hashes represent 128 × 96 samples of the cached layer. The review images show the composed canvas. A separate portrait run blocks all five files and checks the counter, lounge and gallery against 3.10.0.

## What the checks showed

The 3.11.0 practice build `b9e3d8e6c437a40e` comes from source `a06615de`. The [reference](reference-3.10.json) and [new capture report](salon.json) recorded the same actor position, foot projection, body size and cache bytes in all 36 paired views. Each repeat reused the static scene. All 36 cached samples changed. Blocking the new art restored byte-identical PNGs for all three portrait fallback checks.

| Chromium 158 viewport | Follow size in CSS pixels | Static cache bytes | Layer checks | Motion |
| --- | ---: | ---: | ---: | --- |
| Desktop 1280 × 720 | 90 | 5,369,856 | 12 of 12 | Standard |
| Portrait 390 × 844 | 90 | 3,822,632 | 12 of 12 | Standard |
| Landscape 844 × 390 | 90 | 2,411,808 | 12 of 12 | Reduced |

| Behind the dining table | In front of the same table |
| --- | --- |
| ![The furniture fades as Helia passes behind it](behind.webp) | ![Helia draws over the front edge](front.webp) |

A separate [canvas trace](depth.json) records image order and opacity with Helia placed on either side of the dining table, reading desk, basin, foyer counter, foyer table and rail. Each tested piece drew over the actor with reduced opacity on the far side and at full opacity before the actor on the near side.

- [Spatial parity](spatial-parity.json) matched 321 colliders, 14,672 navigation cells, 88 routes, 176 moves and 22 blocked probes against 3.10.0. [Camera replay](camera.json) covers follow, zoom, overview, reset, resize and relocation with NPC contacts isolated on the test aisle.
- [Character replay](character-parity.json) covered 26 characters and 34,164 world ticks. The separate runner replay disabled obstacles. No gameplay or character art changed among 63 paths tracked from D2D-04.
- [Open World sessions](open-world-browser.json) exercised exploration, map and quick saves at four sizes. All four released their chunks, handles and tracked NPCs. [Runtime checks](runtime.json) opened eight game modes on desktop and again with emulated touch.
- The [offline run](offline.json) verified all eleven environment images in a disconnected Open World session. It launched all eight modes from cache and checked the fallback after pack removal. The common core went from 25,233,476 to 25,233,608 bytes. The total with Open World rose from 27,565,485 to 28,678,405 bytes.
- The [release audit](release-audit.json) matched the source and bundle fingerprint. The source suite passed 1,185 JavaScript and 40 Python tests. The export passed 39 targeted checks. All 1,032 exported files matched the corresponding playable files. Existing historical assets were retained.

## Loading under network throttling

[Both focused runs](loading.json) used 8 Mbps, 80 ms latency and 2× CPU slowdown in software Chromium. The local run was scoped to Open World, with immediate selections of Mojtaba, Negar and Helia. Startup measures the first playable preview. The optional decoration completes later.

| Measurement | Result |
| --- | --- |
| Cold scene | 7 of 8 under 3 seconds, peak 3,306.8 ms |
| Warm scene | 8 of 8 under 3 seconds, peak 578.3 ms |
| Immediate player switch | 12 of 12 under 3 seconds, peak 2,725.6 ms |

The first desktop cold sample reached 3,306.8 ms. It spent 2,268.3 ms loading the module and 813.8 ms creating the scene. The optional environment queue starts after the first playable frame. A consistent sub-three-second cold start still needs verification on real hardware.

These results cover the software-rendered practice build. They do not measure physical phone frame rates or establish independent visual sign-off, live scoring or production deployment.
