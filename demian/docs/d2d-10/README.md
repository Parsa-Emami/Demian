# D2D-10 · Eight-way locomotion

The Open World player and NPCs now face their path after collision resolution. A diagonal move into a wall follows the open axis. A blocked actor holds the last heading and stops stepping. A walking turn uses a five-degree margin around each direction boundary and advances at most one sector per 60 Hz simulation tick. Starting from rest can face the new direction immediately.

| Helia walking northwest | Helia sprinting south | Mojtaba on a landscape phone layout |
| --- | --- | --- |
| ![Foyer walk](nw.webp) | ![Gallery sprint](sprint.webp) | ![Reduced motion and virtual stick](mojtaba.webp) |

## Movement and presentation

- The world manager attaches [WorldLocomotion](../../resources/js/game/characters/motion/WorldLocomotion.js) to each sprite animator and carries the same controller through asset swaps. It reads resolved ground displacement. It never writes position, velocity, input, timers, collision or scoring.
- One stride phase advances by distance divided by current stride length, bounded by the atlas frequency limit. The length moves toward the requested stride at 20 world units per second of adjustment. A full Walk to Sprint adjustment takes 150 ms. One-cycle and two-cycle clips use the same fractional stride.
- Near a plant, seven characters use authored bridges, choosing the matching support and reversing the clip for deceleration. A change back to the original gait retraces the current clip. Outside that window, the controller seeks the same phase in the destination loop at a passing pose or within five ticks of a stable request. Characters without bridges use their own phase-matched directional frames. A new action interrupts the transfer.
- Each crossed half stride creates one contact. The controlled character's audio and running dust share that contact. The dust position uses the interpolated crossing and a small alternating lateral offset. This is a ground estimate, without a per-pixel shoe tracker. Reduced motion suppresses the effect. Rest, blocked movement and jumps produce no footfalls.
- All existing art is retained, including the independent east and west frames, fixed body scale, foot pivot at (0.50, 0.94), Helia 16.18 world sheets and 16.9 Runner. Game feel, semantic input and scene setup guidance informed the short turn response, separation from physics, bounded feedback and stable ground projection.

## Measured result

The [browser comparison](locomotion.json) replays Walk → Run → Sprint → Walk → Sprint → Run → Walk in each of eight directions. Each stage lasts 36 fixed ticks. A direction starts at a known point with space for the full route. The test pauses the live loop, feeds the actual world actor normalized input, isolates travel from obstacles and checks rendered silhouettes at ticks 6 and 36 of each stage. The release comparison checks all 56 end positions and simulation states exactly.

| Export and viewport | Moving ticks | Unchanged phase | Backwards | Above 1.55 cycles/s | Peak cycles/tick |
| --- | ---: | ---: | ---: | ---: | ---: |
| 3.13.0 desktop 1280 × 720 | 2,016 | 361 | 48 | 208 | 0.09375 |
| 3.14.0 desktop 1280 × 720 | 2,016 | 0 | 0 | 0 | 0.02284 |
| 3.14.0 portrait 390 × 844 | 2,016 | 0 | 0 | 0 | 0.02284 |
| 3.14.0 landscape 844 × 390, reduced motion | 2,016 | 0 | 0 | 0 | 0.02284 |

The signed phase difference subtracts the nearest whole cycle so a wrap counts as forward progress. A stationary phase can occur while a bridge image changes. These are stride-clock measurements and do not measure display frame rate. Each new profile recorded 68 contacts, all 24 direction and gait combinations and 112 nonempty rendered samples with the correct depth anchor.

## Verification

- [World tests](../../tests/js/open-world/WorldLocomotion.test.js) cover 26 characters, 4,368 ordered turns, 1,248 directed gait changes, 130 tier swaps, 30/60/120 Hz distance sampling, both supports, reversals, wall glide, full obstruction, re-entry, jump, dash, dodge, slide, crawl and wave. The gait comparison checks position and state against the original simulation at each of 52,416 ticks.
- [Virtual stick traces](touch.json) use emulated touch at 390 × 844 for Helia and 844 × 390 for Mojtaba with reduced motion. Both completed eight headings and stopped in the live café with collisions enabled. The desktop samples above use keyboard input in the foyer and an emulated standard gamepad after positioning Helia at the start of the gallery route.
- [Character parity](character-parity.json) exercises the unchanged shared simulation separately from the world presentation, covering 34,164 world ticks and 3,354 Runner ticks. [Dino Run](dino-run-browser.json) passed on four layouts with the 16.9 Runner, including pause, restart and replay.
- [Spatial parity](spatial-parity.json) matches 321 colliders, 14,672 navigation cells, 88 routes, 176 moves and 22 dynamic blockers. [Depth](depth.json) covers 18 sets of behind, front and return measurements plus the 26-character counter pass. The [crossing comparison](crossings.json) uses the original 3.12.0 reference for the D2D-09 improvement threshold. All nine current contact samples also match the [3.13.0 results](../d2d-09/crossings.json) exactly. [Camera](camera.json) idle drift stayed below 0.001 CSS pixels.
- [Open World](open-world-browser.json), [visual checks](visual.json), [all eight modes](runtime.json), [cached play and removal](offline.json) and the [release audit](release-audit.json) passed. Local suites passed 1,217 JavaScript tests, 40 Python tests and 47 release-focused tests with overlap between suites. The 16.18 reference audit, motion, café presentation, UI layer, project integrity, asset, PWA and atomic bundle checks passed.
- The [practice export](integrity.json) was built from `7bcc8b4f69c602389c50b3a70aa2b68849d9d428` with release ID `c89981c6337babd0`. All 1,034 files matched their copies in `playable/` byte for byte. Historical compatibility files remain available. The final verification changes center the test routes inside the world bounds, count signed phase differences and exercise all shipped quality tiers.

## Reproduction

Run from `demian/` with the pinned dependencies. Serve the 3.13.0 and 3.14.0 practice exports on separate loopback ports. Set `DEMIAN_BROWSER_EXECUTABLE` if Chromium is installed outside Playwright.

```sh
node --test tests/js/open-world/WorldLocomotion.test.js
node tools/d2d/check-locomotion.mjs --baseline http://127.0.0.1:4332/ --url http://127.0.0.1:4331/ --out /tmp/locomotion.json
```

All browser results use software Chromium with emulated mobile layouts. Physical Android and iPhone performance, independent artistic acceptance and live ranked submissions remain separate checks.
