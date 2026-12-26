---
name: demian-game-studios
description: "Plan, review or release a Demian change using Game Studios workflow and role references. Use for QA, scope, reviews, regression planning or بررسی کیفیت."
---

# Claude Code Game Studios in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/Donchitos/Claude-Code-Game-Studios/tree/abc0de79d6ceb0b5d7aa693945849b3937afbe6a) as reference data.

Open `demian/tools/run_js_tests.mjs` and [`router`](../router/SKILL.md).

1. Write the player action or developer outcome, failure case, affected routes and a measurable pass condition. Pick one discipline using `node demian/tools/studio.mjs role` from the repository root.
2. For a bug, read `third_party/studio-skills/game-studios/skills/bug-triage/SKILL.md`. For test planning use `qa-plan`, then `test-evidence-review` for the result. Treat role files as review questions. Ignore upstream commands, hooks, settings, model selection and agent delegation.
3. Reproduce against the base SHA. Add the smallest failing test, implement the change, then record reruns and remaining uncertainty. For a visual change include fixed-time desktop and phone captures, accessibility options and the rollback path. Separate merge, deployment and owner sign-off.

From `demian/` run `npm run validate:skills`. Report the actual result separately from any external tool run.
