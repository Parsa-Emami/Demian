# Phase 5 / Step 24 — Open World acceptance

## Source of truth

The original 34-step roadmap, page 13, Phase 5 Step 24, requires:
- Free movement inside a large environment.
- Procedurally generated obstacles or items.
- Environmental resource management and dynamic loading.
- Local progress with save points, quick save and fast travel.
- Long-session gameplay tests, memory-leak checks and verification of submitted scores.

The existing game is a faithful FBX-baked café, not a generic randomly generated city. Its fixed layout, static physical obstacles, routes and online checkpoint proofs MUST be preserved.

## Delivered implementation

1. **Free movement:** Retain the existing top-down Canvas2D player, camera follow/overview, keyboard/touch semantic controls, interaction points, map, safe fast travel and checkpoint saves.
2. **Procedural content:** Generate at most one collision-free exploratory item per eligible chunk using an independent 32-bit seeded PRNG. Candidates are checked against the reference café rooms, persistent spawn/save points, static colliders and (when available) the navigation grid and reachable path from the entrance. Chunk handles contain only lightweight data; artwork is drawn with bounded Canvas2D ellipses on visible active chunks and culled offscreen. No new images, shaders or libraries.
3. **Local progress** records finds in loaded chunks while exploring. Reopening the café restores discoveries and travel destinations.
4. **Dynamic loading:** Reuse the 8-handle cap, 2-concurrent-load chunk manager and the existing abort/eviction policy. On game exit, await chunk unload and explicitly release the chunk factory and NPC simulation budget.
5. **Free exploration** has no timed objective, turn submission, competition entry or device ranking.

## Acceptance matrix

| Area | Automated proof | Limitations |
| --- | --- | --- |
| Generation | Seed reproducibility, varied seeds, bounded count, room/path/collider clearance, stable IDs | Review visual taste on real hardware |
| Streaming | 300 sequential position changes, active/dormant culling, cap of 8 loaded and 8 renderer handles, full release on exit | Synthetic travel is not an actual multi-hour hardware soak |
| Local persistence | Saving and restoring discovered item IDs in the current checksummed save envelope; invalid IDs discarded | Checksums prevent accidental corruption, not deliberate forgery; local progress never affects real rewards |
| Save integrity | Activate a save point, use the map, travel, save and return | Same discoveries after reloading |
| Browser | Four viewports, keyboard movement, streaming, travel, camera, collection, map and quick save | Physical phone testing remains separate |
| Operational | Existing SQLite/MySQL PHP replay/API suites, Mobile-11 backup/restore, mobile/PWA, build, UI-layer, performance budgets | Physical FPS/heat/battery and 50 real concurrent clients are separate acceptance gates |

## Commands

```bash
cd demian
npm ci
npm run validate:skills
npm run test:ci
npm run validate:final
npm run validate:ui-layers
npm run build:static
npm run validate:static-assets
npm run validate:build
npx playwright install chromium --only-shell
npm run test:open-world-step24:browser
npm run test:mobile-touch:browser
npm run test:mobile-pwa:browser
npm run benchmark:mobile:ci
```

The new browser report is `docs/phase5-step24/open-world-browser.json`; the 390×844 screenshot is `docs/phase5-step24/open-world-390.png`. Both are CI artifacts and never published as proof of a physical phone.

### Outstanding production acceptance

- Validate movement, map, collection, input, memory and frame pacing over at least 30 minutes on a physical low/mid-range Android and real iOS Safari, including orientation changes, background/resume, low data connection and PWA.
- Confirm exploration works offline, including save, restore and unlocked destinations.
- Perform the 50-concurrent-user load test and independent anti-cheat/red-team review before enabling prizes. See existing production issues #7, #28 and #44. Do not interpret local item collection as monetary or prize-worthy achievement.

## Applied repository skills

`.agents/skills/router/SKILL.md`, `.agents/skills/procedural-gen/SKILL.md`, `.agents/skills/performance-optimization/SKILL.md` and `.agents/skills/save-systems/SKILL.md`.
