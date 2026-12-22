# Demian Dino Run Ultimate

For new or redesigned characters, follow the [approved Helia 3.18.4 reference](../character-standards/cqa-01/helia-3.18.4.json) and the [sheet workflow](../character-standards/SHEET-TO-GAME.fa.md). Keep the separate 16.9 Runner, using the subject’s own proportions and checking joints across slide, jump, landing and recovery.

Ultimate is a local Dino Run mode in the café. Its model advances one 60 Hz simulation tick per fixed update. Rendering interpolates between ticks. Track generation, collision, scoring and playback are independent of screen width, frame rate, graphics quality and character choice.

## Mode contracts

| Mode | Simulation | Records and playback |
| --- | --- | --- |
| Training | Existing beginner profile and lessons | Separate local training scores |
| Weekly | Existing server-issued session, rules and seed | The PHP verifier computes the official score from the existing replay contract |
| Ultimate | `demian-runner-ultimate-v1` with a 32-bit course seed | Separate local personal best and input replay from the results screen |

Ultimate starts from the Dino Run ready panel. On desktop, Space or Up jumps and Down slides or fast-falls. The existing touch controls and gamepad mappings use the same actions. A downward swipe on the canvas also triggers slide or fast fall during Ultimate. The current animation pipeline picks takeoff, jump, fall and landing poses from the character's atlas using the physics state. The second jump uses its own launch-speed ratio for pose selection. Helia and Zohre retain their side-view V16 assets. Existing reduced-motion and audio settings apply to the mode.

## Simulation boundaries

| File | Responsibility |
| --- | --- |
| `RunnerUltimateRules.js` | Version, tick and resource budgets, hitbox dimensions, distance and speed curve |
| `RunnerUltimatePhysics.js` | Buffered and variable-height jumping, coyote time, double jump, fast fall, moving surface contact and swept collision |
| `RunnerUltimateCourse.js` | Seeded encounter selection, motion, safe approach and exit, and a traversal proof using the same physics and collision |
| `RunnerUltimateScore.js` | Distance points plus skill bonuses, capped combo and decay |
| `RunnerUltimateModel.js` | Tick order, active course lifecycle, overlap resolution, scoring events and render snapshots |
| `RunnerUltimateReplay.js` | Bounded, versioned input recording and decoding |
| `RunnerUltimateScenery.js` | Canvas drawing for gaps, lifts and pickups |
| `RunnerTouchGesture.js` | Canvas swipe detection, pointer capture and cancellation |

An encounter must admit a path with the same body and hazard simulation as gameplay for five consecutive starting offsets. Its witness begins and ends on ordinary ground. The spacing separates adjacent proof windows. When a generated layout misses that timing margin, the planner uses a verified overhead pattern. The active course keeps at most two encounters. The eight implemented patterns include a ground obstacle, an overhead obstacle, a gap, a gap with a lift, a cart, a swinging sign, a falling cup and a two-obstacle sequence.

Distance points are the whole number of ten-unit intervals traveled. Coffee beans, close passes, precise dodges and precise lift landings award separate bonuses. A combo scales bonuses to a maximum of eight and expires three seconds after its last award. A hazard can award once, after the player clears its trailing edge. A pickup can be collected once.

## Replay contract

Schema 2 records the rule version, seed, character, tick rate, terminal tick count and ordered input-mask changes. Bit 1 is jump, bit 2 is jump held, bit 4 is slide and bit 8 is fast fall. A replay starts on a jump at tick zero. The spectator run derives the result from those inputs and checks its terminal tick. Watching a replay leaves the personal best alone.

Gameplay changes that affect existing input traces require a new rules version. A ranked rollout also requires a server-owned session for that version and an independently verified scoring implementation before any score can enter weekly rankings or rewards.

## Verification

- `node --test tests/js/dino-run/*.test.js` exercises movement, collisions, pickup and combo scoring, replay rejection, and old runner contracts.
- All 953 JavaScript tests passed. The Ultimate suite checks 100,000 generated encounters and twelve 15-minute simulated runs. It compares replay snapshots and scores and checks active encounter count.
- The Chromium suite passed at 1440 × 900 desktop and 320 × 568, 390 × 844 and 844 × 390 mobile emulation. It exercised classic practice, keyboard, touch, swipe, replay and restart via the built application.
- The Chromium service-worker test recovered from an integrity error and started Ultimate after an offline reload.
- An isolated Node benchmark measured about 0.0013 ms at p95 for simulation over 161,997 sampled ticks. At most two encounters were active.
- `npm run validate:skills`, `npm run validate:final`, `npm run validate:ui-layers`, `npm run validate:build` and `npm run validate:static-assets` check the source and release.
- The implementation applies the project guidance for fixed-step physics, procedural generation, platformers, input, game UI, game feel and performance measurement.

## Release acceptance still required by the roadmap

| Area | Open acceptance |
| --- | --- |
| Character art | Dedicated new action frames and visual sign-off across the roster |
| Ranked Ultimate | Server parity, versioned weekly integration and reward sign-off |
| Extended gameplay | Alternate power-ups, ghost races and missions |
| Release validation | Physical Android and iOS, cross-browser/production performance, staging load and independent quality review |

The implementation uses Demian's own code, character assets and café environment.
