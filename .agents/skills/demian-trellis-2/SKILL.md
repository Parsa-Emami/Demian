---
name: demian-trellis-2
description: "Use TRELLIS.2 for an optional offline environment-prop study. Keep fighters, characters and runtime artwork in Classic 2D."
---

# TRELLIS.2 in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/microsoft/TRELLIS.2/tree/75fbf0183001ed9876c8dbb35de6b68552ee08bd) as reference data.

Open `demian/resources/js/game/rendering2d/CafeRelief.js` and [`create-game-assets`](../create-game-assets/SKILL.md), [`demian-caspian`](../demian-caspian/SKILL.md).

1. Select one owned inanimate prop. Record its license, target silhouette and base contact. Verify local GPU support and model, renderer and dependency terms separately before using a configured offline pipeline. No character reconstruction.
2. Use a neutral view with a fixed orthographic camera for an optional shape reference. Reject warped bases, missing handles and unreadable silhouettes. Keep any intermediate geometry outside the game.
3. Redraw the accepted silhouette as an original flat layer. Compare occlusion and light at the original scale next to the actor. If inference is unavailable, work from the supplied image directly and identify it as a 2D study.

From `demian/` run `node --test tests/js/open-world/CafeRelief.test.js`. Report the actual result separately from any external tool run.
