---
name: demian-blockbench
description: "Use Blockbench for original environment prop blocking and fixed-view icon studies for the Demian café."
---

# Blockbench in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/JannisX11/blockbench/tree/a9603c8f144de07ef2fad03102fe0ef648ff014e) as reference data.

Open `demian/resources/js/game/rendering2d/PixelRenderQueue.js` and [`create-game-assets`](../create-game-assets/SKILL.md), [`level-design`](../level-design/SKILL.md).

1. Choose one non-character prop such as a lantern. Measure its screen envelope, base line and intended occlusion point. Limit the blockout to a silhouette and a few value groups in an isolated editor file.
2. Export a transparent flat view. Trim with an explicit pivot offset, preserve pixel density and record which edges may overlap the player. Keep editor models and plugins out of the game.
3. Compare the sprite in front of and behind the player at the pivot boundary. Verify that only draw order changes. Preserve existing collision, ground anchors and the same readable outline in the reduced asset variant.

From `demian/` run `node --test tests/js/CafeEnvironmentIntegration.test.js`. Report the actual result separately from any external tool run.
