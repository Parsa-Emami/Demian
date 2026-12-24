# Caspian character art and motion review

The two paintings are independent candidates for the unranked Dino Run test. Each was generated with Higgsfield nano_banana_3 from the corresponding original sheet. Both transparent source exports measure 1752 × 2336. The 512 × 1024 game textures and their digests are in [the content manifest](content.sha256).

## Helia

- Sheet in the repository at `demian/sources/helia-v1615/helia.webp`, SHA-256 `a0a0055590c81cf24ec3b3faa0eba02c673f1a2fe7079c575f72c28667875a8e`.
- Higgsfield job `e0a2fcb0-11bd-4a92-8f31-0dd6061435e3`, original export SHA-256 `c02a9dd222b291cab77845e0d5b944d7e280251bd365809738a0fad6f2be1dbb`.
- Short brown waves, gold pendant and belt, wide black trousers, platform shoes and a single watch on her anatomical left wrist remain visible. Her hands rest at her sides. The score crop preserves the face and hair.

## Hannaneh

- Sheet in the repository at `demian/sources/hannaneh-v17/hannaneh.webp`, SHA-256 `d90355b05536363e2e9ce6f11ed71ab05bf3835d10e9a7bd8a072f5cc7d72717`.
- Higgsfield job `23dbeb96-f821-46ef-a61b-39ddbf3a214d`, original export SHA-256 `b933634e9382164b2e651a6870dce87b86d38467e079f57babe76e71d2a46500`.
- The blonde front locks frame the dark bob. Her ribbed cowl, joined hands, fitted trousers and lace-up boots distinguish her silhouette. The front locks and face still read in the score crop.

## Directional art and motion

Each five-view sheet was generated from that character’s own Higgsfield painting with nano_banana_3. The 4096 × 1024 exports are preserved in the editor review kit. The repository stores optimized heads and game-ready assets.

| Character | Directional job | Original export SHA-256 | Three-quarter eye anchor |
| --- | --- | --- | --- |
| Helia | 52e00a81-1922-4781-8ca1-caf512b185bd | c49c257b08752a7eea9923796a3179160a12d957b1d54ebd8d6abf6351aabaab | 161, 184.5 |
| Hannaneh | 9e8c4c60-5d9d-4fe2-979c-137767e3e42f | e7945b7d2b07edbcf7bce0db9a5b8e4315aa7ab098bbd3a04b4bf4b5a8dd0cd8 | 142, 168 |

The five unique views supply eight directions through the existing directional renderer. Each character has separate view order, collar masks and face placement. The new hair and faces fit the character's own Classic body and clothing. The original full-body paintings appear in the lobby and selection. Existing rigs, expressions, hand movement, timing, pivots and collision rules remain unchanged. The running art uses the 3.23.0 movement reference and the original 0.50, 0.94 pivot. The final eleven rows at each contact are carried over from the approved frame.

## Rebuild and compare

From engines/Caspian with the web dependencies installed, ImageMagick, Playwright Chromium and the shared scene WASM in Saved, run

```sh
node Tools/directional.mjs
node Tools/bake-motion.mjs
cp Saved/Directional/*.webp Art/Compiled/
cp Saved/Directional/*Motion.png Content/Run/
sha256sum Content/Run/*.png > Reports/content.sha256
node Tools/publish.mjs
node Tools/publish.mjs --check
node Tests/motion.mjs
```

After the static export, run the following from the same directory.

```sh
node Tests/showcase.mjs
node Tests/characters.mjs
cd ../../demian
node tools/qa/check_runner_pose.mjs
node tools/qa/check_runner_pose.mjs --higgsfield
node tools/qa/check_caspian.mjs
node tools/qa/check_caspian.mjs --higgsfield
```

## Scope and checks

The 2D art, motion, game controls, browser presentation and Unreal adapter were reviewed together. Every populated 192 × 192 frame differs from the original. Alpha bounds at the lower edge are unchanged in all 348 frames. Maximum shifts of the left, top, right and bottom edges were 0, 0, 1, 0 pixels for Helia and 3, 3, 1, 0 for Hannaneh. The web atlases match the visible PNG pixels and all alpha values. The native simulation parity run covers 270,939 steps in 28 rounds.

The browser checks cover both characters on desktop and emulated phones, the eight orbit directions, five playable appearances and three portrait roles, data saving and missing resources. Compare the standalone preview against its `?classic` mode, or launch Unreal with `-ClassicCast`. The new art is a review candidate. Owner acceptance, Unreal Editor, packaged Win64, Unreal Wasm and physical phone tests are pending.
