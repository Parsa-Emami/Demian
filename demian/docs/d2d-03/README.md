# D2D-03 · Character simulation without Three.js

SpriteCharacter owns x,z world coordinates and independent jump height. GroundVector supplies the operations used for input projection, steering, collision response, impulses and NPC avoidance. A camera basis is sampled into reusable scratch vectors. Neither the basis nor last step's foot contact is mutated. The existing 60 Hz GameRuntime and input action timing remain authoritative.

CharacterManager no longer attaches sprites to a scene. For existing consumers, group.position aliases the actor's ground position and bodyRoot.position.y carries the same scalar as jumpHeight. A camera focus sample includes elevation and never becomes the collision anchor. The next vector migration can retire those compatibility reads separately.

SpriteAnimator validates atlas frame identity on top of FrameAnimator. PixelActorRenderer retains sub-frame blending, grounding, shadows and selection lighting. CharacterFeedback and the speech canvas are injected only by the live manager. The old duplicate sprite, materials, texture transforms, mesh effects and hidden particle system have been removed. The Canvas effects respect the existing reduced-motion and particle limits.

Decoded sheets remain owned by the visual service. Each consumer owns a small disposable image view. A late release, simultaneous custom sprite request or character switch cannot clear another consumer's view. Atlas upgrades adopt the current playback before replacing the active image. Browser image loading and speech rasterization sit outside the simulation.

The project's routing, scene setup and performance guidance informed the Canvas boundary, reuse of steering vectors and removal of unused per-actor scene allocations. Three.js 0.185.1 remains in the world, camera and optional inspector. The dependency guard rejects direct and transitive Three.js imports from the character paths and limits existing optional preview manifest lookups. The character tests run in Node without DOM, textures or a scene.

## Reproduction

From demian with the locked dependencies and full Git history, run these checks.

```sh
node --test tests/js/D2D*.test.js tests/js/mobile/CharacterAssetLoader.test.js
node tools/d2d/baseline.mjs --verify
node tools/d2d/baseline.mjs --compare-d2d-03
node tools/d2d/check-character-parity.mjs
```

The phase comparison pins the new SpriteCharacter source separately. The historical --compare intentionally still reports that migration. The old gameplay, art and release manifests stay intact. The browser comparison uses two separate module graphs, the archived 3.6.0 reference at a2fc8797 and the working tree. It runs each of 26 practice characters on the same recorded inputs, using eight dedicated runner sheets where available. Obstacles are disabled in this isolated runner trace. The separate arcade recording covers obstacle play. Optional DEMIAN_BROWSER_EXECUTABLE selects Chromium.

See the [verification results](verification.md) for measurements and test limits.
