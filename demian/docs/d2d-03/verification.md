# D2D-03 verification

The practice build uses [bfe9ea56](https://github.com/Parsa-Emami/Demian/commit/bfe9ea564bf1727e2566986a617bf8bf26f51fb3). The reference uses the 3.6.0 export on main at [a2fc8797](https://github.com/Parsa-Emami/Demian/commit/a2fc8797e0c40579636298bbb524bdcd03facd7b).

## Simulation and dependencies

- [Character comparison](character-parity.json) matched 34,164 world ticks and 3,354 runner ticks across 26 practice characters. The script compares pose, interpolated pose, animator snapshots, frame names, visual metrics and motion under prescribed inputs. Each actor hit all eight headings in walk, run and sprint. Constant randomness isolates the motion trace. This does not test random NPC routes.
- [Source comparison](source-comparison.json) checked 63 paths. SpriteCharacter is the single reviewed change in the protected simulation set. OpenWorldGame no longer passes a scene into the manager. The protected character art was unchanged.
- 1,150 JavaScript tests and 40 Python tests passed. Motion, UI, cafe, project integrity, release and Phase 8 checks passed. The cafe check verified 142 images and unchanged FBX geometry. The installed roster validator counts 24 built-in characters, while the practice export includes 26.
- In the same 1366 × 768 browser viewport, selecting Amin and traversing the actor group counted eight scene objects on the reference and zero on the migrated implementation. Counting Three.js textures on the sprite, blend layer and actor effects gave eleven and zero respectively. Both Persian messages drew to the buffer and the bubble expired. The counts describe the selected actor before speech. Global scene memory was outside this measurement.

## Limits

Local browser checks use headless Chromium and emulated touch. They establish neither physical device performance nor acceptance of live ranked play. Draw counts and simulation timing are separate measurements.

## Practice export 3.7.0

Release `034f9970ba6c8c02` matched all 1,028 exported files in playable byte for byte. Static checks covered 699 runtime references, six generations of compatible chunks, deferred PWA installation, game-specific styles and the Helia 16.18 export. All 39 targeted continuity, atomic deployment and release version tests passed.

The [session report](runtime.json) covers all eight preview games on desktop and emulated touch, including gameplay entry, frame progress, pause, exit and session cleanup. The [Open World report](open-world-browser.json) covers 320 × 568, 390 × 844, 844 × 390 and 1440 × 900. All four passed movement, exploration, camera switching, quick save and unloading checks. Each reported zero loaded chunks, live handles and tracked NPCs after disposal.
