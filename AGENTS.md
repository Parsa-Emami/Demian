# Demian development instructions

For every Demian game task, use the project-local skills from https://github.com/gamedev-skills/awesome-gamedev-agent-skills. Start with `.agents/skills/router/SKILL.md`, then read only the skills and references relevant to the feature. This standing project preference covers graphics, animation, controls, actions, cameras, UI, AI, audio, saving, levels, testing and performance.

The 77 upstream skills are installed unchanged in `.agents/skills/`. Their source commit, hashes and Apache-2.0 attribution are recorded in `third_party/game-dev-skills/skills-lock.json`, `LICENSE` and `NOTICE`. Refresh the pinned copy deliberately after reviewing upstream changes. Preserve attribution and unrelated project skills.

The current playable engine uses Canvas 2D, three.js-backed character simulation and collision, and an optional GLB inspector. Check `demian/package-lock.json` for the installed three.js version. Legacy Phaser filenames do not make this a Phaser runtime. Keep the current engine and dependency versions unless a migration is requested; adapt portable skill concepts to this implementation.

Preserve character identities, canonical body proportions, grounded foot pivots and the FBX-derived cafe collision layout. Keep fixed-step physics separate from visual feedback. Use semantic actions for keyboard, touch and standard gamepads. Respect reduced motion and bounded effects and asset budgets. Actions must resolve to shipped artwork or a documented existing animation fallback. Keep retired combat controls removed.

Reuse the application lifecycle, input contexts, settings store, UI layers and static export workflow. Do not change the database, migrations, `.env` or Docker configuration for frontend work. Do not add comments to authored code. Keep vendored files unchanged.

Run relevant JavaScript regressions plus release, UI-layer, skill-integrity and atomic-bundle checks. Validate changed gameplay in desktop and phone browser layouts; report emulated devices and software rendering accurately. Record applied skills and observed results. Commit source and refreshed `playable/` output and provide the Git commit title. Check the GitHub workflow before reporting successful deployment.

## Demian mindset — permanent product and engineering standard

**Demian — More Than a Game. A World Worth Returning To.**

Build a mobile-first café arcade that players genuinely enjoy and choose to revisit. The first five minutes should be welcoming, responsive and memorable. Losing should invite a fair, understandable retry; winning should invite mastery and a new personal best. Build a world with its own identity, personality, characters and community, not another generic browser game. Judge success by player experience, not feature count, lines changed or the mere fact that a build passes.

These requirements apply to every Demian task, including planning, art, gameplay, UI, backend, architecture, infrastructure, tests, documentation, review and release. Read them before making changes and apply the relevant requirements at every acceptance gate. They complement, never replace, the existing project-local skills, technical contracts and release rules above.

### Eight non-negotiable principles

1. **Fun First.** Prefer understandable, responsive, satisfying interactions, meaningful choices, readable feedback and fair challenge. Validate the actual gameplay loop, not just its implementation. Remove unnecessary friction; never sacrifice accessibility or fairness for spectacle.
2. **Character Identity.** Give every character a coherent silhouette, palette, facial identity, proportions, clothing, accessories and personality. Preserve intentional left/right details across directions and states. Consistency means a shared quality standard, not identical designs.
3. **Motion Excellence.** Use the current owner-approved Helia implementation and its documented motion contract as the quality reference. Confirm the exact approved asset/version from repository evidence before changing a character; do not silently substitute an unapproved version. Preserve anatomy, limb continuity, body/head/foot scale, grounded pivots, cadence, direction and transitions across idle, walk, run, sprint, jump, slide and all applicable game actions. Check Open World, Dino Run and every affected mode; avoid frame popping, foot sliding, broken limbs, inconsistent equipment and visual state discontinuities. Do not copy Helia's identity or erase legitimate character-specific motion.
4. **Competitive Experience.** Make controls, difficulty, scoring, rankings and rewards understandable, skill-based and fair. Respect the current asynchronous competition architecture; do not imply live multiplayer or production reward readiness without evidence. Keep ranked results server-authoritative where applicable, protect against replay abuse and client tampering, preserve tenant boundaries and handle failures safely.
5. **Replayability.** Encourage return visits through genuine enjoyment, skill progression, personal records, variety, meaningful feedback and voluntary challenges. Avoid deceptive urgency, coercive retention loops and dark patterns. Respect player choice and healthy session boundaries.
6. **Zero Visual Regression.** Preserve established visual fidelity, character identity, accessibility and performance across affected devices, orientations, states and games. Capture comparable before/after evidence under equivalent conditions when visuals change. Intentional visual changes require a documented rationale, baseline and approval when required by existing rules; absence of evidence is not proof of no regression.
7. **Engineering Excellence.** Prefer simple, maintainable architecture, explicit contracts, separation of concerns and deterministic behavior. Reuse existing systems; protect privacy, authorization, tenant isolation, data integrity and release safety. Respect performance budgets, mobile/PWA constraints, input latency, asset loading and reduced motion. Do not introduce unrelated migrations, dependencies, workarounds or deployment changes.
8. **Uncompromising Quality.** No knowingly broken animations, inconsistent characters, hidden regressions, insecure shortcuts, misleading claims or mediocre experiences passed off as complete. Fix or disclose blockers; a deadline or a green build is not permission to bypass required acceptance.

### Mandatory execution and acceptance protocol
Read the [DCQG change checklist](demian/docs/quality-governance/README.md) at the start of each task. Use its control map and the pull request evidence template to carry scope, acceptance and unresolved risks across agents and reviewers. Preserve the existing review, device, staging and production gates. A passing policy check only proves that the governance files are wired correctly; it does not certify the game.


- **Before implementation:** define the player or operational outcome, affected modes and contracts, applicable principles, relevant skills, approved references, risk and acceptance evidence. Inspect the existing implementation before replacing anything. Keep scope explicit.
- **During implementation:** preserve working behavior outside the agreed scope. Follow existing architecture, asset and security contracts. Keep source and derived artifacts consistent when a change actually affects them.
- **Before commit:** review the exact diff, run applicable checks and record actual results. For gameplay changes, cover relevant input paths, game states, restart/retry, scoring and failure paths. For art/motion changes, compare against the approved reference and capture relevant direction, transition and cross-game evidence. For backend changes, check authorization, isolation, correctness, failure handling and regression tests appropriate to the change.
- **Before merge or release:** check the exact candidate SHA, required CI, review and branch protections, and applicable visual, playtest, device, security and performance acceptance gates. Do not bypass these gates, weaken tests, fabricate evidence or treat missing checks as passing. Do not report emulated devices as physical devices. Preview, CI, artistic acceptance and production readiness are distinct.
- **Final report:** state the player-facing or engineering improvement, checks actually run and results, evidence, remaining risks or blockers, exact commit and PR/merge status. Mark unavailable checks as NOT RUN or NOT VERIFIED with a reason; report N/A only with a scope-based justification. Do not claim fun, visual perfection, zero regression or production readiness without sufficient evidence.
- **Documentation-only scope:** preserve existing runtime and generated playable artifacts when unaffected. Review documentation consistency and diff scope; still respect all configured merge checks. Do not manufacture gameplay test results for a policy-only change.

### Decision rule

When trade-offs arise, prefer player enjoyment, fairness, accessibility, character integrity, security and maintainability over speed of delivery or novelty. Escalate unresolved conflicts with approved technical contracts or acceptance criteria rather than silently overriding them.

Every change should answer: **Does this make Demian a better world to play in and return to, without sacrificing trust or quality?** If the evidence is insufficient, keep the claim and acceptance status honest.

Good enough is not good enough. Lock in.
