# Rally lighting for Classic 2D

Practice • 27 December 2026

The twelve studies from the supplied Rally example are adapted to Demian’s painted scenes. The game loop still owns position, camera framing, hits, input and score. The renderer reads the interpolated scene. It adds relief, light and reflections to the environment before painting the players and foreground. The last pass touches four corners covering 16.56% of the viewport. The HUD stays independent.

Open «جلوه‌های تصویر» in Settings for individual switches and a master switch. New profiles start with all twelve enabled. Reset restores the defaults. The selected bits persist locally when storage is available. The comparison URL `?rally=off` starts with just these additions off. `?city=off` also disables the earlier City lighting. Turning off one layer keeps the others usable. Cached scene keys include the lighting revision. Reduced motion, Save Data and performance mode continue to take priority over optional animation and costly detail.

| Control | Implementation and where to look |
| --- | --- |
| Noise | Four periodic value-noise octaves. Inspect the wood floor and stone entry while crossing a room. |
| Normals | Wrapped central differences in the 64 × 64 height field give seam-free lighting across tiles. |
| Roughness | Separate wood, stone, metal and ice finishes break up bright patches on the floor, rail and mirror. |
| Occlusion | Small contact shadows at the support foot, furniture bases, counters, lamps and moving tray. |
| Sky | A 64 × 28 log-encoded light probe from the supplied HDR sky fills the terrace arch and runner panes. Day and night use different exposure. |
| Shadows | Skewed casts and a second soft silhouette under the moving actor. Furniture and window shadows stay on the ground. |
| Reflection | A clipped, depth-faded terrace mirror follows course progress. Wet floors reflect the actual animated pose with broken ripples. |
| Scattering | Warm translucent light at pane edges and lamp pools, cooler fill at night and a second tint along the existing character mask. |
| Particles | A fixed trail history with up to 60 droplets in Drift, grounded foot sprays, slide debris and boss sparks. |
| Volumetric | Two cached beam textures integrate 30 jittered fog samples per texel. Window transforms and lamp placement shape the beams. |
| Motion | Reprojected floor bands follow camera displacement. Tray and runner speed drive short rail and floor streaks. The actor sprite and controls stay sharp. |
| Grade | Highlight spill, filmic roll-off and sRGB transfer on the linear sky, plus warm and cool edge falloff and dithered corners. Reduced motion holds the grain still. |

On displays above one million drawing pixels, the motion pass samples two 4.8% edge strips. The soft cast and rim use bilinear sampling in a saved canvas state. Sprite detail is restored before painting the body. A partially visible skyline starts two pixels inside the covered floor boundary.

Café Drift exercises all twelve controls in one moving scene. Open World, Dino Run (Caspian and fallback), Boss Arena and the two lantern presentations use layers that fit their cameras. Café Rush and After Hours use the shared actor path and light their stations and circuits. Coffee Crash and Café Critters cache the light around the boards so it cannot wash out tokens or labels. Static boards have no artificial speed blur. There is no physics displacement, second 3D camera, depth-buffer pass, per-frame pixel readback or additional runtime dependency. The character sheets, left-hand watch, foot pivots, stride, capsule and approved references remain intact.

## Reproduce the sky

The build uses the checked-in probe. To regenerate it, extract only the embedded Radiance file from the supplied archive without running the HTML. From `demian/` with the locked dependencies installed, run the following in a temporary working environment.

```sh
python3 - /path/to/rally-skill.zip <<'PY'
import base64, pathlib, re, sys, zipfile
html = zipfile.ZipFile(sys.argv[1]).read('rally/finished-game.html')
data = re.search(rb'"sky.hdr": "data:application/octet-stream;base64,([^"]+)"', html)
pathlib.Path('sky.hdr').write_bytes(base64.b64decode(data[1], validate=True))
PY
node tools/bake_rally_sky.mjs sky.hdr
git diff --exit-code resources/js/game/rendering2d/RallySky.js
```

The baker checks the source SHA-256, decodes it with the installed HDRLoader and averages linear samples. Keep the temporary HDR and example game outside the release.

## Checks

The studio routes for material-maker, shader-programming, effekseer, game-feel, create-game-assets and performance-optimization informed the tile, emission and cache checks. The Classic sheet review and generation gate retain the existing approvals. This change uses native Canvas operations. External authoring tools, physical device performance and an Unreal Editor build remain unverified.

Run `npm run test:js`, `npm run validate:skills`, `npm run validate:ui-layers`, `npm run validate:motion` and `npm run validate:final`. The source run passed 1,429 JS cases and 52 generation gate cases. After building Practice, set `DEMIAN_QA_SITE` to the export and `DEMIAN_QA_REPORT_DIR` to an empty report directory. Run these from `demian/`.

```sh
node tools/qa/check_rally_settings.mjs --webkit
node tools/qa/check_rally_layers.mjs
node tools/qa/check_scene_graphics.mjs
node tools/qa/check_runner_pose.mjs --webkit
node tools/qa/check_caspian.mjs --webkit
node tools/qa/check_helia_continuity.mjs
```

The settings check covered Chromium and WebKit at four viewport sizes. The Drift check compares simulation state against an independent model for 600 fixed ticks. It captures the same frame with each individual switch off and on and checks restoration. In the first browser pass all twelve differences were visible in the pixel comparison. Repeat on the exported build for release evidence. Use the scene check to inspect all eight games on phone and desktop layouts.

## Selection and first frame

A cold phone run crossed the three-second budget while a stationary pointer over a newly opened card started an unrelated game download. Only moving mouse or pen hover, keyboard focus with a visible focus ring and primary presses now signal game intent. A launch press cancels another card’s countdown. On a normal connection, pressing Play starts the selected sprite through the same shared loader used by the selection screen. The eight 120 × 160 WebP previews total 53,802 bytes and ship in the offline core. After 320 ms in the open library, cards request the original covers at low priority. A quick exit cancels the upgrade, and a failed upgrade keeps its preview. Backdrop decode shares an absolute launch deadline. Preloaded plates have up to 1,850 ms from launch, while the terrace starts in the renderer and can use up to 2,400 ms from launch. The overview before the character manager exists draws the café directly. The first playable camera still paints the complete scene and active sprite. The launch timing, network throttling and acceptance threshold are unchanged.
