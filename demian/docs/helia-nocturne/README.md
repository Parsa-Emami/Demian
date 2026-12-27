# Helia and the Caspian Nocturne

Practice 3.15.0 • [Source snapshot](https://github.com/Parsa-Emami/Demian/commit/04adb75a1b2f7f7f941952223418119b1327843d) • [Release manifest](integrity.json)

![Demian home in Persian](home.webp)

The design problem was to make Helia easy to recognize both as the large lobby lead and as a very small actor crossing a furnished café. The player's supplied multi-view Helia sheet is the identity reference. Keep the rounded dark curls with warm highlights, dark eyes, short pendant necklace, black ribbed top, wide trousers, belt buckle and heavy shoes. Retain the watch on her left wrist. Favor a clear head silhouette and planted soles over busy particles. Preserve the existing runner exactly.

## Research and translation into the game

| Source | Decision for Demian | What to check |
| --- | --- | --- |
| [Sandfall interview with CNC](https://www.cnc.fr/web/en/news/the-story-behind-clair-obscur-expedition-33-the-breakout-video-game-from-french-studio-sandfall-interactive_2419300) | Use the contrast between a familiar place and a dreamlike horizon. The tiled teahouse, brass sky dial, magnolia branches and suspended Caspian pavilion give Demian its own setting. Set gold against indigo. | At first paint, Helia and the primary Persian action each have a separate area of contrast. Keep text live for resizing and directionality. |
| [Motion Twin on Dead Cells](https://www.nintendolife.com/news/2018/05/feature_reanimating_the_roguelike_with_dead_cells_developer_motiontwin) | Separate illustrated environmental detail from the repeatable actor pipeline. Light the cropped pose while preserving its pixel coverage. | Partial alpha, hair gaps and soles survive the 2× pass. Texture upgrades retain the stride phase. |
| [Ubisoft on Prince of Persia](https://news.ubisoft.com/en-gb/article/50BEgIWDER8qtc0tD3N26h/how-prince-of-persia-made-its-double-comeback-in-2024) | Keep movement legible against a layered scene. Preserve ground-plane play and avoid adding camera impulses to announce a turn. | Compare fixed-step positions, blocker probes, routes, camera and occlusion at several zooms. |
| [GDC on The Last of Us Part II](https://gdcvault.com/play/1027118/Motion-Matching-in-The-Last) | Apply the principle of choosing a pose consistent with travel and the previous contact. Demian already has authored cycles, so use deterministic nearest-phase selection within the active directional strip. | Reversals traverse adjacent headings. Track the same phase through Walk → Run → Sprint → Run → Walk and asset upgrades. No motion database or ML runtime is required. |
| [Lorien Testard on character themes](https://www.expedition33.com/post/composing-the-music) and [the official Maelle track](https://www.youtube.com/watch?v=7lM8fVR_oZw) | Give the menu its own memorable instrument pairing and a restrained rising response. Write a new score and synthesize the instruments locally. | Listen through the loop point. Pause on game entry or tab hiding. Check the saved music preference after reload. |
| [Xbox XAG 112](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/112) and [MDN autoplay guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay) | Preserve the existing route order, back navigation and focus model. Gate sound on user interaction. | Test keyboard and touch, the first click before JavaScript is ready, reduced motion and a disabled music preference. |

These are design references. The lobby, character illustration, covers, title ornament and music are original Demian assets. The new pictures were generated for this project using the supplied Helia design for identity. The nameplate and dial use vector geometry. No scene capture, soundtrack stem, sample library, extracted game art or external streaming service is required.

## Arrival and quality

![Eight-game library](library.webp)

| Arrival | Lobby | Game selection | Game loading |
| --- | --- | --- | --- |
| ![Loading](arrival.webp) | ![Portrait home](phone.webp) | ![Portrait games](phone-games.webp) | ![Loading the world](loading.webp) |

- Show the night scene through loading, the RTL home and the game library. Keep the main action and the entrance to the café available without an imposed intro delay. Expose a separate play or mute control with a Persian accessible name.
- Use the transparent 1,230 px standing illustration for the hero and the 344 × 344 crop for selection and identity surfaces. Keep the underlying character switcher and its persistence. Fresh installs start with Helia. Existing player choices and explicit Auto, low-cost and 30 fps preferences take precedence.
- Request High and a 60 fps target on a fresh install. Warm the same Helia variant that the first playable frame needs. On capable profiles with a normal connection, High opens the 128 px Detail sheet directly. Honor the texture limit of at least 4096, device tier, data-saving policy and existing load fallbacks. A frame-rate target is not a hardware performance measurement.
- Supply eight distinct painted covers. Dino Run gets a menu illustration only. The new lobby art and music are included in the offline pack. Audio is created lazily after interaction.

## Drawing and motion

![Helia in eight directions](headings.webp)

The plate shows the first pose in the Idle, Walk, Run and Sprint strips at the same 2× logical size. Each moving strip has 32 poses per direction. The real-time renderer reuses the supplied silhouette. The plate's captions and ground lines are comparison aids.

![Open World with Helia](world.webp)

| Surface | Shipped behavior | Evidence |
| --- | --- | --- |
| Open World, After Hours, Café Rush | Eight headings. Grounded travel drives gait and facing. Idle, blocked motion, reversal and quality swaps preserve the contact phase. | [Mode checks](playtest.json) and [locomotion](locomotion.json) |
| Boss Arena | The same light treatment covers the side-facing combat reference and fallback frame. Retain the arena pose sequence, body size, attack timing and collision rules. | [Helia browser checks](helia-browser-checks.json) |
| Café Critters, Coffee Crash, Café Drift | Update the selected player's portrait. These modes use an identity image for the HUD. | [Mode checks](playtest.json) |
| Dino Run | Use the direct 16.9 runner sheet and side-view controller. No material pass, travel controller or anchor quantization. | [Runner browser checks](dino-run-browser.json) and [asset hashes](integrity.json) |

1. Keep the 16.18 world pack and its authored directional cycles. For moving Helia only, select the nearer of the two gait samples at half phase. Draw one pose. Blending two overlapping silhouettes would produce a second shoe or hand during fast motion. Footstep events and collision still run on the simulation clock.
2. Keep the canonical body dimensions, trim offsets and grounded pivot. Use the existing world locomotion controller for Helia's overhead arcade avatars. Measure displacement after movement, so pushing against a wall cannot advance steps. Preserve direction, phase and controller state when the texture changes.
3. Derive a 2× crop from the current frame. The light pass uses the top and left edge for warm highlights, cool reflected light on the right, a limited luminance gradient inside shapes and a small metal accent. All four output subpixels inherit the source alpha. It does not author new poses or invent new anatomical detail.
4. Sample a separate offscreen surface on cache misses. Key by the actual image and crop rectangle. Retain at most 96 crops and 1,048,576 RGBA pixels, about 4 MiB of raw cached pixels excluding browser overhead. On a read error or unsupported crop, draw the normal atlas directly. Never read pixels back from the gameplay canvas.
5. On non-integer cameras place the filtered anchor on quarter pixels. Each axis moves by at most 0.125 display pixels in render coordinates. An earlier unquantized build produced a summed color change of 1,465 at the post, despite zero pixels over threshold. The final High probe measures 26 against the reference's 492. The correction affects drawing only. The original camera, world positions, collision and depth keys remain intact.

## Caspian Nocturne

[Listen to the in-game version](../../public/assets/lobby/nocturne.mp3) · [Score and offline renderer](../../tools/render_caspian_nocturne.py)

The 24 bars use a lilting six-pulse meter at 54 dotted quarters per minute. A quiet piano-like attack introduces the motif. Sustained strings, vowel-like harmonics and high bell tones answer the line, then recede toward the opening chord. The phrase is approximately 53.33 seconds. The notes, harmonics, envelopes and space are synthesized from code. The voice-like layer contains no recording or lyrics. The game ships a 44.1 kHz stereo MP3 at 96 kb/s. The renderer uses NumPy and FFmpeg offline and adds no player dependency.

The menu player waits for an interaction, honors the saved music preference, updates the accessible button, pauses in gameplay and when hidden, and releases its audio element on disposal. A rejected playback request leaves the manual control available. Reproduce the track with `python3 tools/render_caspian_nocturne.py /tmp/nocturne.mp3` from the application directory.

## Verification

The source passed 1,223 JavaScript tests and 40 Python tests covering the player animation contract, character generation gate and render traces. The separate release-focused run passed 47 checks, some of which overlap the general suite. All 1,040 files from the static build matched the practice copy. The café presentation gate counted 142 images, 1,278,994 bytes and three bounded levels with unchanged FBX geometry.

Run the checks against a locally served static export. For the D2D-10 motion and spatial comparisons use the 3.14.0 build. For the original crossing benchmark use 3.12.0 (D2D-08). The two builds in each crossing pair must use the same quality profile. The fresh High default is independently tested by the menu browser suite.

| Test | Scope |
| --- | --- |
| [Application release audit](audit.json) and [integrity](integrity.json) | Match every exported file with the refreshed playable tree. Compare the 37 Helia pack files byte for byte with 3.14.0, including the runner image and atlas. |
| [Desktop and touch playthrough](playtest.json) | All eight game entries on both layouts. Observe actual crop draws, portrait sizes and direct runner draws. Check storage restoration, settings, lazy audio, menu resumption, navigation and browser errors. |
| [Full gait material replay](material.json) | Draw all 832 idle and gait samples in each of five exported profiles and check the source image, crop coordinates and coverage. All 4,160 draws used their intended crop with unchanged alpha. Pixel counts include repeated draws and transparent margins. |
| [Fixed-step replay](locomotion.json) | 56 checkpoints across 2,016 simulation ticks per profile. Exercise 24 direction and gait combinations, 68 contacts and 112 sampled draws per candidate profile. Check for phase movement at rest, backwards steps and overshoot. |
| [Camera](camera.json), [depth](depth.json), [runtime](runtime.json), [world](open-world-browser.json) | Include foreground overlap and reduced motion on desktop, portrait and landscape layouts. |
| [Crossing on Auto](crossings.json) and [High](crossings-high.json) | Probe nine crossings, 360 poses, 24 raised placements and three zoom levels per run. Count pixels with a largest channel change over 24. Retain the per-object summed color limit. This comparison measures abrupt changes relative to D2D-08, not a speed improvement. |
| [Spatial parity](spatial-parity.json) and [character parity](parity.json) | Compare 321 colliders, 14,672 navigation cells, 88 routes, 176 movement probes and 22 blocked cases. Run parity coverage across 26 characters, including eight dedicated runner sheets. |
| [Startup](arrival.json), [identity](identity.json), [mobile](mobile-characters-browser.json), [offline](mobile-09-pwa.json) | Delay the app script, press play before it resolves and verify the action survives. Exercise 320 × 568, 390 × 844, 844 × 390 and 1280 × 720 arrival layouts. Test installed offline modes and cache cleanup. |
| [Audio meter](meter.json) | The bundled MP3 reproduced byte for byte with the same encoder. FFmpeg measured −18.00 LUFS integrated and −5.02 dBTP on the encoded file. |

### Reproduction

From `demian/` with the project dependencies, Chromium and previous release asset archive available, use the normal static release setup. Set `DEMIAN_BROWSER_EXECUTABLE` if Chromium is installed outside Playwright. Serve the exported directories over loopback HTTP. Replace the three URLs below with the candidate, D2D-10 and D2D-08 servers respectively.

```sh
npm run test:ci
python3 tests/test_playable_human_animation.py
python3 tests/test_character_generation_gate.py
python3 tests/test_helia_render_trace.py
npm run validate:skills
npm run validate:ui-layers
npm run validate:motion
npm run validate:cafe-presentation
npm run validate:phase8
npm run validate:final
DEMIAN_PUBLIC_ORIGIN=https://demiancafe.ir npm run build:static -- --helia-v16-18-preview
npm run validate:static-assets
npm run validate:build
node tools/check_lazy_pwa_manifest.mjs
python3 tools/check_helia_v1618.py --site _site
DEMIAN_QA_HELIA_ASSETS=_site/assets/characters/helia node --test tests/js/{HeliaReference,HeliaMotionContinuity,AtomicDeployment,PublicReleaseVersion}.test.js
candidate=http://127.0.0.1:4173/
motion=http://127.0.0.1:4174/
crossing=http://127.0.0.1:4175/
node tools/qa/check_helia_material.mjs _site /tmp/material.json
node tools/qa/check_nocturne.mjs --url "$candidate" --out /tmp/helia
node tools/d2d/check-locomotion.mjs --url "$candidate" --baseline "$motion" --out /tmp/locomotion.json
node tools/d2d/check-spatial-parity.mjs "$motion" "$candidate"
node tools/d2d/check-crossings.mjs --url "$candidate" --baseline "$crossing" --out /tmp/auto.json
node tools/d2d/check-crossings.mjs --high --url "$candidate" --baseline "$crossing" --out /tmp/high.json
```

Applied the project router, create-game-assets, game-ui-ux, audio-design, game-feel, threejs-scene-setup and performance-optimization guidance. Keep Canvas 2D and the current Three.js 0.185.1 simulation, separate presentation from fixed-step control, bound the derivative cache and preserve the original world geometry. The implementation uses the existing settings, input and offline lifecycles.

Browser evidence comes from software-rendered Chromium with emulated dimensions and touch. Physical phone thermals, long-session frame pacing, measured network startup on cellular, production availability and real rewards are outside this run. The review film uses a controlled browser clock, delayed loading for visibility, keyboard and emulated gamepad inputs, and repositioning before the straight runs. Its added soundtrack continues through gameplay only in the film.

## Lantern trails · Classic Practice 3.37

Helia retains the approved face, left wristwatch, plate proportions and ground pivot. The pose renderer now eases the trail knee away from the ground, interpolates across stride wraps and anticipates contact from actual remaining height. The viewer uses the same actor, directional clips and gravity at 60 Hz. In the selection screen or from the pause menu, drag the canvas or use the arrow keys, choose a pace and jump. Closing the viewer leaves the game paused. The gallery does not send movement or progress to a game. Side-on games keep their own camera and collision planes.

The world map and its landmarks share an eight-point compass with the Drift terrace. Waystones, circuit indicators and order beacons distinguish destinations. The runner gallery clips out holes. The original patisserie, conservatory and foundry illustrations are separate from collision geometry. The two board paintings defer to the existing scenes on Save Data.

The optional stamp book proposes three games each local day. The catalog records each game's qualifying event at most once a day. A missed day takes nothing away. Stamps stay in browser storage and have no leaderboard or cash value.

The Classic 2D and Caspian workflow covered animation timing, game UI, asset creation, rendering performance and visual QA. The character sheet review covered eight headings, north and south hand scale, stride seams and jump contact in the supplied Helia art. No new character approval is implied. Chromium checks covered the eight game scenes at 390 and 1440 pixels and a full pause, viewer jump and resume sequence in every game. Reproduce the latter on a combat-preview static export with `node tools/qa/check_orbit.mjs` and `node tools/qa/check_orbit.mjs --webkit`. Run the JavaScript, release, UI layer and Caspian checks separately. Emulated layouts and C++ parity do not establish physical mobile performance, player retention or Unreal Editor rendering.
