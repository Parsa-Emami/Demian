---
name: demian-terrain3d
description: "Study Terrain3D height fields to plan original painted background layers and traversal cues for Demian Open World."
---

# Terrain3D in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/TokisanGames/Terrain3D/tree/ea9067bfcecf8f91d2db0cf96697b4ff7010f5a7) as reference data.

Open `demian/resources/js/game/shared/cafe/CafeGround.js` and [`level-design`](../level-design/SKILL.md), [`procedural-gen`](../procedural-gen/SKILL.md).

1. Sketch the path, spawn, exit and protected obstacles on the café reference grid. Keep the existing walk plane authoritative. For a requested Godot terrain study use only a separate scene and record sample spacing, seed and extent.
2. Sample the skyline at regular intervals. Convert heights to a far silhouette, a midground band and a foreground mask. Flatten the result and maintain a fixed ground pivot. Never derive new playable colliders from the height field.
3. Walk all entrances, turn near blockers and compare foreground occlusion and reduced motion. Report passability differences with coordinates. A painted silhouette can be tested independently of a terrain editor.

From `demian/` run `node --test tests/js/collision/GroundCollision.test.js`. Report the actual result separately from any external tool run.
