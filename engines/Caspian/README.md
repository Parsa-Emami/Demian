# Caspian for Demian

## Integrated game

Dino Run Practice draws the Caspian café and approved Classic runners by default. The game still owns character selection, input, 60 Hz simulation, collisions, score, replay and UI. The web adapter projects the live model with the same C++ painter used by the Unreal AHUD. WebAssembly contains only this projection code and its standard library. The website runs Canvas 2D and does not download the Unreal runtime. Other games keep the classic renderer and shared character assets.

The renderer starts after the avatar becomes available. The classic renderer stays playable throughout loading. Only the selected runner sheet and shared layers are requested. An incompatible atlas, integrity failure, unsupported platform or rendering failure leaves the classic path in place. Save Data and 2G skip optional downloads. Phase-specific transition frames outside the 174 baked slots use the live Classic pose on the same stage. Reduced motion keeps the live reduced-motion avatar. Append `#runner=classic` to the launch URL for a manual rollback. The optional content is attached to the Dino Run offline pack.

## Building the integrated scene

Run from this directory with Node 24, ImageMagick and the Emscripten 6.0.10 environment loaded. Keep the approved Helia preview in playable because the legacy public atlas lacks the full run-start sequence.

```sh
bash Tools/build-scene.sh
node Tools/publish.mjs
node Tools/publish.mjs --check
node Tests/studio.mjs
cd ../../demian
npm run build:static -- --helia-v16-18-preview
node tools/qa/check_caspian.mjs --webkit
node tools/qa/check_runner_pose.mjs --webkit
```

The manifest pins C++ inputs, source textures, sheet references and browser file digests. The renderer consumes each draw as 11 words. The mark buffer holds 128 live objects. Tests exercise every runner slot and reject geometry or roster drift. Rebuild on C++, atlas, roster or Emscripten version changes.

## Character Studio

Use this route for future designs. Register each approved character once in `Roster.json` with its own sheet, PNG atlas name and companion flag. Match the Practice release cast. New designs require their own Classic paintings and contact review. Keep the 15 Helia clips, 174 east-facing exposures and foot pivot fixed. Prepare after placing the subject's own art in the source folders. Use the layout in Saved for cropping, painting, reimporting, or rendering a replacement sprite atlas. The original source sheet is immutable.

On a workstation with an installed 5.9 Editor and the DinoRun59Editor target built, run from this directory. The editor plugins are excluded from runtime targets.

```sh
export DEMIAN_STUDIO_SLUG=hannaneh
node Tools/studio.mjs prepare "$DEMIAN_STUDIO_SLUG"
export DEMIAN_STUDIO_ACTION=import
"$UE_ROOT/Engine/Binaries/Linux/UnrealEditor" "$PWD/DinoRun59.uproject" -run=pythonscript -script="$PWD/Tools/editor_studio.py" -unattended -nop4
```

Open the editor normally. In /Game/CharacterStudio/hannaneh, inspect Reference and edit or reimport Runner, Portrait, Turnaround and Nocturne. Save the changes and close the editor. Export source textures as PNG. Bake any scene or material effects into the textures before exporting. A Texture2D source export alone does not capture lit viewport effects.

```sh
export DEMIAN_STUDIO_ACTION=export
"$UE_ROOT/Engine/Binaries/Linux/UnrealEditor" "$PWD/DinoRun59.uproject" -run=pythonscript -script="$PWD/Tools/editor_studio.py" -unattended -nop4
node Tools/studio.mjs collect "$DEMIAN_STUDIO_SLUG"
```

Existing editor assets survive import. Archive the previous Saved/CharacterStudio/slug workspace before preparing again, and archive any Output and Candidate directories before re-export. Reimport changed sources explicitly in the editor. Studio checks the character and source digests, dimensions, alpha and each runner bounding box with a three-pixel allowance. The candidate tree mirrors repo destinations. Review it against the reference and the current game. Copy only approved files from Candidate into the matching repository paths. Keep review.json as evidence. Run the sheet review, generation and browser gates, refresh Reports/content.sha256 for changed PNGs and republish the scene. The sharing of source art does not automatically unlock any character or certify its identity.

The integration checks ran in Chromium and WebKit on desktop and emulated phones. Each normal run matched 650 fixed steps and 113 sampled poses. Invalid WASM, Save Data, offline cast changes and replay checks passed. The studio tests exercised file round trips with local PNG fixtures. The editor import, export, packaged game and actual phones remain unverified.

## Standalone native and preview hosts

* `Source/DinoRun59/Private/Run` owns the simulation, 60 Hz clock, controls, animation, camera and ordered drawing commands. The C++ course generator builds all ten waves from a seeded sequence, checks timing margins, and supports all 32 patterns and 21 obstacle appearances. The player can double jump, shorten a jump, drop, slide, land on a moving platform, collect coffee tokens and build combos. The guide is a test input source.
* `DinoRun59.uproject` targets Unreal 5.9. The mode uses the stock Entry map, a local player controller and an AHUD adapter. Five atlases are staged as UFS content. This is a classic 2D project. There is no 3D lighting or Nanite dependency. **Unreal compilation, cooking, gameplay and profiling remain unverified.**
* `Preview` compiles just the shared code with Emscripten 6.0.10. A small Canvas 2D host consumes the same draw commands in a self-contained HTML file. The browser build contains no Unreal libraries. Its throughput cannot establish Unreal performance.
* A round opens with seed 271 for comparison. The preview accepts a numeric `?seed=164`, `?hero=hannaneh`, or both. The Unreal launch arguments are `-RunSeed=164 -Hannaneh`. Best score lasts for the session. There is no account, music, telemetry, online submission or automatic quality downgrade.

