# Demian

**A mobile-first café arcade: play short single-player games in a pixel-art café.**

[Play the unranked demo](https://parsa-emami.github.io/Demian/) · [راهنمای فارسی](README.fa.md) · [Developer guide](demian/README.md) · [Share playtest feedback](https://github.com/Parsa-Emami/Demian/discussions/239)

**Status: public Practice preview.** The demo does not run the production API or offer official competition and real rewards. Demian is not live multiplayer: the competition design compares verified runs asynchronously, so players do not have to be online together.

<img src="demian/docs/cafe-walkthrough/desktop-main.png" alt="Open World practice scene showing the café interior and on-screen movement controls" width="720">

*Source-controlled capture from the [café walkthrough](demian/docs/cafe-walkthrough/README.fa.md); the current demo may look different.*

## Start playing

Open the demo on a phone or desktop. Pick **Dino Run** to jump and slide past obstacles, or **Open World** to explore at your own pace. Retry a practice run without signing in. The [standard game catalog](demian/resources/js/game/catalog/GameCatalog.js) includes Open World, Dino Run, After Hours, Café Rush, Café Critters, Coffee Crash, and Café Drift. Some published builds expose experimental modes separately.

### Run the preview locally

**Prerequisites:** Git, Python 3, and a modern browser. No PHP, database, or production credentials are required for the checked-in practice build.

```sh
git clone https://github.com/Parsa-Emami/Demian.git
cd Demian
python3 -m http.server 8080 --bind 127.0.0.1 --directory playable
```

Open [http://localhost:8080/](http://localhost:8080/) and choose **Dino Run → Practice**. A useful smoke check is to start a run, reach the result screen, then retry. This does not test the live backend. For source changes, use Node.js 24 and `npm ci` from `demian/`; see the [build and validation commands](demian/README.md#build-and-validate) for Pillow-dependent asset checks and static export.

## Architecture and technology

```text
Practice:     GitHub Pages or localhost → static PWA → browser game loop
Competition:  separate deployment → Laravel API → replay validation → database
```

| Layer | Source and implementation |
| --- | --- |
| Game | [Game catalog](demian/resources/js/game/catalog/GameCatalog.js) · JavaScript, Canvas 2D, three.js-backed simulation and collision |
| Web delivery | [Frontend manifest](demian/package.json) · Node.js 24 / Vite 8 · [PWA manifest](playable/manifest.webmanifest) |
| API | [Versioned route definitions](demian/routes/api.php) · Laravel 13 / PHP · [Composer requirements](demian/composer.json) |
| Persistence | MySQL for the backend; [backend CI](.github/workflows/arcade-backend.yml) covers SQLite and MySQL |

Keeping Practice static makes it easy to try the game without provisioning a backend. In configured competition environments, server-side replay validation and ownership checks are the authority for verified scoring; a browser-local practice result is not a verified score or reward. Read the [security and identity design](demian/docs/gameplay/PHASE_09_SECURITY_IDENTITY_FRAUD.fa.md) and [deployment boundaries](demian/docs/gameplay/PHASE_10_CPANEL_PRODUCTION_ARCHITECTURE.fa.md).

## Tests, performance, and release gates

- **Frontend:** from `demian/`, run `npm ci` and `npm run test:ci`. See the [developer guide](demian/README.md#build-and-validate) for release validation and the [Actions history](https://github.com/Parsa-Emami/Demian/actions) for Playwright and build evidence.
- **Backend:** see the [PHPUnit CI workflow](.github/workflows/arcade-backend.yml) for dependency setup and disposable databases. The manifest requires PHP 8.3 or newer; the [staging acceptance plan](demian/docs/gameplay/PHASE_11_FINAL_QA_GO_NO_GO.fa.md) specifies PHP 8.4 for both web and CLI.
- **Load-test evidence:** the [isolated 100-client CI run](https://github.com/Parsa-Emami/Demian/actions/runs/48934572294) passed on PHP 8.4 and disposable MySQL 8.4. See the [workflow and artifact scope](demian/docs/production/PR09_LOAD_SECURITY_ACCEPTANCE.fa.md). This verifies that CI scenario, not 100 live players or cPanel capacity. Do not run traffic tests against the public Pages demo.

A workable demo does not establish production availability, physical-device acceptance, verified leaderboards, or coupon and reward readiness. Follow the [release roadmap and go/no-go criteria](demian/docs/gameplay/PHASE_11_FINAL_QA_GO_NO_GO.fa.md) and [open release gate](https://github.com/Parsa-Emami/Demian/issues/117) for the work that remains.

## Contribute, support, and license

Maintained by [Parsa Emami](https://github.com/Parsa-Emami). For a gameplay report, include the build, device, browser, steps, and expected vs. actual behavior in the [playtesting discussion](https://github.com/Parsa-Emami/Demian/discussions/239). For a code change, link the relevant issue and include a focused test or reproduction note in the pull request. Report vulnerabilities privately through the [Security tab](https://github.com/Parsa-Emami/Demian/security); do not include player identifiers or credentials in public reports.

[MIT license](LICENSE). Third-party assets and dependencies retain their own [license terms](demian/docs/licenses/ASSET-LICENSES.md).
