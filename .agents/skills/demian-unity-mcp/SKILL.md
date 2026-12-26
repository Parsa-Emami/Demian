---
name: demian-unity-mcp
description: "Compare a Unity MCP 2D editor prototype with the Classic café map in an isolated project. Use only for explicit Unity work."
---

# Unity MCP in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/CoplayDev/unity-mcp/tree/504ac098d1e97062a31e7a8c30707e83c7e7722c) as reference data.

Open `demian/resources/js/game/shared/cafe/CafeReferenceLayout.js` and [`unity-tilemap-2d`](../unity-tilemap-2d/SKILL.md).

1. Record the editor version, active project, units per tile, origin and the intended change. In an already configured local test editor, inspect resources read-only first. Keep real scenes and production endpoints out of scope.
2. Read the bundled Unity MCP resources reference. Compare one flat tile and two blocker rectangles in a disposable scene. Convert editor coordinates back to café ground units, accounting for the inverted screen Y axis.
3. Check corner placement and walkable gaps against the original layout. Return a table of coordinates and discrepancies. Without an editor or a bridge provide the coordinate fixture and mark the editor check pending. Never add a Unity package to the web build.

From `demian/` run `node --test tests/js/CafeEnvironmentContract.test.js`. Report the actual result separately from any external tool run.
