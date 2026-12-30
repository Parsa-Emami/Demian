# Helia motion in Classic Practice 3.53

The reference remains Helia. The associated JSON names the two native costumes and fourteen sheet registrations. The previous Hannaneh body and renderer are preserved under `sources/hannaneh-pre-motion-353`. A costume change carries no approval or eligibility change.

Open World, Café Rush and After Hours supply the same world poses. A joint fit can change the follow value. Use the input value for head pitch and the fitted pose for wrist, ankle and garment motion. Match Helia's collar, visible sole, north arm order and tuck timing while preserving the actor's own head strip, accessories and clothing. Boss Arena uses the same landmarks with its own attack and recovery frames.

Dino Run uses baked art for Helia. The support tracks in `HeliaRunnerFit.js` store signed horizontal offsets from the center in the reference atlas at twice the 96-unit runner scale. The fitting pass moves the supporting ankle and bends the knee within the existing leg lengths. The side and support exchange are significant. Slide contacts come from Helia's shoulder, elbow and hand samples. Fit only the rendered pose, once. Collision, jump timing and scoring are unchanged.

Café Drift, Coffee Crash and Café Critters present the character through the animated HUD. They keep Helia's steering, cue, blink and idle exposures. Reduced motion and data saving retain the original static portrait behavior.

## Reproduction

With the static site built, run these from the application directory.

```sh
node --test tests/js/ClassicMotionFamily.test.js tests/js/ClassicHeliaLandmarks.test.js tests/js/HeliaRunnerFit.test.js tests/js/CinematicPair.test.js
node tools/qa/check_helia_family.mjs
node tools/qa/check_runner_pose.mjs --ensemble
node tools/cast/check-practice.mjs _site --batch
python tests/test_character_generation_gate.py
```

The browser replay uses repeatable inputs and fixed simulation ticks. It compares head orientation at actual draw calls and animator traces to Helia in the same build. It does not measure frame rate or certify physical devices. The renderer checks require matching motion and preserve costume-specific pixels.
