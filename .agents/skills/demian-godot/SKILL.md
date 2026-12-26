---
name: demian-godot
description: "Evaluate a Godot 2D mechanic, tool export or input trace against an existing Demian level when a Godot comparison is requested."
---

# Godot in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/godotengine/godot/tree/1d0a6fe97e8e19781f4915dafa6f745f795ce73e) as reference data.

Open `demian/resources/js/game/games/dino-run/RunnerReplay.js` and [`godot-2d-movement`](../godot-2d-movement/SKILL.md), [`godot-gdscript-headless-testing`](../godot-gdscript-headless-testing/SKILL.md).

1. Write a small input trace with tick, action, press and release. Record floor height, player origin, pixel scale and fixed step. Use an isolated test project only when a compatible Godot binary is available.
2. Map the same semantic inputs to a flat scene. Log ground transitions, jump apex, landing tick and slide end. Align axes and units before comparing the two traces.
3. Export plain measurements. Keep the web game authoritative and never add an editor project to the PWA. If the editor is missing, verify replay determinism in Demian and mark the comparison unrun.

From `demian/` run `node --test tests/js/dino-run/CafeRunnerPlatform.test.js`. Report the actual result separately from any external tool run.
