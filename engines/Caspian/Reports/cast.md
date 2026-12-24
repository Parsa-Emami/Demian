# Caspian selection art review

The two paintings are independent candidates for the unranked Dino Run test. Each was generated with Higgsfield nano_banana_3 from the corresponding original sheet. Both transparent source exports measure 1752 × 2336. The 512 × 1024 game textures and their digests are in [the content manifest](content.sha256).

## Helia

- Sheet in the repository at `demian/sources/helia-v1615/helia.webp`, SHA-256 `a0a0055590c81cf24ec3b3faa0eba02c673f1a2fe7079c575f72c28667875a8e`.
- Higgsfield job `e0a2fcb0-11bd-4a92-8f31-0dd6061435e3`, original export SHA-256 `c02a9dd222b291cab77845e0d5b944d7e280251bd365809738a0fad6f2be1dbb`.
- Short brown waves, gold pendant and belt, wide black trousers, platform shoes and a single watch on her anatomical left wrist remain visible. Her hands rest at her sides. The score crop preserves the face and hair.

## Hannaneh

- Sheet in the repository at `demian/sources/hannaneh-v17/hannaneh.webp`, SHA-256 `d90355b05536363e2e9ce6f11ed71ab05bf3835d10e9a7bd8a072f5cc7d72717`.
- Higgsfield job `23dbeb96-f821-46ef-a61b-39ddbf3a214d`, original export SHA-256 `b933634e9382164b2e651a6870dce87b86d38467e079f57babe76e71d2a46500`.
- The blonde front locks frame the dark bob. Her ribbed cowl, joined hands, fitted trousers and lace-up boots distinguish her silhouette. The front locks and face still read in the score crop.

## Scope and checks

The paintings have longer limbs and a smaller head relative to the body than the Classic sprites. Keep them in the selection and score layers only. The original 174 motion exposures per actor retain the 3.23.0 movement reference, including contact timing and the 0.50, 0.94 anchor. There is no new directional sheet or owner acceptance in this change. To evaluate the previous art, use `?classic` on the standalone page or launch the Unreal game with `-ClassicCast`.

The review covered 2D character art, animation continuity, player controls, browser rendering and the Unreal C++ host. The generation gate and Hannaneh sheet check passed. The paired Chromium comparison matched 79 draws over 536 steps for desktop and emulated phone layouts. The shared C++ checks covered both heroes, scene transitions and portrait placement. The Practice launch test verified each selection, switching, replay and recovery from missing artwork. The standalone file also ran with browser networking disabled. Unreal Editor, packaged Win64, Unreal Wasm and physical phone tests are pending.
