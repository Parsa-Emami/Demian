---
name: demian-pixelorama
description: "Edit and validate Pixelorama sprite sheets, exposure timing, foot locking and directional pixel art for Helia or Hannaneh."
---

# Pixelorama in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/Orama-Interactive/Pixelorama/tree/dbdb94eb7884ef635345c3211bc5bc7e3e9c0e6c) as reference data.

Open `demian/resources/js/game/characters/ClassicFrames.js` and [`create-game-assets`](../create-game-assets/SKILL.md), [`demian-caspian`](../demian-caspian/SKILL.md).

1. Open the subject’s own sheet. Use Classic cell bounds and the approved ground anchor. Pin the reference frame and mark the eye centers, wrist and supporting sole on guide layers. Preserve the Helia 3.18.4 identity and 3.23.0 movement benchmark.
2. Use onion skinning for contact, passing and recovery. Inspect both facings independently, all eight directions, the north/south hands, midpoints, first/last frame and slide release. Keep jump height in gameplay. Avoid mirroring asymmetric artwork.
3. Export a transparent atlas with fixed cell dimensions, explicit row order and exposure durations. Keep the editable master separate. Compare feet and scale at native phone size in normal and Save Data, then run the paired runner pose and generation gates before promotion.

From `demian/` run `node --test tests/js/ClassicRunnerReference.test.js tests/js/HeliaEightWay.test.js tests/js/HannanehClassic.test.js`. Report the actual result separately from any external tool run.
