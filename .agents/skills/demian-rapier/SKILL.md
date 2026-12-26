---
name: demian-rapier
description: "Compare Rapier 2D sweeps, sensor hits and deterministic replay with Demian fixed-step movement."
---

# Rapier in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/dimforge/rapier/tree/475caa3ff4646fd9a796b67d14116256f4962bc7) as reference data.

Open `demian/resources/js/game/shared/collision/CollisionMath.js` and [`physics-tuning`](../physics-tuning/SKILL.md), [`input-systems`](../input-systems/SKILL.md).

1. Build a replay fixture for a thin obstacle, a trigger and an initial overlap. Record units, tick duration, player size and ordering of equal-time contacts. Keep collision and feedback events separate.
2. Compare a swept hit against a stepped baseline in the local model. Use isolated Rapier 2D only for an explicit experiment. Evaluate time of impact, transient crossings and enter/exit order using the same fixed input. Do not add a WASM dependency to Demian.
3. Replay with different render rates and check stable hit order, no duplicate trigger after retry and no pass-through. Report behavior using real tick numbers and retain a regression for the earliest failure.

From `demian/` run `node --test tests/js/collision/CollisionWorld.test.js tests/js/collision/SpatialHash.test.js`. Report the actual result separately from any external tool run.
