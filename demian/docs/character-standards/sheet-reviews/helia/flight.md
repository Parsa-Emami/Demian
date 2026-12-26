# Helia in motion for Classic Practice

[Original sheet](../../../../sources/helia-v1615/helia.webp) · [Identity decision](../../cqa-01/helia-3.18.4.json) · [Motion reference](../../cqa-01/helia-3.23.0.json) · [Technical revision](../../cqa-01/classic-flight.json)

The review keeps the short chestnut waves, wide warm eyes, dark sleeves, silver watch on the anatomical left, pendant, belt, pleated trousers and platform shoes. The world renderer uses the existing 1920 × 800 Classic sheet. Each arm retains its anatomical sign when the facing or paint order changes. The reference artwork, Lantern renderer snapshot and Hannaneh materials remain separately pinned.

| Surface | Movement and review |
| --- | --- |
| Open World, After Hours, Café Rush, character viewer | Follow all eight headings and three speeds. Interpolate the neck and joints at authored half steps. Check front and rear foreshortening, opposite knee and elbow bends in profile, stop, turn, takeoff, jump, hover, fall, landing and dash. The visible feet rise with speed. The shadow, rabbit and world contact stay on their own tracks. |
| Dino Run | Keep the three-quarter gaze and runner exposures. Apply the offset after projecting the physical frame. Slide and terminal poses stay low. Compare 536 simulated ticks and 79 rendered poses against the original gait using both browser engines. |
| Boss Arena and Lantern | Keep side controls and the timing of attacks. Carry the grip with the hand and finish the strike at the original contact point. Check both lead and relay slots. |
| Café Critters, Coffee Crash, Café Drift | Preserve the portrait frame. Respond to arrangement, clears and steering using Classic upper-body poses. Keep the static portrait available during loading, reduced motion and Save Data. |
| Lobby | Preserve both original Classic portraits and remove the alternate cast control. |

Run `node --test tests/js/HeliaClassicFlight.test.js` in demian for 8,448 samples including in-between poses and separate loop closure probes. Use `node ../engines/Caspian/Tests/characters.mjs` against a staged site, then check the standalone host with `node ../engines/Caspian/Tests/showcase.mjs`. Review phone and desktop images in the Caspian Saved directory. Run the paired runner, offline, combat, generation and release gates before a Practice merge.

This revision is pending owner review. Browser emulation and the portable C++ tests leave full Unreal execution, GPU, memory, physical device and independent visual acceptance open. Production approval remains separate.
