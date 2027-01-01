# Demian

[Lantern Rooftops](playable/roofline.html) is an unranked climbing course for the same 29 characters. Use the arrow keys to move or climb, Space to jump, Shift to walk and P to pause. Touch controls are available on screen.

Demian is a mobile-first café arcade by Parsa Emami. Explore a pixel-art café, try short single-player games, and replay them to improve your run. Competition is asynchronous; Demian is not a live multiplayer game.

[Play the browser preview](https://parsa-emami.github.io/Demian/) · [راهنمای فارسی](README.fa.md) · [Development guide](demian/README.md) · [Mobile playtest feedback](https://github.com/Parsa-Emami/Demian/discussions/239)
The [ensemble Practice build](playable/play.html) includes Boss Arena alongside the seven café games. Serve the playable directory over HTTP. Press P or open the character tile for all 29 choices. See the [cast guide](demian/docs/character-standards/CAST-LAB.md) and [motion prompts in Persian](demian/docs/character-standards/ENSEMBLE.fa.md).


## Start playing

Open the preview on a phone or desktop and start **Dino Run** in practice mode. Jump over obstacles, slide under hazards, and try another run. For a slower introduction, start with **Open World** and explore the café.

The standard [game catalog](demian/resources/js/game/catalog/GameCatalog.js) defines seven games: Open World, Dino Run, After Hours, Café Rush, Café Critters, Coffee Crash, and Café Drift. Some preview builds can also expose experimental modes.

## Run the preview locally

From the repository root, serve the checked-in [static preview](playable/index.html) over HTTP:

```sh
python3 -m http.server 8080 --directory playable
```

Open [http://localhost:8080/](http://localhost:8080/) in a modern browser. The static practice path does not require a Laravel API or database. If you'd rather build from source, see the [development and validation commands](demian/README.md#build-and-validate).

## Technology

| Layer | Implementation |
| --- | --- |
| Browser game | JavaScript, Canvas 2D, and three.js-backed character simulation and collision |
| Frontend build | Vite and Node.js 24; static export with a [PWA manifest](playable/manifest.webmanifest) |
| Backend | Laravel 13 with PHP 8.3 and MySQL; backend CI also covers SQLite |
| Verification | JavaScript and Playwright frontend checks; PHPUnit backend checks |

See the source manifests for [frontend dependencies](demian/package.json) and [backend requirements](demian/composer.json), and the [GitHub Actions runs](https://github.com/Parsa-Emami/Demian/actions) for verification at a particular commit.

## Character design

[Helia in 3.18.4](demian/docs/character-standards/cqa-01/helia-3.18.4.json) is the owner-approved visual and motion reference. Follow the [sheet-to-game workflow](demian/docs/character-standards/SHEET-TO-GAME.fa.md) for every new character and redesign, using that character’s own sheet.

## Preview and production are separate

GitHub Pages serves a playtest preview, not the production Laravel API. A working preview or a passing build does not establish live backend availability, verified leaderboards, coupon or reward readiness, physical device acceptance, or production capacity. Record the build, device, browser, and steps if you encounter a problem, and share it in the [mobile playtesting discussion](https://github.com/Parsa-Emami/Demian/discussions/239).

[MIT license](LICENSE). Third-party assets and dependencies retain their own [license terms](demian/docs/licenses/ASSET-LICENSES.md).
