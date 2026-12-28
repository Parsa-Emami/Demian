# Prism · Classic 2D Practice

The fixed-step simulation owns movement and collision. Canvas 2D owns the game frame. Dino Run can draw the established Caspian C++ poses through WebAssembly. A new Three.js pass can light the completed frame on WebGL2. The browser animates shell elements independently. The [actor review](acting.md) describes the two original sheets and contact checks. The [score register](score.json) still covers the lobby and every game.

## Playback

Cinematic (سینمایی) is the default in نور و رنگ for new profiles, settings without a valid finish, and reset. Existing automatic (خودکار) and classic (کلاسیک) selections survive an upgrade. Players can change the finish independently of sprite density.

The lobby light falls behind the player and controls. The floor reflection shares the player's foot anchor. Covers and loading screens carry the chapter accent. Before each session starts, including an in-place restart, the renderer sets the direction and two colours of the stage light. A static CSS layer covers only the drawing surface. This keeps the first visible frame, board games with cached art and offline sessions lit without an extra simulation step or asset request. The standalone Caspian preview uses the same Dino Run colours.

After a playable frame the browser can request a WebGL2 context. The renderer imports Three.js only after checking the adapter. The shader sharpens fine ink edges, separates shadows and highlights, adds reflected light near the floor and rolls off the corners. The shader and CSS share one palette for each game. A short dissolve connects the two treatments when motion is enabled.

| Player or device condition | Presentation |
| --- | --- |
| Classic, high contrast, forced colours, performance quality, disabled colour grade, Save Data or 2G | Original Canvas presentation |
| Reduced motion | Static lighting with no reflection or shader transition animation |
| Cinema on 3G or a recognised software adapter | Static stage lighting |
| Unsupported context, missing shader module, context loss or at least 12 slow samples in a 36-frame window | Cinema keeps its static layer. Automatic returns to the original Canvas. |
| Automatic | Tries the shader only at high detail with sufficient pixel density and connection speed |

A launch closes a previously expanded character sheet before showing the level. This keeps the opening view clear and releases movement input. The application releases pending loads and GPU resources when the scene ends. A new stage invalidates any late import from the previous session.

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

The launch update applies the studio lighting, shader programming, game feel, UI, save systems and performance guidance. Chromium showed each palette at session start and on the first playable frame, before creating a graphics context. The WebGL2 comparison uses SwiftShader with the optional adapter identification extension hidden in that test page. It checks colours, orientation, dimensions and GL errors against the same Canvas frame. Reloading with normal adapter identification verified the software fallback. The suite also exercised resize, context loss, a refused context, disposal and preference persistence. Desktop and phone layouts use browser emulation. Physical phones and Unreal Editor remain unverified.

The Open World slide check now advances the real runtime at its fixed step between keyboard or touch events in Playwright. It still requires all seven rendered poses and restores the frame loop on exit. A separate local stress check with a 340 ms stall captured all seven poses in all eight directions for keyboard and emulated touch. A missing pose still failed the assertion.

Run from the application directory after the static build.

```sh
export DEMIAN_QA_SITE=_site
node --test tests/js/StageFinish.test.js tests/js/ChapterMotion.test.js tests/js/rendering2d/ScenicMotion.test.js
node tools/check_lazy_pwa_manifest.mjs
node tools/qa/check_stage_finish.mjs
node tools/qa/check_scene_graphics.mjs
node tools/qa/check_prism_acting.mjs
node ../engines/Caspian/Tests/characters.mjs
node ../engines/Caspian/Tests/showcase.mjs
npm run test:helia:browser
```
