---
name: demian-recast
description: "Translate Recast and Detour pathfinding ideas to the existing Demian café grid and follower navigation."
---

# Recast Navigation in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/recastnavigation/recastnavigation/tree/9f4ce64458dfae86e1239c525ddc219c4e9e06f1) as reference data.

Open `demian/resources/js/game/shared/navigation/NavigationService.js` and [`game-ai`](../game-ai/SKILL.md), [`level-design`](../level-design/SKILL.md).

1. Capture ground coordinates, blocker IDs, agent radius, start and goal. Mark a narrow doorway, blocked goal, L-shaped corner and disconnected region. Preserve the café obstacle data.
2. Compare grid clearance to the agent radius. Reject shortcuts that cut an occupied corner. If an external navmesh is explicitly requested, project a separate copy onto the same plane and compare waypoints and path length.
3. Verify stable tie-breaking, no-path behavior, invalidation after a blocker change and follower recovery. Report nodes visited and the first unsafe segment. Keep navigation out of the render loop and preserve the existing grid fallback.

From `demian/` run `node --test tests/js/navigation/NavigationGrid.test.js tests/js/hide-and-seek/MapNavigationIntegration.test.js`. Report the actual result separately from any external tool run.
