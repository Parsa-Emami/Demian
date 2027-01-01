# Caspian character art and motion review

## Active Helia runner

The [browser renderer](../../../demian/resources/js/game/rendering2d/MeshRunner.js) and both Caspian atlases use the same fitted poses, Mesh2Motion samples and [Classic turnaround](../../../demian/public/assets/classic/helia/17.0/turnaround.webp). The live renderer covers 708 exposures, including slide transitions. Caspian bakes 174 east-facing frames into each atlas at 192 × 192 pixels per cell. The alternate Motion atlas uses a double-size intermediate canvas. Helia keeps the 0.50, 0.94 pivot. Her previous frames supply only the foot contact height. The baker rejects clipped poses and corrections larger than four pixels.

The [content manifest](content.sha256) records the selection and runner textures. The [combat manifest](combat.sha256) records the two 526-frame arena bakes from the shared pose renderer.

### Rebuild Helia

Run these commands in `engines/Caspian` with the web dependencies, Playwright Chromium and ImageMagick installed. The targeted publisher verifies the other shipped files against the manifest and reuses them.

```sh
node Tools/bake-motion.mjs --helia
cp Saved/Directional/Helia.png Saved/Directional/HeliaMotion.png Content/Run/
sha256sum Content/Run/*.png > Reports/content.sha256
node Tools/publish.mjs --helia
node Tools/publish.mjs --check
node Tests/motion.mjs
```

## Historical candidate art

The two paintings below were independent candidates for the unranked Dino Run test. Each was generated with Higgsfield nano_banana_3 from the corresponding original sheet. Both transparent source exports measure 1752 × 2336. Their identifiers document the archived artwork.

### Helia

- Sheet in the repository at `demian/sources/helia-v1615/helia.webp`, SHA-256 `a0a0055590c81cf24ec3b3faa0eba02c673f1a2fe7079c575f72c28667875a8e`.
- Higgsfield job `e0a2fcb0-11bd-4a92-8f31-0dd6061435e3`, original export SHA-256 `c02a9dd222b291cab77845e0d5b944d7e280251bd365809738a0fad6f2be1dbb`.
- Short brown waves, gold pendant and belt, wide black trousers, platform shoes and a single watch on her anatomical left wrist remain visible. Her hands rest at her sides. The score crop preserves the face and hair.

### Hannaneh

- Sheet in the repository at `demian/sources/hannaneh-v17/hannaneh.webp`, SHA-256 `d90355b05536363e2e9ce6f11ed71ab05bf3835d10e9a7bd8a072f5cc7d72717`.
- Higgsfield job `23dbeb96-f821-46ef-a61b-39ddbf3a214d`, original export SHA-256 `b933634e9382164b2e651a6870dce87b86d38467e079f57babe76e71d2a46500`.
- The blonde front locks frame the dark bob. Her ribbed cowl, joined hands, fitted trousers and lace-up boots distinguish her silhouette. The front locks and face still read in the score crop.

### Directional art

Each five-view sheet was generated from that character’s own Higgsfield painting with nano_banana_3. The 4096 × 1024 exports are preserved in the editor review kit. The repository stores optimized heads and game-ready assets.

| Character | Directional job | Original export SHA-256 | Three-quarter eye anchor |
| --- | --- | --- | --- |
| Helia | 52e00a81-1922-4781-8ca1-caf512b185bd | c49c257b08752a7eea9923796a3179160a12d957b1d54ebd8d6abf6351aabaab | 161, 184.5 |
| Hannaneh | 9e8c4c60-5d9d-4fe2-979c-137767e3e42f | e7945b7d2b07edbcf7bce0db9a5b8e4315aa7ab098bbd3a04b4bf4b5a8dd0cd8 | 142, 168 |

The five unique views supply eight directions through the directional renderer. Each character has separate view order, collar masks and face placement. Hannaneh's motion bake carries over the final eleven rows at each contact.

## Candidate review and comparison

Run the unfiltered baker to compare the archived candidates in `Saved/Directional`. Both paths use Helia's current Classic turnaround and produce identical Helia PNGs in the same Chromium build. Leave the historical Hannaneh candidate in `Saved`. Her regenerated bounds differed from the primary atlas by up to 14 pixels in this environment, beyond the three-pixel registration limit. The active Hannaneh atlases remain unchanged.

```sh
node Tools/directional.mjs
node Tools/bake-motion.mjs
cmp Saved/Directional/Helia.png Content/Run/Helia.png
cmp Saved/Directional/HeliaMotion.png Content/Run/HeliaMotion.png
```

After the static export, run the following from the same directory.

```sh
export DEMIAN_QA_SITE="$PWD/../../demian/_site"
node --test Tests/comparison.mjs
node Tools/compare.mjs
node Tests/showcase.mjs
node Tests/characters.mjs
cd ../../demian
node tools/qa/check_runner_ink.mjs
node tools/qa/check_runner_pose.mjs
node tools/qa/check_runner_pose.mjs --higgsfield
node tools/qa/check_caspian.mjs
node tools/qa/check_caspian.mjs --higgsfield
```

## Scope and checks

The maximum shifts between the primary and Motion atlases at the left, top, right and bottom edges were 1, 1, 1, 0 pixels for Helia and 3, 3, 1, 0 for Hannaneh. All 348 frames kept their foot contact. The native simulation parity run covers 270,939 steps. The comparison tool replayed 9,836 C++ drawing operations in Chromium over 64 samples at 1280 × 720 and 390 × 844, with both characters and both motion settings. The maximum per-frame mean runner color difference was 0.83 on a 0–255 scale.

The browser checks cover desktop and emulated phones, data saving and missing resources. Owner acceptance, Unreal Editor, packaged Win64, Unreal Wasm and physical phone tests remain pending.