## Play

Use 1 or 2 or the left and right arrows to select Helia or Hannaneh. Space, W, Up or Enter starts, jumps and retries. Hold to gain height. Press again in the air for a second jump. Down or S slides or drops. P pauses, R returns to selection, and M reduces motion. On touch, use the arrows and the start button, tap the right side to jump, swipe down to drop, or press the left side to slide. FX toggles decorative motion. A standard gamepad uses the directional pad, lower and right face buttons, Start and Select.

## Build and verification

Run commands in this directory. The regular Demian JS dependencies and a recent Node runtime with JSON import attributes are needed by the tests. The C++ build needs C++20. Install Playwright's Chromium and WebKit browsers in the same environment as the application tests.

```sh
bash Tests/check.sh
bash Tools/linux.sh install-web
source "${EMSDK:-$HOME/emsdk}/emsdk_env.sh"
bash Preview/build.sh
node Tests/input.mjs
node Tests/browser.mjs
sha256sum -c Reports/content.sha256
```

Open `Saved/Preview/Demian-DinoRun-Cpp.html` in a browser. `Tools/catalog.mjs` refreshes the prop and chain data from Demian. Run the parity suite after any rule change. `Reports/parity.json` includes the seeds and terminal scores. `Reports/browser-1.json` and `Reports/browser-2.json` contain per-character measurements. The previews differ only in touch hit testing on very wide screens. The benchmark replays identical inputs.

### Unreal host

Use a supported Linux workstation with adequate build storage and a graphics driver. Epic's [Linux instructions](https://dev.epicgames.com/documentation/en-us/unreal-engine/linux-development-quickstart-for-unreal-engine) and [WebAssembly requirements](https://dev.epicgames.com/documentation/en-us/unreal-engine/packaging-your-project-for-webassembly) apply. Follow Epic's license when obtaining or using the engine. A preinstalled 5.9 editor can be selected with UE_ROOT. The source installer targets [5.9.0-release](https://github.com/UnrealEngine/UnrealEngine/releases/tag/5.9.0-release) at `3eff67728f3af055923319b71972e86b39cc77bd`. Its early space check only accounts for a subset of files. A complete source build requires considerably more room.

```sh
export UE_ROOT="$HOME/UnrealEngine-5.9.0"
bash Tools/linux.sh install
bash Tools/linux.sh check
bash Tools/linux.sh linux
bash Tools/linux.sh web
```

The check requires successful editor automation for both texture loading and a seeded 54,000-tick run. The shipping decision also needs a rendered standalone run, input and capture on a GPU, a browser with WebGPU for the experimental Wasm target, and real phones. Compare first playable time from a cold navigation, total transfer, peak memory, animation and p95 frame time at the same resolution and seed. A headless automation pass cannot validate rendering.

## Art

Helia uses her approved side-run body and classic face. Hannaneh uses the sheet-specific dark knit, laced boots, pale front locks and corrected three-quarter head alignment from the local motion revision. The two 14-column PNGs bake 174 poses each at 192 px per frame with a common foot anchor at (0.50, 0.94). The frame ranges and rates are in `Strips.inl`. Helia retains the rabbit. The Caspian sunset interior and illustrated items were created for Demian. The kit contains the logo, text glyphs, trim, rabbit and light textures. Frame checksums are recorded at atlas level.

## Test boundary

On 23 December 2026 the full source install stopped at 6.13 GiB free with no GPU device exposed. The [5.9 dependency manifest](https://github.com/UnrealEngine/UnrealEngine/blob/5.9.0-release/Engine/Build/Commit.gitdeps.xml) identifies 19,930,057,420 bytes of unique blobs for Engine/Content and Linux-specific paths alone. No engine was installed. Native C++ and the standalone WebAssembly build ran here.

The simulation was checked against JavaScript on 270,939 ticks over 28 seeded rounds, including four complete 15-minute games. Score, collision and terminal outcomes matched. The largest floating-point delta was below 1e-12. Address and undefined-behavior checks covered input and draw bounds at 30, 60 and 120 Hz. The host blocks leak scanning, so the sanitizer rerun used `ASAN_OPTIONS=detect_leaks=0`. Leak detection remains unverified. All 45 original Dino Run JS tests passed along with UI-layer, release structure, pinned tooling and atomic bundle checks. The review used the project guidance on Unreal gameplay, input, packaging, platformers and profiling.

Each archived browser profile compares the original 3.24.0 route with the separate preview in fresh local contexts. Desktop is 1440 × 900. Mobile is an emulated 390 × 844 viewport at 2× density. Each profile steps 520 ticks and checks the score every tick. Only the last 480 frames enter timing statistics. First frame time includes navigation, decoding, game entry and first drawing submission. FPS is the callback rate in the controlled loop. Software rendering, the full PWA shell on one side, a single HTML file on the other and local HTTP all limit interpretation. These timings do not certify live startup or physical devices. Keyboard and touch checks also loaded the standalone file with HTTP requests rejected.
