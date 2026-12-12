# Source art generation provenance

Generated via ImageGen using owner-supplied Zohre art as the identity reference and the repository's Helia source pose sheets as the motion and style templates. All eleven raw outputs were then independently registered as 160px isolated cells. Source input hashes, output hashes, cell bounds and scale are in the new layout.

## Turnaround

Production sprite art for original Demian game. Image 1 is the EXACT 4-column by 2-row Helia pose and artistic style template; image 2 is the Zohre identity reference only. Redraw all eight sprites in the exact same positions, facing directions, body scale, head-to-body ratio, foot baseline and poses as image 1, but make them Zohre from image 2: dark chocolate brown shoulder-length wavy hair with bangs, warm brown eyes, red V-neck knitted sweater over a small ivory folded collar, charcoal straight trousers, black loafers. Hands visible at sides as appropriate. Zohre's face must stay distinctly her own. Keep the sophisticated crisp compact arcade pixel clusters, dark outlines, focused top-left lighting and slender chibi proportions of the Helia template. The canvas should be a landscape 2:1 aspect ratio, exactly 4 equal columns x 2 equal rows. Eight individual full-body sprites. In reading order S, SE, E, NE, N, NW, W, SW. True transparent alpha background, no labels, no text, no board, shadows, FX or extra elements. Use centered sprites exactly one per slot with generous gutters and no overlap. Every drawing fresh, no Helia costume or belt.

## Motion boards

Sprite asset sheet for original Demian game. Image 1 gives the EXACT Helia motion pose and slot template; image 2 is the approved visual target for Zohre, her red sweater, ivory collar, charcoal trousers, black loafers, shoulder-length chocolate brown wavy bangs and face. Redraw every sprite from scratch as Zohre using the art style and body proportions of Image 1, with the distinct identity and outfit of Image 2. Layout precisely [BOARD]. One sprite in each template cell in same reading order, exact grid aspect ratio and centers, no missing cells, no doubled sprites. MATCH Helia pose silhouette, contact point, camera, body proportion, height and orientation per cell; make Zohre's face consistent, not Helia's face, no belt, no tucked shirt, red knit and collar. Crisp arcade pixel art clusters, no fake pixel filter, no blurred shadows, no non-character pixels, no halo, no labels, no scenery or lines, true fully transparent alpha gaps and background, no baking shadows. Keep each sprite independently isolated with generous padding. Preserve uniform character scale across sequence including compressed poses. Do not enlarge low action sprites to fill their cells.

| Board | Exact layout instruction |
|---|---|
| world-walk | 6 columns × 6 rows (36 sprites), in row order S, SE, E, NE, N, SW, preserve each walking gait pose and leg contact |
| world-gait | 4 columns × 8 rows (32 sprites), row order S,SE,E,NE,N,NW,W,SW, preserve every run/sprint posture and exact limb sequence |
| world-air | 4 columns × 5 rows (20 sprites), rows S,SE,E,NE,N, columns takeoff, rising, tucked apex, landing impact |
| world-low-social | 5 columns × 5 rows (25 sprites), rows S,SE,E,NE,N, columns crouch, crawl, seated slide, open-palm wave, raised fist victory |
| world-crawl | 4 columns × 8 rows (32 sprites), rows S,SE,E,NE,N,NW,W,SW, each row the four crawling key poses on hands and knees |
| action-keys-v166 | 5 columns × 8 rows (40 sprites), rows S,SE,E,NE,N,NW,W,SW, columns brace, low seated slide, dodge, greeting, salute |
| runner-east | 6 columns × 4 rows (24 sprites), strict right-facing original poses: first two rows running gait, third row crouch and jump cycle, fourth row transition/slide/hit/victory |
| runner-east-sprint | 6 columns × 2 rows (12 sprites), all right-facing fast sprint, preserve each distinct foot contact and arm swing |
| runner-west | 6 columns × 5 rows (30 sprites), strict left facing, first 2 rows running gait, next 2 sprint gait, final row crouch, launch, tuck, landing, low slide, idle |
| runner-slide | 8 columns × 2 rows (16 sprites), upper row right and lower left; very low seated one-hand ground slide, preserve each low posture and exact transition |
