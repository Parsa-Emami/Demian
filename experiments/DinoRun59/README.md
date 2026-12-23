# Dino Run 59

Experimental port of the single-player Ultimate course at `95ecff1491cdf600c562aadf959aaf7f7f97ae96`. The shipped Demian 3.24.0 PWA, all other modes, competition, accounts, API, database and deployment configuration stay unchanged. Switching off the experiment means returning to the existing game.

## Two hosts, one C++ game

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

Helia uses her approved side-run body and classic face. Hannaneh uses the sheet-specific dark knit, laced boots, pale front locks and corrected three-quarter head alignment from the local motion revision. The two 14-column PNGs bake 174 poses each at 192 px per frame with a common foot anchor at (0.50, 0.94). The frame ranges and rates are in `Strips.inl`. Helia retains the rabbit. The Caspian sunset interior and illustrated items were created for this experiment. The kit contains the logo, text glyphs, trim, rabbit and light textures. Frame checksums are recorded at atlas level. The source character revisions in the other worktree are independent of this branch.

## Test boundary

On 23 December 2026 the full source install stopped at 6.13 GiB free with no GPU device exposed. The [5.9 dependency manifest](https://github.com/UnrealEngine/UnrealEngine/blob/5.9.0-release/Engine/Build/Commit.gitdeps.xml) identifies 19,930,057,420 bytes of unique blobs for Engine/Content and Linux-specific paths alone. No engine was installed. Native C++ and the standalone WebAssembly build ran here.

The simulation was checked against JavaScript on 270,939 ticks over 28 seeded rounds, including four complete 15-minute games. Score, collision and terminal outcomes matched. The largest floating-point delta was below 1e-12. Address and undefined-behavior checks covered input and draw bounds at 30, 60 and 120 Hz. The host blocks leak scanning, so the sanitizer rerun used `ASAN_OPTIONS=detect_leaks=0`. Leak detection remains unverified. All 45 original Dino Run JS tests passed along with UI-layer, release structure, pinned tooling and atomic bundle checks. The review used the project guidance on Unreal gameplay, input, packaging, platformers and profiling.

Each browser profile compares the unmodified playable route with the separate preview in fresh local contexts. Desktop is 1440 × 900. Mobile is an emulated 390 × 844 viewport at 2× density. Each profile steps 520 ticks and checks the score every tick. Only the last 480 frames enter timing statistics. First frame time includes navigation, decoding, game entry and first drawing submission. FPS is the callback rate in the controlled loop. Software rendering, the full PWA shell on one side, a single HTML file on the other and local HTTP all limit interpretation. These timings do not certify live startup or physical devices. Keyboard and touch checks also loaded the standalone file with HTTP requests rejected.
