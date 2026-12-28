# Caspian for Demian

[Combat2D](Combat2D.md) uses flat painted hero atlases in Unreal and Classic 2D in Boss Arena. The packaged Unreal runner and Practice use the Classic pair. The earlier illustrated cast option is retired.

## Integrated game

Dino Run Practice draws the Caspian café and approved Classic runners by default. The game still owns character selection, input, 60 Hz simulation, collisions, score, replay and UI. The web adapter projects the live model with the same C++ painter used by the Unreal AHUD. WebAssembly contains only this projection code and its standard library. The website runs Canvas 2D and does not download the Unreal runtime. Other games keep the classic renderer and shared character assets.

The renderer starts after the avatar becomes available. The classic renderer stays playable throughout loading. Only the selected runner sheet and shared layers are requested. An incompatible atlas, integrity failure, unsupported platform or rendering failure leaves the classic path in place. Save Data and 2G skip optional downloads. Phase-specific transition frames outside the 174 baked slots use the live Classic pose on the same stage. Reduced motion keeps the live reduced-motion avatar. Append `#runner=classic` to the launch URL for a manual rollback. The optional content is attached to the Dino Run offline pack.

### Reading runner frames in Classic Practice 3.37

The web renderer draws a tiled arcade beneath the playable track on the Caspian and fallback paths. Its canvas is cached per display context and clipped at gaps. This decoration is separate from the 174-slot runner sheet. The final canvas blit can now be a background tile. For live poses, match the drawn canvas against the character head sheet and the registered three-quarter eye center in `demian/tools/qa/observe_runner_heads.mjs`. Baked poses still require the precise sheet, slot, scale and contact pivot. Check both paths with `node tools/qa/check_runner_pose.mjs --webkit` and `node tools/qa/check_caspian.mjs --webkit` from the demian directory.

The shared simulation matched 270,939 runner ticks with maximum error below 1e-12. The combat comparison passed 390,127 ticks in 150 scenarios. The sanitizer run used `ASAN_OPTIONS=detect_leaks=0`. Leak scanning, physical phones and an Unreal Editor render remain unverified.

## Comparing Classic runners in Practice 3.44

Run from this directory with Node 24, a C++20 compiler and the project's Playwright Chromium installed. Set `DEMIAN_BROWSER_EXECUTABLE` for a local Chromium or `DEMIAN_QA_SITE` for a built site outside `../../playable`.

```sh
node Tools/publish.mjs --check
node --test Tests/comparison.mjs
node Tools/compare.mjs
```

The last command checks the five source textures, shipped web images and embedded preview Wasm. It builds the native C++ HUD draw list and replays its PNGs on Canvas 2D. An independent input sequence drives the shipped Caspian preview with seed 271. For Helia and Hannaneh, ticks 4, 12, 24, 36, 60, 68, 80 and 96 cover takeoff, jump, fall, landing, run and the three slide phases. Normal and reduced motion at 1280×720 and 390×844 give 64 pairs. Compare each character to their own atlas slot. The two characters can hold different exposures of the same action.

Each run writes paired images and `report.json` in a fresh `Saved/Comparison/capture_*` folder. Allow about 150 MiB per run. Sprite IDs, tint, atlas coordinates and pose must agree. Floating draw parameters allow 0.001 drift. The maximum accepted mean absolute RGB differences on a 0–255 scale are 5 for a scene and 2 inside the runner mask, where source alpha is at least 192. The report records the local revision, modified tree flag, site version, browser and renderer. The integrated game has separate live-pose tests above.

The expanded test against the 3.43.0 Caspian preview used Chromium 158 with GPU rendering disabled. All 64 pairs passed, covering 9,836 commands. The largest parameter drift was below 0.000006. Scene means stayed below 2.136 and runner means below 0.830. The Unreal installation preflight stopped for insufficient disk space. These measurements cover the native draw list and browser only.

### Standalone Unreal capture

Set `UE_ROOT` to a built Unreal 5.9 installation on a graphics workstation. Run `bash Tools/linux.sh compare` on Linux or `./Tools/windows.ps1 -Target Compare` in a Visual Studio Developer PowerShell with `cl` available. Both commands build the game module and require the Replay, Assets and Combat2D automation tests to pass. Then `node Tools/compare.mjs --editor` launches two standalone `UnrealEditor -game` processes, one at 1280×720 and one at 390×844. Normal gameplay and packaged builds ignore the capture path.

Each process captures 32 frames spanning both characters, eight poses and both motion settings. The verifier requires exactly 64 fresh PNGs and two session logs matching hero, tick, slot, dimensions and motion setting in order. It checks each screenshot against both the native-list replay and the shipped browser preview. A blank runner or a scene or runner mean above 35 fails the gross-error check. The report lists each screenshot and log with its SHA-256 digest and records the worst scene and runner means across both comparisons.

The verifier also compares decoded pixels with alpha normalized to 255. Reusing an Editor frame fails even if the PNG metadata changes. All 32 normal and reduced-motion pairs need distinct reference images. Missing or indistinguishable references stop the run as inconclusive.

