# D2D-08 · Who stands in front?

Walk alongside the long table in the entrance hall. The four pairs of chairs now pass in front of or behind the player one row at a time. In the gallery, the hanging branches stay overhead while you cross beneath them. Watch the rabbit approach a table from the far side. Its ears can disappear a step before Helia reaches the same spot.

| Behind the brass machine | In front of the counter |
| --- | --- |
| ![The machine covers Helia below her face](counter-behind.webp) | ![Helia passes the brass counter](counter-front.webp) |

## Drawing the room

1. The floor cache holds stationary architecture, baked relief, rugs and pools of light. Save-point markings stay at ground level. Shadows, projected casts and foot rings draw below the bodies. The renderer clips them away from baked solids.
2. Each body uses the same interpolated ground position for drawing and sorting. A jump lifts the sprite and shrinks its shadow while the foot contact retains its ground coordinate. The queue rounds contacts to 1/4096 of a world unit. At a tie the scenery draws first, then finds, companions, other actors and the player. Stable IDs order otherwise equal actors. Separate games retain the default stable layer and depth comparator.
3. The entrance and reading tables use four and two depth bands respectively. They share the original atlas projection. Adjacent bands meet at the same integer pixel. Tall bookcases sort by individual modules. The 23 salon furnishing groups and foyer props keep their source alpha. Hanging garlands have a separate overhead pass.
4. Architecture already painted into the floor uses 52 foreground regions in the complete scene. While art loads, the renderer selects a matching set of FBX footprints and raised panels for the overview, the original relief or the mixed foyer. A small canvas saves the current view immediately before a covered body draws. It restores only the part inside that surface before the next body draws. This preserves nearby lamps, other actors and transparent gaps. In the low-bandwidth view, the baked masks approximate irregular outlines such as leaves.
5. A second reusable canvas isolates the active sprite using the atlas frame, trim, foot pivot, rotation, jump offset, sampling mode and frame blend. Where something nearer covers the player, the reveal is strongest around the face and fades to zero above the shoes. A clear view keeps its original color. The furniture never dims across its width. Labels, dialogue and interface feedback remain readable above the world.
6. Both scratch canvases allocate on demand, with a ceiling of 512 × 512 each. Together they use at most 2 MiB of RGBA pixels before browser overhead. Missing scratch contexts retain the normal draw order without the optional recovery pass. Runtime rendering uses canvas compositing without pixel readback. The browser test reads pixels separately.

The camera, game feel, scene setup and performance guidance informed the shared projection, stable foot anchors, reduced motion, culling and bounded buffers. The physics step, collision grid, save data, character atlases, input and engine versions are unchanged.

| In the lounge | Below a hanging branch | Passing the gallery shelves |
| --- | --- | --- |
| ![Helia behind the lamp and chairs](dining-behind.webp) | ![The player beneath foliage](garland-front.webp) | ![The figure in front of the shelves](gallery-front.webp) |

## Reproduce the checks

Run the following from the application directory with a built practice export. Serve the export over loopback and use another terminal for the browser check. Set `DEMIAN_BROWSER_EXECUTABLE` when using a local Chromium installation.

```sh
node --test tests/js/open-world/*.test.js tests/js/rendering2d/*.test.js
python3 -m http.server 4358 --bind 127.0.0.1 --directory _site
```

```sh
node tools/d2d/check-depth.mjs --url http://127.0.0.1:4358/ --out /tmp/demian-depth
```

## Observations from the practice export

The final export was version `3.12.0`, release `a29a89fbe42ba9a7`, from source `b7b7318e`. All image comparisons use the actual game buffer in software Chromium 158.

- [Depth and masks](depth.json) cover 18 sequences with the character placed behind a prop, in front of it and back again. The 54 observations span desktop, portrait touch, landscape with reduced motion, a partial art download and an offline fallback after startup. At the test thresholds, none showed reveal pixels outside the player or a change to the distant prop. The reveal restored between 159 and 2,983 pixels in the sampled rear views. With the body hidden, 200 desktop positions gave zero background differences in the sampled region. The two buffers peaked at 360,000 RGBA bytes during that sweep.
- The desktop roster test adds 78 placements across 26 characters in detail mode. For each character the test draws the body onto a separate transparent canvas and checks the true silhouette. It found zero changed pixels beyond the silhouette at the test threshold, zero unnecessary reveals in front and repeatable output on returning behind the counter. This catches a sampling mismatch that an earlier height and width check missed.
- [Companions and finds](companions.json) includes eight separate observations across the counter. The rabbit, Pishi, Darya and a test find each changed sides independently of the player.
- The [room survey](salon.json) matches the [3.11.0 reference](../d2d-07/salon.json) in 39 corresponding views for foot position, body size, cache size and a static image sample. [Spatial parity](spatial-parity.json) covers 321 colliders, 14,672 navigation cells, 88 routes, 176 moves and 22 blockers. The [camera](camera.json) drifted less than 0.001 CSS pixels at idle on each of three profiles.
- [Character parity](character-parity.json) covers 26 character sets and eight runner sheets. The [Open World checks](open-world-browser.json), [eight-game runtime](runtime.json), [offline checks](offline.json) and [release audit](release-audit.json) passed. The offline run found all 11 environment images and launched each game from cache.

### Loading measurements

[Two focused runs of the first candidate](loading.json) used 8 Mbps, 80 ms latency and 2× CPU slowdown. Each used fresh contexts with service workers blocked. The launch timer ends at the initial playable environment. Additional decoration can arrive later.

| Measurement | Under 3 seconds | Slowest |
| --- | --- | --- |
| Cold scene | 7 of 8 | 3,016.4 ms |
| Warm scene | 8 of 8 | 566.0 ms |
| Immediate player switch | 10 of 12 | 4,197.2 ms |

The first phone run exceeded the target once on a cold start and when switching to Mojtaba (4,197.2 ms) and Negar (4,005.8 ms). The repeat passed all ten cases. Both runs are retained for source `f6b7c6fe`, before the final change to match the reveal filter to each atlas. Consistent sub-three-second loading and frame rates on physical devices remain unverified.

The checks cover the local practice export. Independent visual review, live scoring and production deployment are outside these measurements.
