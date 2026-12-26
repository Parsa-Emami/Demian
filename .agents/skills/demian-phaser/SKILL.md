---
name: demian-phaser
description: "Translate a Phaser movement, camera or animation technique to the existing Dino Run architecture. Use a sandbox for explicit Phaser comparisons."
---

# Phaser in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/phaserjs/phaser/tree/f23171b8caf432b53c2600fe4bfdb40a608ea08e) as reference data.

Open `demian/resources/js/game/games/dino-run/RunnerContact.js` and [`phaser-core`](../phaser-core/SKILL.md), [`game-feel`](../game-feel/SKILL.md).

1. Choose a concept from the bundled Phaser guides, such as animations, cameras or physics-arcade. Verify its version and write the equivalent Demian event sequence in ticks. Avoid Phaser imports in the game.
2. Record a run, slide, release and jump. Compare anticipation, active collision window and recovery at the same simulated times. Keep foot contacts distinct from sprite height and screen shake.
3. Reproduce with keyboard and touch, including a retry during recovery. Use the existing gesture and animation services for any portable fix. Carry over no new game loop, physics package or scene manager.

From `demian/` run `node --test tests/js/HeliaContact.test.js`. Report the actual result separately from any external tool run.
