---
name: demian-godogen
description: "Plan a Godogen HTML prototype or sprite production pass within the existing Demian Canvas game."
---

# Godogen in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/htdt/godogen/tree/07eaa1d11e82dc15bfdee1fcda994ec09cb6d965) as reference data.

Open `demian/resources/js/game/games/dino-run/DinoRunModel.js` and [`prototype-fast`](../prototype-fast/SKILL.md), [`create-game-assets`](../create-game-assets/SKILL.md).

1. Use `third_party/studio-skills/godogen/skills/engine-guide/html.md` for browser considerations. Start with one reproducible input, one fixed-tick result and one capture in the existing game. Keep Vite, session state and the active renderer.
2. For artwork read the asset-gen reference as a brief format. Record subject, owned source, pose, scale, background transparency, frame order and anchor. Prefer a single reviewed frame before a full atlas. Skip upstream setup scripts, uploads, credentials and billing.
3. Run at normal and Save Data settings. Compare pose, input latency, recovery after restart and missing-asset fallback against the base. Keep experimental media separate until reviewed.

From `demian/` run `node --test tests/js/ClassicRunnerReference.test.js`. Report the actual result separately from any external tool run.
