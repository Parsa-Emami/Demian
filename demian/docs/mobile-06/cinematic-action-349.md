# Practice 3.49.0 camera and interaction checks

All changes use the existing Classic 2D assets, input handlers and fixed simulation. The renderer reads the current interaction, collision result, board state or combat event. It does not award points, resolve collisions or select a different target.

| Game | What to check | Bound |
| --- | --- | --- |
| Open World | Walk left towards the entrance compass, interact, turn away and collect a keepsake. The camera gives the active target some room. Saving sends a ring outwards. A collected item arcs towards the player. | Cinematic Follow only. The bias stays within 0.48 world units. Up to four effects last 0.55 s each. A change of actor, camera mode, teleport or long frame clears the offset. |
| Dino Run | Double jump, touch down, then slide. The floor, avatar, obstacles, platforms, canal and gaps move together. The landing accent stays at the contact point. | Camera travel is at most 4.5% of the viewport height and 26 scaled track units. The extra strip above the viewport stays the same size throughout a jump, preserving the repeat distance of the background. Landing marks expire after 11 or 15 ticks. |
| After Hours | Face a reachable panel and move away. Check the focus marks against the existing prompt. | Only the nearest eligible target receives marks. |
| Café Rush | Walk between the ticket, service and table positions. Check the active marker against the interaction button. | A single marker follows the current nearby spot independently of the order hint. |
| Café Drift | Pass a gate, then clip one. The contact marks match the existing result color. | Six short strokes at the projected gate. |
| Boss Arena | Close in and separate in portrait, then parry. The view moves smoothly through the close-up threshold. Sparks appear at the impact. | The camera blends across 48 arena units. The existing hit event drives at most 15 ticks of sparks. Landscape and reduced motion keep the overview. |
| Coffee Crash | Try a rejected swap, then make a match. Ingredients, special badges and refills fall the actual number of empty rows in each column. | Swap and return take 160 ms each. Refills settle within 208 ms. The grid keeps its focusable buttons and existing input lock. |
| Café Critters | Set food, decor and light in sequence, then invite the guest. The selected object settles without replaying the other object's entrance. | Placement takes 320 ms. The light transition takes 340 ms. Dialogs pause placement. |

Reduced motion suppresses the extra camera movement, particle fans, traveling items and table and tile animations. Station marks stay still. The cinematic passes follow the existing quality gates. The renderer adds no network requests for artwork.

## Reproduce

From `demian/`, set `DEMIAN_QA_SITE` to an exported Practice directory with its assets. Use `DEMIAN_BROWSER_EXECUTABLE` for a custom Chromium binary. Run the existing release checks and the following focused checks.

```sh
node --test tests/js/rendering2d/CinematicAction.test.js tests/js/CaspianRenderer.test.js tests/js/CaspianNocturne.test.js
DEMIAN_QA_ENGINE=chromium node tools/qa/check_action_framing.mjs
node tools/qa/check_runner_pose.mjs
DEMIAN_QA_ENGINE=chromium node tools/qa/check_hannaneh_games.mjs
```

The framing check exercises the entrance save, a 106-tick runner sequence with a clear track, a board refill and a table invitation. It compares player bounds, position, score and state between Helia with Caspian, Hannaneh with the classic renderer and Helia with reduced motion. The renderer check samples projection before drawing. The board check advances locked transitions deterministically. These are functional checks. Use the [device lab](device-lab.md) for sustained frame pacing and temperature.

## Evidence and limits

The camera systems, game feel, technical artist, Demian Effekseer, Jolt Physics, Pixelorama and Game Studios QA guides informed the work. The focused JavaScript run passed 497 checks including the runner, collision, gameplay, rendering and Caspian suites. Skill validation passed. The paired Chromium pose check matched 79 draws over 536 ticks in each of the phone and desktop layouts.

An isolated Chromium preview used the Practice assets from `43fdecea`. At 390 × 844, a fixed 120-tick sequence for each of Open World and Dino Run preserved Helia's movement states and runner frame names against that baseline. Both players matched the baseline runner distance and score at each tick. The largest observed world bias was 0.353 units rounded up. The double jump moved the track by 22.46 logical pixels at its peak.

The browser layouts were emulated. The shared Caspian browser path, the Unreal Editor texture HUD and physical phones require separate evidence. This preview provides no native Editor, hardware refresh, battery or thermal result.

For rollback, restore the preceding complete Practice source and matching exported package together, including its compatibility manifest and retained files.
