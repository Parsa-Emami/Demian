---
name: demian-effekseer
description: "Design or evaluate a bounded Effekseer-style impact, landing dust or boss warning effect for Classic 2D."
---

# Effekseer in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/effekseer/Effekseer/tree/b5700082b49bc5f919610880dafddc90211a9a4e) as reference data.

Open `demian/resources/js/game/rendering2d/PixelSceneEffects.js` and [`game-feel`](../game-feel/SKILL.md), [`performance-optimization`](../performance-optimization/SKILL.md).

1. Identify the gameplay event and its exact tick. Separate warning, contact and fade. Define an unobstructed hit silhouette, maximum lifetime, simultaneous count and a low-motion alternative.
2. If an external editor is available, export an original effect as a transparent sequence with a fixed pivot. Otherwise prototype in the current Canvas pool. Check premultiplied edges over light and dark tiles. Avoid an extra runtime renderer.
3. Trigger repeated hits, pause and retry. Confirm pooled effects expire, warnings remain readable without flashes or sound and no particles survive into the next round. Record peak active count and frame-time changes.

From `demian/` run `node --test tests/js/Phase4Step21Feedback.test.js`. Report the actual result separately from any external tool run.
