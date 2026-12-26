---
name: demian-comfyui
description: "Prepare a repeatable ComfyUI art workflow for owned Demian 2D source sheets, environment variations and texture candidates."
---

# ComfyUI in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/Comfy-Org/ComfyUI/tree/42fcf290e59d10fc02f0ffeda9a2be8232402b88) as reference data.

Open `demian/docs/character-standards/SHEET-TO-GAME.fa.md` and [`create-game-assets`](../create-game-assets/SKILL.md), [`demian-caspian`](../demian-caspian/SKILL.md).

1. Pin the owned reference and crop. Record the intended change, protected landmarks, direction and native size. For an authorized local graph record workflow, model revision, license, seed, dimensions and sampler. Review third-party nodes before any use. Do not upload source sheets by default.
2. Compare a single candidate against the supplied sheet before expanding directions. Preserve face, body proportions, hand size, left-hand watch where applicable and foot pivot. Use the character’s own art. Keep weights and graph files outside the PWA.
3. Check silhouette, transparent edges and joint continuity at actual game size in both quality modes. Record rejections and the original fallback. A workflow or generated image alone cannot promote a character or establish owner approval.

From `demian/` run `node --test tests/js/HeliaEightWay.test.js tests/js/HeliaMotionContinuity.test.js`. Report the actual result separately from any external tool run.