Review the saved frames at 1× for foot contact, pose timing and atlas bleed before accepting the render (A02, A04, B06). A successful automated check leaves visual review pending. The portrait viewport checks composition only. It cannot certify phone hardware or frame rate. A run without the Editor reports zero Editor frames and null Editor metrics.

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

## Caspian character selection in Practice

Choose «تمرین کلاسیک کاسپین» in Dino Run to carry the selected character into the unranked C++ simulation. The browser preview loads the five Classic sheets and keeps character selection available. The standalone HTML bundles them for offline play. The packaged HUD and preview ignore the older visual override. The explicit editor-only Studio review remains isolated from the release.

Practice uses the same cast in the lobby, viewer, in-game portraits, runner and combat. Existing links with a cast parameter still open Practice. New builds omit the illustrated portrait metadata and optional cast downloads. Run `node Tests/characters.mjs` and `node Tests/showcase.mjs` against the staged site, then run the two runner QA scripts with `--higgsfield --webkit` to exercise old links.

Rebuild after changes to the shared C++ inputs, also refreshing the preview module and source hashes. From this directory with Emscripten 6.0.10 and Node 24, run

```sh
bash Preview/build.sh
node Preview/pack.mjs Saved/Preview --stage
cd ../../demian
VITE_DEMIAN_COMBAT_PREVIEW=1 npm run build:static -- --helia-v16-18-preview
cd ../engines/Caspian
node Tests/showcase.mjs
```

See [the cast review](Reports/cast.md) for art origin, review boundaries and rollback. A passing browser run proves the shared simulation and browser host. Verify the Unreal host with the Windows build driver separately.

## Standalone native and preview hosts

* `Source/DinoRun59/Private/Run` owns the simulation, 60 Hz clock, controls, animation, camera and ordered drawing commands. The C++ course generator builds all ten waves from a seeded sequence, checks timing margins, and supports all 32 patterns and 21 obstacle appearances. The player can double jump, shorten a jump, drop, slide, land on a moving platform, collect coffee tokens and build combos. The guide is a test input source.
* `DinoRun59.uproject` targets Unreal 5.9. The mode uses the stock Entry map, a local player controller and an AHUD adapter. Five original atlases, two alternative motion atlases and two transparent selection images are staged as UFS content. This is a classic 2D project. There is no 3D lighting or Nanite dependency. **Unreal compilation, cooking, gameplay and profiling remain unverified.**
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

## Local model review

Use these tools in `engines/Caspian`. The only outputs are local review files under `Saved/ModelStudio` and editor textures under `/Game/CharacterStudio/Reviews`. The latter is excluded from cooking by DefaultGame.ini. There are no player downloads, new web dependencies, paid calls or changes to the live cast. Inspect the original and candidate side by side before any separate decision to publish. Returning to the default launch restores all shipped textures.

### CPU refinement

