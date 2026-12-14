# Helia 16.10 · World locomotion

[Pack fingerprints](helia-v1610.json) · [Browser observations](evidence/helia-v1610-browser.json) · [Previous reference](helia-v169.md)

![Helia animated in eight headings across walk, run and sprint](evidence/helia-v1610-motion.webp)

Each column shows one heading. All rows advance together for pose comparison at 2× runtime resolution. In play, distance determines phase. The build uses the existing 3.4, 6 and 6.4 world units per cycle.

## Authoring and integration

The face, hair, shirt and belt come from Helia’s own verified 160 px world-walk sheet under `sources/helia-v16-rebuild`. The joint paths, projection and clothing details are authored in `stride_cycle.py` and `helia_v1610_motion.py`. A periodic curve drives foot reach, clearance and shoe roll. Two equal-length leg segments resolve the knee. Each arm counters its leg. Left-facing projection swaps the near side to keep the same anatomical foot in front through direction changes.

All 24 cycles use a single pose sequence per heading and gait. Six world quality profiles sample that sequence into their own palettes. Reversible starts, stops and speed changes reuse matching regions of the atlas. The existing player, movement simulation, collision, jump and input settings stay in place. Side-view world routes share the east and west cycles.

After Hours and Café Rush still use the original two movement speeds. While the run action is held, Helia’s avatar uses the shared locomotion thresholds on normalized stick travel. At 75% it shows run, at full travel it shows sprint. Sprint starts above 86% and ends at 76% to avoid flicker. Releasing run returns control to the model’s walk or idle state. The avatar never writes to collision, score, noise or tray balance.

| Consumer | Verified path |
| --- | --- |
| Open World, After Hours, Café Rush | Full-body world atlas, runtime on emulated phone and detail on desktop |
| Boss Arena Practice | Existing whole-body combat path, both directions and recovery. Combat move timing stays separate. |
| Café Critters, Coffee Crash, Café Drift | Selection and portrait rendering |
| Dino Run | The dedicated 16.9 JSON and WebP are byte-identical, including both directions, slide and handoffs |

## Measurements

On the 88 px runtime atlas, the largest vertical change of the top visible pixel between neighbors, including 31 → 0, fell from 5 to 1 px for walk, 7 to 2 for run and 9 to 2 for sprint. The measurement uses alpha above 32 over all eight headings. The measurement describes frame continuity. All 4,608 world poses across six profiles have one connected silhouette at this threshold, including diagonal pixel neighbors. The build rejects even a single detached pixel in these Helia cycles. This check is specific to Helia’s ground movement. Characters with intentional detached elements require a separate inspection of the body layer.

| Decoded texture | 16.9 MiB | 16.10 MiB | Limit MiB |
| --- | ---: | ---: | ---: |
| lite | 5.37 | 5.27 | 6 |
| compact | 6.88 | 6.74 | 8 |
| runtime | 17.52 | 16.97 | 18 |
| mobile | 24.36 | 23.58 | 25 |
| desktop, review only | 22.39 | 21.69 | 24 |
| detail | 36.33 | 35.20 | 38 |
| runner | 4.74 | 4.74 | 5 |

The 16.10 replay passed 2,236 clip checks, 1,536 heading cases and 1,480 transitions. Browser QA on Chromium 158 covered all eight games at 390 × 844 with touch emulation and 1440 × 900 with keyboard input. The evidence identifies the exact source and offline release. The project’s router, threejs-scene-setup, create-game-assets and game-feel guidance informed the inspection, native-scale review, pose timing and separation of visuals from physics.

## Reproduce from demian

Use the locked Node and Python art dependencies and a Chromium installation.

```sh
python3 tests/test_character_generation_gate.py
VITE_DEMIAN_COMBAT_PREVIEW=1 npm run build:static -- --helia-v16-10-preview
python3 tools/check_helia_v1610.py --site _site
DEMIAN_QA_HELIA_ASSETS=_site/assets/characters/helia node --test tests/js/HeliaMotionContinuity.test.js
VITE_DEMIAN_COMBAT_PREVIEW=1 DEMIAN_QA_SITE=_site npm run test:helia:browser
```

New or rebuilt installed world packs are checked against the 32-pose standard. Existing packs retain their historical evidence. Independent art review, physical iOS and Android measurements and Ranked authorization remain separate decisions.
