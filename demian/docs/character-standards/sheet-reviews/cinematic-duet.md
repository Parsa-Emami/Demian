# Helia and Hannaneh in Classic Practice 3.42.0

**Technical and implementation visual review passed for both subjects.** Codex reviewed the browser output and motion samples against [Helia’s approved identity](../cqa-01/helia-3.18.4.json), [the 3.23.0 movement standard](../cqa-01/helia-3.23.0.json) and [Hannaneh’s separate sheet](hannaneh/review.json). The [runtime record](../cqa-01/classic-duet.json) pins the two source sheets and the shared components. Earlier revisions still verify against archived originals. This assessment applies to Practice. Independent owner review and production authorization remain separate.

## What changed

The same fixed-step travel, stop, takeoff, gait handoff and approach to landing now drive both actors. Hannaneh reads hundredths of a logical pixel from her own neck anchors and samples her own half steps. The painter applies the mirrored local transform before the ground correction. The high quality cast shadow and rim take their silhouette from the articulated exposure. The viewer indicates heading on its illuminated dial.

I compared full figures, close-ups, profiles, rear views, forward strides, jumps and stops. Helia retains chestnut waves, a pendant, the left watch, wide trousers, platform shoes and her rabbit. Hannaneh retains the pale streaks on her dark bob, high ribbed collar, loose sleeves, narrow trouser legs and laced boots. I checked the cuff and sleeve overlap, knee bends, the support edge under the boots and the head anchor during takeoff. The studio and world use the same poses. The runner follows the same slide curve while each shoe keeps its own contact offset.

The character and Pixelorama review used the existing sheets and a shared joint fit. The Caspian pass used the shared combat atlas and fixed-step parity checks. The scenic pass used the project’s 2D light, occlusion and material conventions. It adds skylight and floor highlights in Open World, window details in Dino Run, circuit trim in After Hours, service lighting in Café Rush, board details in Café Critters and Coffee Crash, terrace lighting in Café Drift and ten distinct court motifs in Boss Arena. Reduced motion, contrast and limited transfer settings retain their fallbacks.

## Reproduce the review

Run in the demian directory with the staged Classic site in _site. Each export checks alpha bounds and includes clip timing, pivots, keys, page hashes and source revision.

~~~sh
node --test tests/js/CinematicDuet.test.js tests/js/CinematicPair.test.js tests/js/combat/CourtLighting.test.js tests/js/rendering2d/ScenicMotion.test.js
node tools/qa/export_helia_sheets.mjs storage/app/qa/helia-sheets helia
node tools/qa/export_helia_sheets.mjs storage/app/qa/hannaneh-sheets hannaneh
node tools/qa/check_stage_finish.mjs
node tools/qa/check_prism_acting.mjs
node ../engines/Caspian/Tests/characters.mjs
~~~

| Check | Observed on the candidate |
| --- | --- |
| Shared studio controls | 155 simulation steps × 8 directions matched, including a change of heading and a moving jump |
| Subject anchors | 768 half steps matched Hannaneh’s own sheet |
| Hannaneh export | 4,226 world, 708 runner and 1,574 combat exposures across 46 pages |
| Lighting | Software WebGL2 and Canvas paths in all eight games, including context loss and recovery |
| Boss Arena | 120 encounters across two leads, ten bosses, three difficulties and two layouts. The four platform routes retain their collision limits |
| Coffee Crash | All 56 cells visible across 17 viewport sizes |

Next measure sustained frame time, memory, input latency, audio interruptions and offline resume on physical Android and iOS devices. On a suitable workstation, run the standalone Unreal Editor comparison separately. The C++ replay and Chromium results do not certify GPU hardware or a native build.
