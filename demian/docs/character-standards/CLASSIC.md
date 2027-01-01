# Classic characters in Demian

The [Helia family reference](cqa-01/helia-family.json) applies to all playable characters and selectable appearances. Helia defines the Classic sheet, style and motion. Hannaneh is the finalized second reference for fitting that performance to an individual face, body and costume. Align both at their shared 164 cm height and support point. The wider trousers on Helia and the narrower boots on Hannaneh should remain distinct without moving the planted sole. Follow [§63.26](DCS-V16-ULTIMATE-MASTER-PROMPT.md) for each new sheet or change.

The [paired Practice review](sheet-reviews/cinematic-duet.md) covers the shared movement and material pass in 3.42.0. Use the same input sequence for both subjects and export the two atlases separately.

For future designs, use the [3.42.0 technical measurements](cqa-01/classic-pair-3.42.0.json) and the [comparison procedure](SHEET-TO-GAME.fa.md). The reference identifies the release and the earlier sheet capture separately. Each texture entry records width, height, encoded bytes and SHA-256. The generation gate checks the original sheets, released Classic textures, subject-specific anchors and a separate review for each redesign. The JavaScript test compares named poses to their playback order, including repeated holds and interpolated steps. The offline sheet comparison also checks page dimensions, recorded bounds and PNG hashes across exports from one build. Keep the two original subjects in the comparison when adding another.

For Pixelorama, retain ordered names and holds through export. For Caspian, compare left and right combat at identical simulation ticks before transforming coordinates. Keep the grid pivots separate from collisions. These checks do not certify an Unreal render, physical-device performance or artistic acceptance.

The owner selected [Helia in Demian 3.23.0](cqa-01/helia-3.23.0.json) as the movement and sprite reference across all eight games. Match her contact phase, frame cadence, reaction timing, facial acting and secondary motion. Draw each subject from their own supplied sheet. New art requires a separate [sheet review](SHEET-TO-GAME.fa.md).

Render playable characters through Canvas 2D in every game. The gallery must work with WebGL disabled. Maintain high visual detail by default, readable silhouettes at phone scale, explicit player preferences, grounded feet and fixed-step simulation. The scene inspector and collision geometry are separate from character presentation.

## Helia in motion

Practice keeps Helia and Hannaneh in Classic 2D even when an older URL requests illustrated art. Helia uses [grounded locomotion](sheet-reviews/helia/ground.md). The earlier [flight experiment](sheet-reviews/helia/flight.md) is archived. The world, runner and combat use the original collision positions. Keep her shadow at the support surface during jumps. Preserve Hannaneh’s own Classic sheet while matching Helia’s cadence, grips and grounded motion.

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

## Hannaneh

The [supplied sheet](../../sources/hannaneh-v17/hannaneh.webp) defines the espresso bob, pale front locks, dark rib knit, fitted jeans and lace-up boots. The [view record](../../sources/hannaneh-v17/layout.json) identifies the inferred rear quarter and mirrored directions. Keep the original posture, sleeve widths and grounded feet through a turn. Her special is Insight Boost.

From `demian/`, rebuild the classic masters with `node tools/helia19/buildHannanehClassic.mjs`, then the six world sheets and Runner with `node tools/helia19/buildHannaneh.mjs`. Set `DEMIAN_HELIA_1618_PACK` to the verified seven-profile motion reference, including desktop. The compiler uses the same optional Canvas environment as the turnaround checks. It reads Helia’s clip timings and joint coordinates, paints Hannaneh’s own artwork and updates the candidate seal. Keep this seal separate from production activation.

Compare the [sheet and browser captures](sheet-reviews/hannaneh/comparison.webp) at equal scale. To repeat, prepare a review draft as in the sheet workflow and use `node tools/qa/check_sheet_routes.mjs http://127.0.0.1:8080/ hannaneh` against a running static export. It drives fixed-step input through the game in fresh Chromium contexts and records 24 movement and stop pairs per mode. Refresh the evidence digests only after checking the new captures. The recorded 390 × 844 emulation selected detail normally and lite in Save Data. Both passed. The [review](sheet-reviews/hannaneh/review.json) records implementation checks, without claiming physical-device or independent art approval.

## Matching the approved performance

Parsa requested the same head angle and physical performance as Helia for every rebuild on 2026-12-23. Keep Helia's approved art and simulation untouched. Each subject supplies its own drawings and eye landmarks.

1. Run `node tools/helia19/measureRunner.mjs --check` with the Canvas dependency and verified reference pack. The offline tool checks both Helia 16.9 hashes before reading the crown, wrist positions and facing of each exposure. The shared table contains 708 measurements and no texture pixels. Only regenerate after reviewing reference changes.
2. Use `ClassicRunnerMotion` for live and baked frames. Resolve each named exposure in the 96-pixel cell. Use the reference gaze and a three-quarter view on rightward runs. Arm and leg targets use the measured wrist positions, authored foot paths and constrained joint lengths. Use the original world and combat joints, including 768 intermediate world anchors. Register art in the subject and painter registries.
3. Register the eye midpoint of the three-quarter slot in the browser test. Run `node tools/qa/check_runner_pose.mjs --webkit` against the exported Practice site. It uses identical fixed-step input, suppresses obstacle encounters, and compares actual canvas transforms, gaze, sampling, pivot, displayed size, ticks and bounds. The four sampled actions are run, sprint, jump and slide. The live sample reaches seven jump frames. Unit checks cover all eight.
4. Review the supplied sheet beside mobile and desktop action captures. Run `node tools/qa/check_hannaneh_games.mjs`, the sheet route check, the generation gate and the loading budget. For rollback restore the complete previous source and matching playable export together. The previous Hannaneh release is 3.24.0 at 95ecff14.

The project router and character asset workflow informed the rig and per-frame checks. Browser emulation and automated comparisons do not confer independent art or physical-device approval.

## Unreal character art

Use the [Caspian studio and publishing workflow](../../../engines/Caspian/README.md) for every new or rebuilt subject. Preserve the subject’s own reference, pose timing and reviewed Classic art across the lobby and games. The Dino Run projection uses a dedicated 192 px exposure for each of the 174 motion slots. Run the studio file test, publish integrity check and both browser runner checks. Verify eye line and planted feet through the same cycle in the classic fallback and the integrated scene. Record real Editor and device checks separately.
