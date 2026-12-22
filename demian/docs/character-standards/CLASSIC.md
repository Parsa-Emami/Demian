# Classic characters in Demian 3.22.0

Render playable characters through Canvas 2D in every game. The gallery must work with WebGL disabled. Maintain high visual detail by default, readable silhouettes at phone scale, explicit player preferences, grounded feet and fixed-step simulation. The scene inspector and collision geometry are separate from character presentation.

## Helia 17.0

Use the [supplied sheet](../../sources/helia-v1615/helia.webp) and [technical revision](cqa-01/helia-classic-17.json). Match the wavy dark bob, warm brown highlights, brown eyes, small pendant, ribbed black top, silver belt hardware, wide charcoal trousers and dark shoes. The watch belongs on the anatomical left wrist. Restrict cinematic inspiration to lighting, expression and material separation. The original Demian sheet defines the character.

Five new views cover the front, front three-quarter, profile, back and rear three-quarter angles. The last is inferred from the sheet. Use mirrored pairs for eight headings and place asymmetric details by limb. The new key art also supplies the lobby and close-up. Rebuild the three runtime WebPs with `node tools/helia19/buildClassic.mjs` using ImageMagick. Review output bytes before updating any pin. Existing signed-off imagery and pre-change renderers are preserved separately.

Keep world 16.18 contacts at 0 and 16 of 32 plus the in-between poses. Preserve the 0.50/0.94 pivot, original authored attacks and Dino Run 16.9 body cycle. Apply the new head at the trimmed frame center in Dino Run. In world motion, drive hair and garment response from the cycle while leaving the hitbox unchanged. The high-detail turnaround is shared in memory. Art loading failures must preserve gameplay with the 16.19 or underlying art. Revert the presentation and rebuild the entire release together to roll back.

## Every new character or redesign

Use [the per-character workflow](SHEET-TO-GAME.fa.md) and the subject's own uploaded sheet. Record its hash, palette, facial landmarks, anatomy, movement references and any inferred angles before approval. Keep separate art for each subject. Include classic artwork in the sheet review. Helia's three pinned images have their own check in `tools/approved_helia.py`. Preserve the owner's existing decision. A technical pass conveys no new art acceptance.

Run the generation gate against the base SHA. Test the live build in normal and Save Data modes. Compare both wrists at north and south contacts, check opposite foot contacts and loop seams in all headings, measure the rendered size after transitions, then verify every applicable game, offline use and rollback. With the optional canvas QA dependency, use `node tools/helia19/checkTurnaround.mjs` for current art, `--legacy` for the previous texture and `--without-turnaround` for fallback. The standard export rebuilds motion. For repeated local exports, an existing complete 16.18 pack may be supplied in `DEMIAN_HELIA_1618_PACK` only if every file matches the recorded SHA-256.

Real-device review, owner acceptance, competition and production authorization are separate decisions.
