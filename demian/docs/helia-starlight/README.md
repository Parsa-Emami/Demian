# Helia • Starlight 16.19

Demian Practice 3.16.0 • [Source snapshot](https://github.com/Parsa-Emami/Demian/commit/bce8096f6195e219dfc5378b4eacec0881e62884)

![The eight views on the upper row and selected combat poses below](starlight.webp)

## Character and animation

Helia's supplied sheet and the existing [Nocturne art study](../helia-nocturne/README.md) set the proportions, palette and motion goals. The painted bob, layered curls, dark brown eyes, fine chain, ribbing, cuff folds, left wrist watch, metallic buckle and stacked boots carry across the headings. The lobby figure stays intact. The new 688 px portrait appears in the character picker and in Café Critters, Coffee Crash and Café Drift, where gameplay uses a portrait. Open World, After Hours and Café Rush use the animated world actor.

The Starlight edition binds to the versioned 16.18 choreography after the original atlas passes its integrity checks. The build separately records the visual edition in `characterPresentationRevisions.helia`. The draw path uses one active texture crop with a head anchored at the neck in a bounded canvas cache. The face pass preserves silhouette alpha. A cached surface can be redrawn across frames, while a failed material pass keeps the baked body and face. All assets have fixed paths and integrity pins, including the small shared sheet for facial detail. Dino Run keeps its independent 16.9 data, timing and texture.

A cycle uses 32 keyed poses and 32 extra poses per heading for walk, run and sprint. Intermediate joints use a cubic curve limited to the range between adjacent keys. The sampler never extrapolates across a turn or the end of a clip. Playback selects the nearest exposure for a verified adjacent pair. The simulation owns time, acceleration, collisions, jump height and hit windows. The world sheets carry 4,226 named exposures in 2,870 physical crops per tier. Reuse includes common poses between transitions.

## Combat Universe

The former generic side-view fallback remains available if a matched fighter cannot load. Starlight selects a complete, verified set for the requested profile or retries the Lite set. Every pair of pages shares the same scale and pivot. The 39 clips provide 409 original exposures and 309 intermediate poses per facing. Each facing also has 36 directional jump poses and 33 intermediates across vertical, forward and backward travel. Only multi-tick holds with a successor can use the second drawing. Charge previews, the last frame of a one-shot, parry windows, hit timing, skill offsets and the replay timeline remain under the existing combat rules.

| Profile | World cell | Combat cell | Combat reference body | Four combat pages in bytes |
| --- | ---: | ---: | ---: | ---: |
| Lite | 50 | 80 | 56 | 448,532 |
| Compact | 56 | 112 | 78 | 2,008,882 |
| Runtime | 88 | 136 | 95 | 2,636,868 |
| Mobile | 104 | 152 | 106 | 3,102,950 |
| Desktop | Uses Detail | 176 | 123 | 3,849,150 |
| Detail | 128 | 208 | 146 | 4,892,190 |

The highest world sheet measures 3,520 × 3,205 pixels. Its RGBA estimate is 43.04 MiB, slightly above the 40 MiB high-tier cache target. The existing eviction policy permits a single oversize active entry. The Lite world sheet uses 7.13 MiB. Estimates exclude other live references, decoder surfaces, GPU copies and the face and material caches. The offline combat download uses a 14-color indexed Lite treatment and excludes the superseded Helia pages. Other fighters retain their existing packs.

## Reproduction

The art tools use the existing Python motion definitions for numeric poses. The compiler draws independent limbs, faces and clothing offline. It needs the repository's Python art dependencies, Node 24, ImageMagick 7.1.1-43 with WebP and a separate installation of `@napi-rs/canvas@1.2.1`. No runtime dependency is needed. From `demian/` with a checkout containing the 16.18 movement reference in `playable/`, run the following.

```sh
npm install --prefix /tmp/demian-art --no-save @napi-rs/canvas@1.2.1
NODE_PATH=/tmp/demian-art/node_modules PYTHONDONTWRITEBYTECODE=1 node tools/helia19/bake.mjs
node --test tests/js/HeliaStarlight.test.js
VITE_DEMIAN_COMBAT_PREVIEW=1 npm run build:static -- --helia-v16-19-preview
```

The existing 16.18 Practice build switch also enables this presentation. The ranked channel and the independent review gates for character promotion are unchanged. Keep both the atlas index and the WebP hashes with the same build. Re-render after changing a pose, the source art or the palette.

## Verification

The 16.19 art pass uses a locked foot pivot, pose-to-pose spacing, separate fixed-step physics and visual playback, joint-space inbetweens, precomputed directional shading and a bounded material cache. Tests compare movement to the previous release, check the atlas rectangles passed to the renderer and record offline fallback. Reduced motion uses the existing settings path. The engine, collision layout and dependency versions are unchanged.

- [Release audit](audit.json) and [offline pack check](mobile-09-pwa.json). Combat Universe adds 2,083,071 bytes against a 2 MiB allowance. With the shared core the download totals 30,251,172 bytes. A fresh worker installed and opened all eight modes offline.
- [Movement comparison](locomotion.json). The recorded route matched Practice 3.15.0 at all 56 checkpoints in three layouts. The run covered 2,016 fixed steps per layout, 24 heading and gait combinations and 68 contacts. See the [acceleration check](helia-acceleration.json) and [gameplay checks](helia-browser-checks.json) for the retained 16.18 motion contract.
- [Texture coverage](textures.json). Browser decoding verified 22,858 distinct crops for 30,574 named exposures in 29 body sheets across all profiles, plus the 12 head drawings. Each body crop has visible artwork and at least one transparent pixel of separation on all sides.
- [Game surfaces](playtest.json). The game launched each mode with Helia at 390 × 844 and 1440 × 840. [Combat sessions](boss.json) cover live play, replay and directional jumps. [Draw coverage](frames.json) uses the real fighter renderer with a controlled sample for every sheet entry. It checks all 1,574 draws twice, first with online Detail and again after reloading offline with Lite. It also checks the active light attack through the combat simulation.
- [Library and controls](library.json). With an update waiting, the eight-card layout uses four columns on desktop and two on narrow phones. The check verifies the card rectangles, controls, guide, modals and update action at four sizes. The classic seven-card layout retains its wide featured-card assertion.
- The JavaScript suite passed 1,235 tests. The release audit, asset validation, motion checks and static bundle checks passed. The exported Dino Run directory matched the previous release byte for byte.

These captures use software Chromium with emulated viewports. No physical phone measurements, sustained frame-rate guarantee or independent art approval are implied.

![Open World movement](walk.webp)

![Detail combat during a light attack](strike.webp)

![Lite combat after an offline reload](offline.webp)

For the texture and draw tests, serve the combat-enabled static export at a loopback URL and run `node tools/qa/check_starlight_textures.mjs http://127.0.0.1:4388/ /tmp/textures.json` and `node tools/qa/check_helia_starlight.mjs http://127.0.0.1:4388/ /tmp/helia-draws`. For the full checks, run `npm run test:ci`, `node tools/check_lobby_layout.mjs`, `node tools/combat/check_boss_arena.mjs`, `npm run test:helia:browser` and `node tools/check_mobile09_pwa.mjs`.

## Runner launch follow-up • Practice 3.16.1

The [original mobile CI](https://github.com/Parsa-Emami/Demian/actions/runs/50842848238) reported two cold desktop environment draws at 3.29 and 3.32 seconds on the Darya route. The patch postpones closed picker previews, starts the existing café image alongside the runner avatar, and stops a lobby audio transfer if the game starts before playback begins. A score that has already started can resume. All Starlight and Dino Run sheets are byte-identical to 3.16.0.

[Local launch measurements](runner-loading.json) include Darya, the default used by the loading test, and a separate Helia run. The same 8 Mbps network, 80 ms latency and 2× CPU slowdown settings were applied to both builds. The first patch run started alongside other QA. The second ran separately. Darya passed the three-second budget in both runs. Two Helia phone samples exceeded the target in the first run at 3.031 and 3.084 seconds. Both were below three seconds on the separate run. Across all four patched samples per viewport, Helia's cold environment appeared in 2.56–2.66 seconds on desktop and 2.71–3.08 seconds on the phone viewport. This small sample does not establish a hardware guarantee.

The drawer test checked two open and close cycles per viewport. Both started with no preview canvases painted. All 26 became ready on opening and scrolling, and the sampled portrait URLs did not download again on reopening. The patch passed 1,238 JavaScript tests and the [static bundle audit](runner-audit.json).

## Practice 3.16.1 upgrade and rollback

[The merged export](release-3-16-1.json) was rebuilt from [ba4baa8f](https://github.com/Parsa-Emami/Demian/commit/ba4baa8f9ec079d420e84960c76fc7ba1f122be5) with the previous Practice module archive. The resulting PWA release was `f825bee48ede993f`. Chromium with emulated touch at 390 × 844 opened the menu, selected Helia, downloaded the runner pack, upgraded through the update button and returned to the original build. Both the [16.18 baseline](upgrade-16-18.json) and the [16.4 preview](upgrade-16-4.json) restored the prior world texture, retained the selection and passed the Ultimate double jump after upgrade. A separate [offline session](offline-3-16-1.json) started all eight modes, removed all game packs and confirmed the offline fallback.

The old rollover assertion expected every body image to carry a `sprite_rev` URL parameter. Starlight decodes WebP blobs, so the test now compares the bytes supplied to the browser with the body index and the face sheet. It checks the original atlas separately against the motion revision. The URL assertion still covers older sheets. For a 16.18 baseline set `DEMIAN_QA_BASE_SITE` to that exported site and run `DEMIAN_QA_SITE=_site node tools/check_helia_v16_rollover.mjs helia --world-motion`. For a 16.4 baseline add `--runner-motion` because its Dino Run texture also changes.

The local loading suite passed all 76 scenarios on the pre-merge 3.16.1 build. The separate Helia phone samples above still apply. The [ten CodeQL findings on the runner patch](https://github.com/Parsa-Emami/Demian/runs/156938623885) concern Three.js object and buffer UUIDs in the generated FBX inspector. Its contents matched the previous inspector after replacing the eight-character hash of the imported app filename. The scanner settings and the dependency were left intact.

## Detail streaming • Practice 3.16.2

The [previous mobile workflow](https://github.com/Parsa-Emami/Demian/actions/runs/50852294782) passed its three-second loading suite but recorded 2,063 ms for the first Dino Run launch in the separate two-second simulated 4G check. This update addresses that path and delays the full world texture on constrained links.

[Source build](https://github.com/Parsa-Emami/Demian/commit/0d7ee558031ab9456734fec4379f59137718bc35) and [release audit](release-3-16-2.json). The High setting still requests Detail. On a measured slow app download, Helia can start with a 517,374-byte directional sheet, then switch to Detail while preserving the motion clock. The initial sheet uses the Lite animation geometry with a 24-color palette. Fast and cached app loads keep the existing direct path. The selector checks the decoded app size and estimates transfer speed from the encoded bytes, including for gzip responses. Offline packs retain their original Lite art. A missing compression API or invalid compressed asset falls back to the original integrity-checked data.

Dino Run prioritizes the unchanged runner on a slow connection and can fetch the background later. All 37 exported files under the original Helia directory and the 50 existing Starlight files match the previous release. Compressed copies of motion data live in the Starlight directory. The dedicated [upgrade and rollback test](upgrade-3-16-2.json) covers the transition from 16.18 and checks the runner separately.

- [Step 20](startup-3-16-2.json) covers the menu and eight games, followed by three launches in one simulated 4G session. The two-second check applies to each of those three launches.
- [Cold starts](promotion-3-16-2.json) use a fresh Chromium session per game, an HTTP gzip response for the app script, disabled service workers, 80 ms latency and a 1 MiB/s downlink. The probe samples the active actor around its visual replacement while holding D. These separate samples measure the switch to Detail and can exceed the warm-session times.
- [Texture coverage](textures-3-16-2.json) includes the temporary startup sheet. The [fighter draw test](frames-3-16-2.json) repeated 1,574 draws each on Detail online and Lite offline. The JavaScript run with the exported Helia reference enabled passed 1,249 tests. Physical phone performance remains unmeasured.
