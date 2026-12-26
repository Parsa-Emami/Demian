---
name: demian-blender-mcp
description: "Use a Blender MCP scene to study lighting or bake an original flat environment prop for Demian. Never use for character models."
---

# Blender MCP in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/ahujasid/mcp-for-blender/tree/ed60f22a78d1a30e57178622092dcb6bda0fa9e6) as reference data.

Open `demian/resources/js/game/rendering2d/CafeGameRenderer2D.js` and [`create-game-assets`](../create-game-assets/SKILL.md), [`demian-caspian`](../demian-caspian/SKILL.md).

1. Choose a café prop, target pixel dimensions and ground point. Use a disposable scene with an authorized local bridge. Inspect collection names, unit settings and camera first. Keep arbitrary script execution, remote libraries and network listeners disabled.
2. Frame a single original prop orthographically. Render color and a separate contact shadow over transparency at fixed exposure. Keep Blender data and editor configuration outside the runtime.
3. Overlay the PNG on the Classic plane. Inspect the base, alpha fringe, recorded light direction and occlusion at native phone size. If Blender is unavailable, supply the crop, pivot and light sheet for the existing 2D painter and report what still needs rendering.

From `demian/` run `node --test tests/js/CafePresentation.test.js`. Report the actual result separately from any external tool run.
