# DCU-19 — joystick foundation, Practice engineering

**Source:** `0645313f04f4194de4d93c801084f0b6be19a433`. Portable Practice release `2.18.1`, release ID `53c4c6dda15c1053`. This is the Foundation A engineering slice, not acceptance of the ten-boss objective or the clean-sheet art programme.

## Controls and motion

- Boss Arena mounts its own touch stick onto the shared InputRouter/TouchStick lifecycle. The existing fixed/floating stick, radial deadzone, sensitivity, size, handedness and bounded positioning preferences apply. The side-view arena projects the stick onto its horizontal axis; vertical movement is deliberately not a combat input.
- Eight independent touch buttons supply light, heavy, special, guard/parry, dodge, jump, charge and ultimate. The left or right direction can be combined with a discrete action. Existing keyboard A/D or arrows and gamepad mappings remain available; the gamepad's standard left stick and D-pad are supported.
- An active touch gesture owns the movement axis, including a return to center. Fixed-step input consumes action edges once. Release/cancel/lost capture, focus loss, pause/layout changes, retry and disposal clear contact state. A same-context replay can mount its replacement before the old game exits, and failed switches restore the prior attachment.
- No change to combat rules, collision, damage, scores or replay format: post-deadzone horizontal input is quantized at the existing ±0.35 threshold to V1/V2 left/right flags. No analog speed or vertical gesture is added to recorded commands. Gamepad and touch resolve to the same semantic bits.
- Darya and Arsal retain the independent directional V16-C packs. Practice characters without such packs use their own shipped atlas poses: ready anticipation; wave (arm gesture) for light/counter strikes or dash/run for heavy strikes; stop/ready recovery; dodge/slide sampled by physical ticks; ordinary airborne jump and landing poses with existing combat-event feedback. These are explicit visual fallbacks, **not newly authored attack key poses**. No identity, proportions, pivot, source art or hit windows changed.

Applied project skills: router, threejs-scene-setup (installed three.js 0.185.1, Canvas2D rendering retained), input-systems, physics-tuning, game-feel and game-ui-ux. Shared input and rendering architecture retained. No database, deployment secrets, financial switches or Ranked rules modified.

## Observed validation

| Check | Result |
| --- | --- |
| Targeted joystick/mobile lifecycle tests | 13 passed, including simultaneous input, directional action parity, replay attachment rollback and all 26 Practice roster lite atlases |
| Full local JS suite | 1,071 passed / 1,080 total. Nine cPanel/package/rollback tests could not execute successfully because the local image has no PHP CLI. Not represented as green. |
| Release, UI layers, skill integrity | Passed: 7 base games, 24 base installed characters; 21 layer tokens, 365 UI source files; 77 packages and 207 pinned skill files |
| Practice static build / PWA / bundle | Passed; 618 required runtime references, six retained compatibility generations, 79 retained prior asset paths |
| Chromium 158.0.8127.0 desktop 1440×900 | Passed three-phase victory, pause/retry, gamepad stick+dodge/jump, charge, correct legacy/advanced replay and Open World return |
| Chromium emulation 390×844 / 844×390 | Passed joystick+attack, reversal, dodge, jump, cancellation, defeat, offline reload/charge, reduced motion, 44px minimum action targets |
| All 26 Practice fighters in the actual browser build | Passed: loaded each selected fighter, advanced fixed-step semantic light/dodge/jump, rendered each state; 4+ distinct strike samples each. 2 independent combat atlases, 24 fallbacks. |
| Physical hardware / independent visual review | NOT_TESTED; no physical Android/iOS or reviewer evidence supplied |

Browser evidence: [report](dcu19-joystick/browser-report.json), [portrait](dcu19-joystick/mobile-portrait.jpg), [landscape](dcu19-joystick/mobile-landscape.jpg). [All 26 fighter results](dcu19-joystick/roster-smoke.json) and [reproduction script](dcu19-joystick/roster-smoke.mjs). The roster pass exercised the actual browser-rendered scene via semantic fixed-step inputs; it does not substitute for the separate real pointer and gamepad test. From `demian/`, run `node docs/combat-universe/acceptance/dcu19-joystick/roster-smoke.mjs` against a built Practice release. Software-rendered Chromium is not a physical-device performance measurement. The first browser run caught a replay replacement lifecycle defect; regression test and production code were fixed, then the exact new static build passed the full browser check.

Package budget comparison against the preceding committed Practice export:

| Package | v2.17.0 | v2.18.1 | Delta |
| --- | ---: | ---: | ---: |
| Core offline | 22,728,386 B | 22,729,388 B | +1,002 B |
| Boss Arena optional | 1,431,665 B | 1,435,294 B | +3,629 B |

The Boss Arena pack remains far below the existing 96 MiB offline-pack limit. No new artwork bytes were added. No hardware FPS, memory or cold/warm load claim is made.

## Mandatory gates

| Gate | Status and boundary |
| --- | --- |
| DCU-NEXT-01 | PASS (Practice engineering): shared joystick, keyboard, gamepad, separate actions |
| DCU-NEXT-02 | PASS (automated/emulated): bounded inputs, axis projection, neutral/cancel lifecycle |
| DCU-NEXT-03 | PASS: old and new replay fixtures and same-result replay, unchanged fixed-step command schema |
| DCU-NEXT-04 | BLOCKED: additional clean-sheet owned directional combat artwork and six-profile review |
| DCU-NEXT-05 | BLOCKED: independent natural-motion and support-foot review for new combat art |
| DCU-NEXT-06 | Existing bounded feedback preserved; no new visual quality acceptance |
| DCU-NEXT-07 | IN_PROGRESS: recorded automated/emulated tests and package budgets; physical hardware, measured comparative performance and independent review still pending |

Foundation A is implemented and browser-tested in Practice. Foundation B/C and DCU-17's independent acceptance remain open; DCU-19's full ten-boss production remains blocked by these prerequisites. Do not mark DCU-19 ACCEPTED or activate Ranked from this evidence.
