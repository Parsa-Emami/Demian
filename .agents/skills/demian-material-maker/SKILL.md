---
name: demian-material-maker
description: "Author tileable Material Maker textures for flat café surfaces and baked Classic lighting in Demian."
---

# Material Maker in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/RodZill4/material-maker/tree/bc8ed144edba4229d50913ad485664b7bc40b6af) as reference data.

Open `demian/resources/js/game/rendering2d/CafeWalkthroughPalette.js` and [`create-game-assets`](../create-game-assets/SKILL.md), [`shader-programming`](../shader-programming/SKILL.md).

1. Choose the surface, palette samples, tile size and density at phone resolution. Define a repeatable seed and a seamless base pattern with sparse wear. Work in a separate material graph or an equivalent procedural swatch.
2. Bake color and optional grayscale masks as flat texture candidates. Avoid dynamic material graphs in the browser. Arrange a 3×3 repeat and check seams, highlight direction and texture scale under the approved café light.
3. Overlay the actual actor silhouette. Reject patterns that hide path edges or feet. Record the graph version, seed, output bytes and reduced-detail fallback. Keep the source graph outside the web export.

From `demian/` run `node --test tests/js/CafePresentation.test.js`. Report the actual result separately from any external tool run.
