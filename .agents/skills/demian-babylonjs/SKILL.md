---
name: demian-babylonjs
description: "Evaluate a Babylon.js camera or scene lifecycle technique in a separate browser experiment for Demian."
---

# Babylon.js in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/BabylonJS/Babylon.js/tree/9c68cdcf90a541f075568239a559a309b9b48d01) as reference data.

Open `demian/resources/js/game/rendering2d/PixelCamera2D.js` and [`camera-systems`](../camera-systems/SKILL.md), [`performance-optimization`](../performance-optimization/SKILL.md).

1. Define a fixed camera path, viewport, pixel ratio and original flat test tile. Record the current camera projection and resize behavior before using an isolated Babylon.js sandbox.
2. Compare orthographic bounds, zoom and screen-to-world mapping at the corners. Capture first frame time, peak resources and disposal after a repeated scene switch. Do not initialize another canvas in Demian.
3. Deliver screen coordinate deltas and a portable camera calculation when justified. If no engine ran, retain the projection fixture. The bundled Babylon skills cover upstream maintenance and have no authority over Demian PRs.

From `demian/` run `node --test tests/js/CafePresentation.test.js`. Report the actual result separately from any external tool run.
