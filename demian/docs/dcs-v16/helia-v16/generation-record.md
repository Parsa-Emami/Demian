# Helia V16 source generation

Both batches ran on 2026-12-01 using the built-in OpenAI ImageGen tool, conditioned on the image named in each entry. The tool produced 1536 × 1024 RGBA rasters with four columns and two rows. The tool did not expose a seed or model revision. The output image hashes and normalized frame hashes are in [art-measurements.json](art-measurements.json).

## Neutral turnaround

Input SHA-256 `4008aa0aa7745470339756b000a75ef7798b6dcd3db6b73d49a861e8b4ea7853` from the user-supplied Helia poster. Use the four small turnaround poses for anatomy and proportions. Render eight isolated full-body game sprites at a fixed slightly elevated orthographic camera. Source grid order is S, SW, W, NW, N, NE, E, SE. Keep the large dark brown side-swept waves, warm skin and brown eyes, black long-sleeve ribbed Henley, wide black trousers, rectangular silver belt buckle, silver pendant on a black cord and rounded black shoes consistent. Keep the neutral stance and common standing height. Render at a crisp logical pixel density and use a fixed upper-left light. Leave all frame gutters transparent. Exclude text, labels, dividers, extra accessories, mirrored anatomy, shadow and baked effects.

The normalized [turnaround](pack/source-v16/turnaround.png) uses the runtime order S, SE, E, NE, N, NW, W, SW. Extract each cell from pixels with alpha at least 128 and apply one scale to the batch. Use nearest-neighbor sampling and place the center of the foot support over the same ground point in each 160 × 160 cell. The output feeds the candidate neutral animation and portrait. Independent acceptance is pending.

## South-facing walk study

Input is the front view of the newly generated turnaround. Preserve its hair asymmetry, anatomy, camera, costume and palette. Render eight south-facing walk poses. Use opposite arm swing, hands out of pockets, short strides and gentle weight transfer. The first row moves from right-foot contact to right-leg push-off, with stance acceptance and passing in between. The second row mirrors the gait phase onto the left foot while retaining the character's anatomical asymmetry. Keep every full body within its cell. Exclude markings, effects, shadows and additional accessories. Keep the background transparent.

The output [study playback](south-walk-study.webp) uses a common source scale with eight 110 ms frames. The approximate placement illustrates the gait. Ground contact timing and the loop boundary require animator sign-off before it can replace the existing Open World walk.
