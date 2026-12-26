---
name: demian-threejs
description: "Work on Demian’s existing Three.js inspector, transform comparisons and browser lifecycle while keeping Canvas 2D presentation."
---

# Three.js in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/mrdoob/three.js/tree/2431a09f46f34c560bc8e44b33be0e567723d5b9) as reference data.

Open `demian/resources/js/game/rendering3d/FbxCafeInspector.js` and [`threejs-scene-setup`](../threejs-scene-setup/SKILL.md), [`physics-tuning`](../physics-tuning/SKILL.md).

1. Read the three entry in demian/package-lock.json. Use that version and the existing Vite import. Locate the authoritative world transform and its consumer before editing. A legacy filename does not establish a second engine.
2. Compare the inspector projection with the 2D GroundVector X/Z coordinates and the screen pivot at a fixed tick. Never import Three.js into shared collision or navigation. Adjust the owner of the error. Keep camera interpolation and sprite feedback outside physics.
3. Compare deltas under frame skips, pause/resume and reduced motion. Check disposal and duplicate listeners after retry. Preserve the Classic sprite path, the existing loop and the optional inspector boundary.

From `demian/` run `node --test tests/js/ThreeObjectIds.test.js tests/js/CafeArchitectureBoundary.test.js`. Report the actual result separately from any external tool run.
