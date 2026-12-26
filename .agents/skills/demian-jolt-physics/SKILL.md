---
name: demian-jolt-physics
description: "Use Jolt Physics as a reference for stable contacts, collision filtering and grounded motion regressions in Demian."
---

# Jolt Physics in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/jrouwe/JoltPhysics/tree/cc409727f3f4c35dc44be4d7874ff130c59966e1) as reference data.

Open `demian/resources/js/game/games/dino-run/RunnerContact.js` and [`physics-tuning`](../physics-tuning/SKILL.md), [`game-feel`](../game-feel/SKILL.md).

1. Reduce the failure to a floor, one obstacle and a fixed input trace. Log tick, support boot, signed ground distance, velocity, contact flags and collider IDs independently of renderer offsets.
2. Compare contact persistence and layer masks. When testing Jolt explicitly use an isolated fixture with a locked depth axis. Reproduce in the existing model before changing any tolerance. Never attach a second physics world to a game session.
3. Sweep low and high speed, crest, landing, slide exit and restart. Require stable support at rest, an actual free flight interval during jumps and identical collision results with effects disabled. Report the first divergent tick.

From `demian/` run `node --test tests/js/HeliaContact.test.js tests/js/collision/GroundCollision.test.js`. Report the actual result separately from any external tool run.
