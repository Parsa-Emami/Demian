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

## Motion and expression revision for Practice

[Technical record](cqa-01/helia-performance-17.json) extends the pinned classic renderer without changing the source sheet, five views, physical contacts, gameplay timing, textures, or owner decision. The new acting poses keep both wrists at their authored endpoints. Win, impact and defeat use separate eyes, brows, mouth, shoulder height and head pitch. The arena draws the complete outcome over the guardian outro without adding gameplay or playback inputs. Runner outcomes render before the results overlay.

At 32 matched phases, the mean Euclidean distance between run and sprint at the two wrists and two ankles rose from 0.449 to 2.505 local units facing south and from 0.472 to 2.463 facing north. The profile remains 3.856. The lower bound in the regression measures separation, not artistic approval. The trailing hair and cloth settle over the authored stop and combat intervals. Reduced motion removes the secondary oscillation, swing lean and contact burst.

Generate the standalone recognition test with `node tools/helia19/buildRecognitionStudy.mjs /tmp/recognition.html` in the same optional Canvas environment as the turnaround check. Open locally at default scale. Each of twenty different participants should see the seven silent trials once. They see the options only after each clip. North and south use the same presentation rate for both speeds. The output counts each condition separately and requires at least 17 correct per condition. This tests single exposures at a fixed phone size, not actual in-game timing. The page has no network calls, identifiers or saved responses. Leave it open until the facilitator records the aggregate results. An automated interaction check is not participant evidence.

For field observations, start a capture with `?deviceQa=1` on a real device. The exported `practiceVisits` section counts active round models during the capture, excluding arena tutorials, playbacks, ready screens and open world. It records observed runtime faults and browser errors. The same browser profile stores only the version, first observed UTC day and day-one/day-seven observations in `demian.qa.practice.v1`. A version change starts another series. Missing return data is unknown. A capture cannot detect every process kill or prove retention. Keep real-device evidence subject to the existing PR07 field review.

Before enabling another character, verify the supplied sheet for that specific subject. The gate rejects identical archived references or classic textures copied from another character. Existing render sources and historical portraits do not establish an approved new sheet or authorize a new cast.
