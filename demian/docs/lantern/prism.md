# Prism · Classic 2D Practice

The fixed-step simulation owns movement and collision. Canvas 2D owns the game frame. Dino Run can draw the established Caspian C++ poses through WebAssembly. A new Three.js pass can light the completed frame on WebGL2. The browser animates shell elements independently. The [actor review](acting.md) describes the two original sheets and contact checks. The [score register](score.json) still covers the lobby and every game.

## Playback

In settings, نور و رنگ selects automatic, cinematic or classic rendering. Automatic mode requires a playable frame and a high detail profile. The optional module loads after the initial scene. A full-screen pass samples adjacent colours to recover fine ink edges, applies a separate highlight and shadow palette per game, and softens light around bright surfaces. It uses the original drawing buffer size. Menus and touch controls stay on their original layers.

Save Data, 2G, high contrast, performance mode and disabling the colour grade keep the Canvas presentation. Automatic mode also avoids 3G and recognised software adapters. It drops the extra pass after at least 12 slow samples in a 36-frame window. An unsupported context, missing module, shader failure or context loss exposes the original canvas. Returning to the menu disposes the context. Cinematic mode allows a manual trial on software graphics or a balanced profile.

## Visual review

| View | What to look for |
| --- | --- |
| Lobby and results | Letter strokes, staggered cover art, loading seal, short screen-edge reveal and score. Reduced motion skips the cues. |
| Open World | Overhead shadows and narrow steam curls behind the actors. |
| Dino Run | A balloon crosses the harbour. The character picks up a warm rim and a cool reflected edge. |
| After Hours | Brief pulses trace powered circuits. |
| Café Rush | The brass lid lifts when the drink, cake or pair is ready. |
| Coffee Crash and Café Critters | Pairs of silk moths decorate the edges of the play area. Static board art stays cached. |
| Café Drift | Check that the distant balloon and runway reflection move together. |
| Boss Arena | The moths frame the lamps. Watch the eyes during the first part of a strike. |

## Verification

The local routing and studio guides informed the Caspian and Three.js integration. The Effekseer, Material Maker, Pixelorama, Jolt, game feel, UI, shader, asset authoring and performance references informed the Canvas effects, subject registration and reduced-motion behaviour. Runtime dependencies are unchanged.

Chromium rendered all eight WebGL2 palettes through SwiftShader. The browser comparison samples both surfaces during the same draw and checks colour differences, orientation, dimensions and GL errors. It also exercises context loss, a refused context and disposal. A separate Canvas review covered all eight games at 390 × 844 and 1440 × 900. C++ and shared simulation checks ran locally. Physical phone performance and the Unreal Editor texture HUD remain unverified.

Run from the application directory after the static build.

```sh
export DEMIAN_QA_SITE=_site
node --test tests/js/StageFinish.test.js tests/js/ChapterMotion.test.js tests/js/rendering2d/ScenicMotion.test.js
node tools/check_lazy_pwa_manifest.mjs
node tools/qa/check_stage_finish.mjs
node tools/qa/check_scene_graphics.mjs
node tools/qa/check_prism_acting.mjs
node ../engines/Caspian/Tests/characters.mjs
```
