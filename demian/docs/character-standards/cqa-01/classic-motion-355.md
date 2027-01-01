# Classic Practice 3.55.0 · Lantern Rooftops

Open the 29-character Practice page, press P and select تمرین صعود. Use arrows or WASD for movement, Shift to walk and Space to jump. On a standard gamepad use the directional pad or left stick, left shoulder to walk and the bottom face button to jump. The on-screen buttons support simultaneous holds. The course restarts locally and never calls ranking or redemption services.

## Reference study

The [JAKL breakdown](https://youtu.be/yJ5iAbx1S-g) informed the pose targets and movement groups. The timed transcript covers foot, hand and hip constraints around 1:16–1:58, authoring variants around 2:36–4:47 and the climbing examples around 6:33–8:12. Playback stalled on the climbing segment. This is an original 2D interpretation based on the transcript and selected visual references. No third-party clip data, art or audio is included.

- [Body mechanics](https://www.instagram.com/reel/DhmKSwXvjBZ/) informed planted support, counter-swing, anticipation and recovery. A support window follows measured world travel and resets on turns, launch or stop.
- [Running leap](https://www.instagram.com/reel/DhdQBgMRlOj/) informed the forward drive, folding trail leg and the transition from landing to a stride.
- [Foot travel](https://www.instagram.com/reel/DhYgEEBK7XS/) informed the distance-based gait phase and stationary stance checks.

The 60 Hz course has ledge catch, alternating lateral grips, drop, pull-up, eight-way wall movement with a blocked patch, directional release, timed gaps, a moving deck, ladder ascent and faster descent, a window sill and the last lantern. Pausing, reduced secondary motion and recovery at the last stable landing are local to the course. Existing maps keep their collision, speed, timing and score contracts. Their changes are visual.

| Game | Environmental change |
| --- | --- |
| Open World | Brass and enamel route in the salon |
| Cafe Rush | Service aisle inlay |
| After Hours | Powered and unpowered circuit traces |
| Dino Run | Approach markers under the running surface |
| Boss Arena | Tower pennants framing the fight |
| Cafe Drift | Harbour pennants framing the terrace |
| Cafe Critters and Coffee Crash | Garden and orchard board treatments |

## Character review

The [technical record](classic-motion-355.json) keeps both original sheet hashes and the previous runtime snapshots. The 3.18.4 approval, 3.23.0 reference, 3.42.0 pair and 3.54 cast registrations are retained. This revision has no new owner approval. The pair uses the same 164 cm reference, pivot, joint targets, timing and movement distances. Material and hair motion can differ. Helia keeps the approved baked runner drawings. The fitted costumes use the revised runner joint curves.

- Helia retains dark wavy hair, own gaze and turned head, pendant, wide trousers and left wrist detail. Silver buckle highlights follow the cloth. Check front, three-quarter, side and rear poses through the first ledge and the win.
- Hannaneh retains the pale face-framing strands, own gaze, dark ribbed roll neck, fitted trousers and boots. Added collar and hem shading stays inside the cloth. Her contact shadow uses her own trim anchor. Check the fast stride seam, landing, slide exit and back view on the ladder.

## Repeatable checks

Run the JS suite, ClassicPairStandard, the character generation gate against the base in the technical record, and the static release audit. With DEMIAN_QA_SITE pointing at the built Practice directory, use tools/qa/check_runner_pose.mjs --ensemble, tools/qa/check_helia_family.mjs and tools/qa/check_roofline.mjs. The last check drives the built route via keyboard at controlled simulation times and verifies the state sequence, finish and reset. For a synchronized review, set DEMIAN_LOOKS=helia,hannaneh and DEMIAN_ROOF_FRAMES to a temporary output folder.

The candidate measured mean lateral ankle span of 0.0468 world units across 96 stance windows, previously 0.1035. This measures a component of foot travel. The Chromium checks used desktop and emulated phone viewports. The Classic 2D, Pixelorama, motion, collision and Caspian reviews covered sheet registration, joint continuity, contact, C++ parity and Canvas rendering. Physical phones, independent Unreal Editor texture playback and production performance remain separate checks. Restore the entire previous playable tree and release metadata together for rollback.
