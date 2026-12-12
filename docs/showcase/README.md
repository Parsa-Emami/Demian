# Demian: a one-minute café arcade tour

**Practice preview only.** Demian is a mobile-first café arcade: explore a pixel-art café, try short single-player games, and replay to improve. This is not a live multiplayer game or a ready-to-run paid café competition.

[Play the public Practice preview](https://parsa-emami.github.io/Demian/) · [Mobile playtest feedback](https://github.com/Parsa-Emami/Demian/discussions/239) · [Official release gate](https://github.com/Parsa-Emami/Demian/issues/117)

![Real Open World desktop gameplay capture: pixel-art café and movement controls](../../demian/docs/cafe-walkthrough/desktop-main.png)

## Open the standalone landing page

From the repo root, run `python3 -m http.server 8080 --bind 127.0.0.1` and open `http://127.0.0.1:8080/docs/showcase/`. The landing page is a static presentation, not a replacement for the Pages entry point. If a local walkthrough video has not been built, you can still read the timed tour and play the game separately.

## Build the captioned, 60-second walkthrough

Requires Bash and FFmpeg with libx264 and subtitles filters (including libass). From the repo root:

```sh
bash docs/showcase/render-walkthrough.sh
```

This writes `docs/showcase/walkthrough.mp4`. The HTML page loads it when supplied. The audio-free video uses English captions embedded into the picture and also has a visible transcript on the page. It uses **archived browser QA footage and screenshots**, not a capture of the current production build, a physical-phone test, or a product-capacity test.

| Time | Scene | Repository capture |
| --- | --- | --- |
| 0:00–0:08 | Demian: a café arcade in your browser | [Open World desktop](../../demian/docs/cafe-walkthrough/desktop-main.png) |
| 0:08–0:20 | Explore the café; each visit starts in Practice | [Open World desktop](../../demian/docs/cafe-walkthrough/desktop-main.png) |
| 0:20–0:30 | Open the map to get your bearings | [Open World phone-width map](../../demian/docs/cafe-walkthrough/phone-390-map.png) |
| 0:30–0:42 | A Boss Arena run from browser QA; Practice only | [Combat QA capture](../../demian/docs/combat-universe/acceptance/evidence/desktop-match.webm) |
| 0:42–0:52 | Mobile-width view with on-screen controls | [Open World phone-width main](../../demian/docs/cafe-walkthrough/phone-390-main.png) |
| 0:52–1:00 | Try Practice. Ranked and real rewards are not part of this demo. | [Open World desktop](../../demian/docs/cafe-walkthrough/desktop-main.png) |

Capture provenance: files checked on source [`eb99484`](https://github.com/Parsa-Emami/Demian/tree/eb9948405a657b4149c2b9d79c7f7585d686659a); [Open World QA](../../demian/docs/cafe-walkthrough/README.fa.md). The archived Boss Arena clip shows an automated browser verification run, not today's game build or an independently observed café match. Artwork remains subject to the project's [asset license terms](../../demian/docs/licenses/ASSET-LICENSES.md).