Use Node 24, ImageMagick, a C++17 compiler and an LP64 BLAS library with the standard Fortran SGEMM entry point. On Linux with OpenBLAS use the commands below. The [waifu2x repository](https://github.com/nagadomi/waifu2x/tree/cc385f97a9debfe611316aabfd5d8bb30ba2dbeb) contains the [MIT license](https://github.com/nagadomi/waifu2x/blob/cc385f97a9debfe611316aabfd5d8bb30ba2dbeb/LICENSE). Keep its license with any redistribution. Weights stay outside Demian. The tool verifies the two pinned JSON files by SHA-256 before parsing.

```sh
mkdir -p Saved/Tools
export DEMIAN_WAIFU2X="$PWD/Saved/Tools/waifu2x"
git clone --filter=blob:none --no-checkout https://github.com/nagadomi/waifu2x.git "$DEMIAN_WAIFU2X"
git -C "$DEMIAN_WAIFU2X" checkout cc385f97a9debfe611316aabfd5d8bb30ba2dbeb -- models/vgg_7/art/noise1_model.json models/vgg_7/art/scale2.0x_model.json
c++ -std=c++17 -O3 Tools/VggArt.cpp -lopenblas -o Saved/Tools/vgg-art
node --test Tests/models.mjs
node Tools/art.mjs list
node Tools/art.mjs clean runner-helia helia_run
node Tools/art.mjs clean runner-hannaneh hannaneh_run
node Tools/art.mjs detail portrait-hannaneh hannaneh_detail
node Tools/art.mjs clean dino-arcade cafe_lighting
node Tools/art.mjs clean world-skyline skyline
node Tools/art.mjs verify helia_run
```

`clean` uses noise level 1 at source resolution. `detail` uses the 2× model on nearest-neighbor expanded inputs and doubles review dimensions. It can take several minutes per sheet. The CPU worker clamps each convolution halo to its own frame and changes RGB only at alpha 240 or above. The output alpha must match the input at the selected scale. Filters can soften drawn edges. Verify eyes, left wrist, stance and contact frames in motion. A filter cannot repair anatomy or author new poses. Keep low-resolution originals for comparison. Every command needs a fresh review ID for a new result.

### Local concept editing

For a new design use [FLUX.2 Klein 4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) with a trusted local ComfyUI on 127.0.0.1 port 8188 and its [distilled edit workflow](https://github.com/Comfy-Org/workflow_templates/blob/466c383e4c32dd4f1d9c803f2fbff8c04e1a13cc/templates/image_flux2_klein_image_edit_4b_distilled.json). The model filenames are `diffusion_models/flux-2-klein-4b-fp8.safetensors`, `text_encoders/qwen_3_4b.safetensors` and `vae/flux2-vae.safetensors` under ComfyUI models. Review the checkpoint sources before loading. Local ComfyUI retains inputs, prompts, outputs and job history. No cloud submission is implemented.

```sh
node Tools/art.mjs flux character-helia helia_concept "Explore warmer reflected light on the existing dark sleeve"
node Tools/art.mjs flux world-skyline dusk "Bring out the brass rail against a cool dusk sky"
```

The default seed is 271. Set DEMIAN_ART_SEED for another variation. Character edits use the subject's own sheet. Generated concepts are isolated from playable slots. The receipt records the prompt, graph and local filenames. Verify model bytes separately on the workstation. The world targets use GardenArt and include the foyer, salon and garden. This stage does not create a playable world map, change collision, bake new animations or promote art.

### Editor import and preview

Set UE_ROOT to a built 5.9 installation. Keep the same source commit on both workstations and transfer the individual review folder under Saved/ModelStudio if needed. Use ImageMagick 7 on Windows. Build DinoRun59Editor before importing. Close the editor between commands.

```sh
node Tools/art.mjs import helia_run
node Tools/art.mjs preview helia_run
```

Inspect Original and Candidate in the review folder. Preview launches UnrealEditor in game mode with the selected runner or café texture, keeping source pixel coordinates for both scales. Watch for the log entry “Dino Run art review”. An invalid or missing review falls back to the shipped texture and logs an error. Editor import refuses an existing ID. A candidate can subsequently be edited in Unreal, so verify its current appearance visually. Source receipts only cover the original file import. Other games and world concepts are available for texture review only.

### Windows build and validation

Follow [Epic's WebAssembly setup](https://dev.epicgames.com/documentation/unreal-engine/packaging-your-project-for-webassembly) on Windows with UE 5.9, Visual Studio C++ tools and Emscripten 6.0.10 for Wasm. Use a fresh PowerShell session with UE_ROOT set. These commands each build and validate the editor target first.

```powershell
./Tools/windows.ps1 -Target Check
./Tools/windows.ps1 -Target Win64
./Tools/windows.ps1 -Target Wasm
```

Each attempt uses a fresh directory in Saved/Acceptance. Packaging requires both replay and asset automation. Verify the actual executable or HTML launcher on GPU hardware, keyboard, controller and touch, then measure load, memory, motion and recovery on real phones. Keep the existing website until those checks and host integration are complete. The standalone runner does not replace account, PWA or competition services.

### Evidence for this integration

On the 3.25.0 source at b61d73a, CPU inference ran on both 174-pose runner sheets, both portraits, Arcade and the world skyline. Full masks matched at the corresponding scale. Both sheets have 192 px cells, a 14 × 13 layout and the same (0.50, 0.94) pivot. Normalized source coordinates allow a 2× review texture. At game size the change is subtle. Keep the original files pending movement and art review.

The local checks covered 71 game and release tests, four model tests, 270,939 parity ticks, sanitizer controls, both studio fixtures, PWA release structure, bundle validation, UI layers, pinned tooling and source integrity. The workflow used the project guidance on Unreal C++ gameplay, packaging and asset creation. ComfyUI ran against an HTTP fixture only. The Chromium executable was missing. The live pose and recovery browser suites, Windows build, Unreal automation, rendered device review, real FLUX inference and release approval remain outstanding.

### CPU concepts and grouped review

The default FLUX path uses ComfyUI. An explicit DEMIAN_SD_CLI path selects the local [stable-diffusion.cpp Klein 4B editor](https://github.com/leejet/stable-diffusion.cpp/blob/43c763e/docs/models/flux2.md). Use a trusted CPU binary and set DEMIAN_KLEIN, DEMIAN_QWEN and DEMIAN_FLUX_VAE to the three local files identified by repository, revision and filename in Tools/klein.mjs. The tool checks their SHA-256 values before starting. It uses the existing `flux` command with four steps, Euler sampling and one reference. These Q4_K_M inputs and the ComfyUI FP8 checkpoint can yield different results. Both paths keep generated designs out of the live texture slots.

After creating individual reviews, select a collection explicitly and run the Windows editor checks.

```sh
node Tools/collection.mjs helia_run hannaneh_run cafe_lighting skyline
```

```powershell
./Tools/windows.ps1 -Target Review -ReviewId helia_run
./Tools/windows.ps1 -Target Both
```

Review verifies the collection receipts and images, imports original and candidate textures in one commandlet, checks the loaded Texture2D pairs and opens the requested review. It requires the project sources and Saved/ModelStudio folder. Preserve the collection index for this iteration. Create a fresh set for a different batch. Existing unrelated imports fail closed. The editor import record confirms asset loading only. An artist still needs to judge the visuals. Both builds Win64 and Wasm in a new acceptance folder using the original game content. Neither command publishes a release.
