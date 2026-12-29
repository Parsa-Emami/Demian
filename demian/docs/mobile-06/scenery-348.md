# Practice 3.48.0 scenery

| Scene | Where the new detail lives | Cost control |
| --- | --- | --- |
| Open World | Brass and enamel under the save compass, moving leaf shadows at skylights | One 384 × 384 inlay and one 336 × 196 leaf stamp per active Canvas context |
| Dino Run | Light through the windows and a moving canal beneath the track | Two small light plates, one 744 × 268 waterfront and the existing arch tile. All below-track art is clipped around gaps |
| After Hours | Power-dependent relay lenses and circuit edges | Shared lens sprites and the existing circuit pass |
| Café Rush | Espresso and pastry stations at the map coordinates | Small cached counter sprites and existing service labels |
| Café Critters | Gilded botanical frame, saucers, light on the conservatory table | Static inline vector art and the existing scene state |
| Coffee Crash | Glazed ingredient tiles and folded pastry layers | Static CSS and SVG using the existing tile grid |
| Café Drift | Reflected sunset on a mosaic road and petals at two depths | Cached perspective painting and at most twelve petals |
| Boss Arena | Engraved dial and floor perspective aligned to the court | Reuse the backdrop with a 2.6 million pixel ceiling for the extended plate |

The Classic player sheets, animation tables, timers, pivot, collision, scores and input rules are unchanged. The additional movement follows the existing motion preferences. No new remote assets or dependencies are needed. Arcade benchmark retries have the same wall-clock allowance as the runner for results and relaunches. They still require 900 seconds of active play.

## Verification

The performance optimization and Game Studios QA planning and evidence review guides informed the work. Run the JavaScript suite, character generation checks, Classic comparison, skill validation, bundle and PWA checks. Check the runner poses in both layouts. For a visual comparison use the same date, seed, viewport, character, quality and simulation step. Wait for loaded salon art and the Caspian runner. Test normal and reduced-data play separately. Inspect each [timing result](device-lab.md) independently of the build result. Software timings do not measure phone displays, battery, heat or native Unreal rendering.

To roll back, restore the complete 3.47.1 source and matching Practice package together. Keep the compatibility manifest and its retained files together.
