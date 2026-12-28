# Lantern · Practice 3.39.0

This Classic 2D pass uses the studio routing, character art, level design, game UI, audio and performance guides. See the [cast and sheet checks](characters.md) and [instrumental cue register](score.json). The archived Helia reference and the active two-character roster remain intact.

## Art direction

| View | Detail to check |
| --- | --- |
| Lobby and selection | The skyline frames the active portrait. Each cover launches its game directly. The question mark opens a keyboard-accessible guide. |
| Open World | The café chart and miniature share projected paths and landmarks. Warm window light falls across the salon. |
| Dino Run | The beacon, vault and edge light follow the coastal palette. Check the sole and shadow through both halves of a stride. |
| After Hours | Circuit trim highlights the routes on the dark floor. |
| Café Rush | Branches and reflected light frame the stations. |
| Café Critters and Coffee Crash | The board uses decorative edge details and a small reactive portrait, leaving the central clues and pieces readable. |
| Café Drift | The terrace skyline and horizon sit behind the playable lane. |
| Boss Arena | The glass rosette sits behind the fighters. The optional pack with its music occupies 2,061,164 bytes under the existing 2 MiB limit. |

## Music and fallback

A gesture starts the lobby track. Each game requests its own loop and keeps the decoded buffer across a pause. The prior procedural game bed remains available on Save Data, slow connections or a failed fetch. Each offline game pack includes its own score. The register records source and delivered checksums, peak levels, duration and the equal-power join for each original Sound recording.

## Local verification

From the application directory, use the same release export throughout the browser checks.

```sh
export DEMIAN_QA_SITE=_site
node tools/check_lazy_pwa_manifest.mjs
node tools/qa/check_lantern_score.mjs
node tools/qa/check_caspian.mjs
node tools/qa/check_scene_graphics.mjs --software
npm run test:helia:browser
node tools/combat/check_boss_arena.mjs
```

The Chromium review covered phone and desktop layouts across all eight games. The runner comparison covered 708 source exposures and 122 registered floor contacts. The world grounding check recorded no gaps across 832 samples in each of normal and Save Data modes. Local browser evidence does not establish hardware frame rates, Unreal Editor output or production readiness. To roll back, restore the matching source, asset manifests and playable tree from the preceding Practice merge together.
