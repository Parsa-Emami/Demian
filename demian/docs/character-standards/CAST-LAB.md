# Classic cast studies · 3.48.1

This offline review covers all 23 legacy subjects outside the Classic pair plus Rez. The lab pairs each source view with a moving Canvas 2D study. It writes no files into the game, loads no remote assets and makes no roster, collision, unlock or approval changes. Helia and Hannaneh stay out of the candidate list.

## Run locally

From the inner `demian/` directory, use the project's Node version, installed npm dependencies, ImageMagick with WebP support and the matching sibling `playable/` export.

```sh
node tools/cast/build.mjs
node --test tests/js/ClassicCastLab.test.js
node tools/cast/check.mjs
```

Open `storage/app/qa/cast-3481/index.html` directly in a browser. The builder also accepts an output HTML path and an optional Practice directory as positional arguments. Pass the same HTML path to the browser check. Set `DEMIAN_BROWSER_EXECUTABLE` to a local Chromium executable if Playwright's browser is unavailable. The check saves desktop and phone captures, a cast comparison and a PNG export beside the lab.

Select a character, motion family, action and direction. The transport repeats single actions for comparison, including attacks normally played once. Pause and step with the arrows or scrub individual exposures. A reduced-motion preference starts playback paused and suppresses secondary movement. The joint overlay shows the fitted limbs, collar and hip. PNG export omits the guide and background, uses eight columns at most and preserves the reference cell and pivot. The JSON payload retains named slots, timing and loop metadata. PNG rows alone cannot carry all that information.

## Art and timing

[Subject registration](../../tools/cast/subjects.mjs) records the source path, crop, chin, gaze, directional order, outfit and accessories for each study. Negar, Mojtaba, Rez, Zohre, Darya and Arsal use the newer turnarounds. The other eighteen use their own archived v14 sheets. The lab extracts eight views in S, SE, E, NE, N, NW, W, SW order. A negative source slot indicates a reflected view where the archive lacked that facing. The original source and layout SHA-256 digests, normalized strip dimensions, encoded bytes and digest travel with each study.

The studies use source faces, individually fitted clothing, anatomical left-wrist accessories and independently drawn secondary details. The torso, arms, legs and footwear move on the existing joint paths. The lab compares both released world and runner catalogs and checks the [3.42.0 timeline digests](cqa-01/classic-pair-3.42.0.json) before it builds.

| Motion family | Directional clips | Named exposures |
| --- | ---: | ---: |
| World | 376 | 4,226 |
| Dino Run | 76 | 708 |
| Combat and directional jump | 84 | 1,574 |

These are inspectable draft rigs. Reflected views, hair and wing edges, limb overlaps, expression drawings and secondary details need individual art review. The lab preserves named timing for blinking and reactions. It does not supply new hand-drawn facial expression sheets. A successful export or browser smoke test grants no production acceptance. Follow the [sheet-to-game review](SHEET-TO-GAME.fa.md) separately for each proposed promotion, including the original reference pair, all required devices, contacts, transitions, facial acting and game captures.
