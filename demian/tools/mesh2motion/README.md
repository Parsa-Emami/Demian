# Mesh2Motion human motion for Demian

Start each movement study in [Explore](https://app.mesh2motion.org/) on the human rig. Check the profile, front and back at contact, passing, lift and recovery. Pick the animation slug in [the pinned human library](https://github.com/Mesh2Motion/mesh2motion-app/tree/d639e788f008256f37dd8f44e8c1b636accf9731/static/assets/human/animations). Use the character’s own reference sheet to draw poses. The model, bones and textures stay out of the playable build.

## Source and reproduction

Mesh2Motion distributes the animations under [CC0 1.0](https://github.com/Mesh2Motion/mesh2motion-app/blob/d639e788f008256f37dd8f44e8c1b636accf9731/LICENSE-CC0.MD). The inventory pins the SHA-256 of each of the 250 human GLBs in that revision and lists the subset used to build the motion table. This is a snapshot of a changing collection. Fetches are opt-in and only occur during authoring. The extractor reads the original animation tracks using the project's locked Three.js and Meshopt decoder. It verifies each digest before loading the file.

From `demian/` with Node 24 and the existing dependencies installed, use a separate cache directory.

```sh
CACHE="$(mktemp -d)"
node tools/mesh2motion/extract.mjs "$CACHE" --download --check
node tools/mesh2motion/extract.mjs "$CACHE" --download --all --check
node tools/mesh2motion/extract.mjs "$CACHE" --all --check
```

The first invocation checks the runtime selection. The second writes all sampled curves to `$CACHE/human-all.json` for comparison. The third repeats that check offline. Omit `--check` to rebuild `resources/js/game/rendering2d/MeshClips.js`. To add a motion from this revision, add its existing slug to `inventory.json` under `runtime`, regenerate and review the new clip against the sheet and gameplay, including the transition out of it. When changing the upstream revision, review its license, file list, digests and bind pose again.

## Reading a curve

Each clip has a duration in milliseconds and 17 samples over normalized time, including the two endpoints. The first three quarters of `slide-start` carry the character down into the sustained slide. The last quarter starts lifting her again, so the extractor ends the entry at 75% and leaves recovery to `slide-exit`. Other curves preserve the full source duration.

- `lean` measures pelvis to neck. `head` measures the skull axis from the head joint to the tip. Both are angles from vertical up toward the source forward axis (+Z).
- `armL/R` and `thighL/R` measure the upper limb from vertical down toward +Z. L and R are anatomical sides. Take the shortest angular path when interpolating across ±180°. `elbowL/R` and `kneeL/R` measure flexion in degrees, with zero at full extension.
- `hip` measures pelvis height. `heelL/R` estimate heel lift from ankle height above its standing rest value, clamped at zero. Heights use thousandths of the rest head-tip height. Jumping and climbing can exceed 1000. Keep the game's fixed-step motion, collisions, foot pivots and grip contacts authoritative.
- Phase alignment varies by clip. `walk-female` and `run-female` start with the right leg forward. `walk` and `sprint` begin with the left forward. Match support timing before blending. Endpoints preserve the original tracks and can differ slightly. Close cycles at playback and blend changes of state.
