# Practice 3.22.1 · Frame time, startup and touch

The simulation runs at 60 ticks per second. A rendering callback can process up to five ticks. Its default time allowance now follows that limit. The earlier 45 ms cut-off discarded 3.25 seconds at 15 callbacks per second and one second at 20 over a ten-second run. The same test now completes 600 ticks at both rates. The tests cover 12 through 144 callbacks per second, pause, re-entry and the combined time and step limits.

All eight games enable a bounded recovery window. After a short stall the clock can hold up to five ticks of time and spend spare capacity in subsequent frames. Work still never exceeds five ticks per callback. Pausing, hiding the page, losing the rendering surface or changing games clears pending time. A gap of 250 ms or longer cannot create a catch-up burst beyond the current frame.

At 10 callbacks per second the simulation is deliberately bounded to 500 ticks in ten seconds. The other 100 ticks of time are either discarded and counted once or held in the recovery window, up to five ticks. These tests measure simulation progress. The display frame rate still depends on the device.

## Boss Arena

The classic path verifies the shared turnaround, joint data, both directional layouts and midpoint mappings before entry. The fight and replay reuse this pack. A bounded surface draws the current pose using the original geometry, pivot, timing and expression. It omits the faint underlying raster layer. Invalid or unavailable classic artwork keeps the full atlas path available. The offline pack retains those fallback assets.

The first entry screen and the first running combat frame are separate milestones. The budget starts at the trusted press on a game card. The test presses Start as soon as the control is visible and reachable, then requires a positive simulation tick, a presented canvas frame, the active battle HUD and a hidden loader. The initial page-to-menu measurement has its own budget. User decision time is outside the measurement.

## Reproduce from the demian directory

Use the standard static-export art pack and Playwright browsers for this project. The Practice export has combat enabled and the production API disabled.

```sh
export VITE_DEMIAN_COMBAT_PREVIEW=1 DEMIAN_ARCADE_API_URL=''
npm run build:static -- --helia-v16-18-preview
npm run test:ci
node tools/check_loading_budget.mjs
node tools/check_phase6_step30_startup.mjs
node tools/combat/check_boss_arena.mjs
node tools/combat/check_arena_latency.mjs --engine chromium
node tools/combat/check_arena_latency.mjs --engine webkit
node tools/combat/check_arena_touch.mjs
```

Run timed jobs separately. The budget checks two cold and two warm launches per game on each of two viewports. Chromium uses uncompressed local HTTP, 8 Mbps down, 2 Mbps up, 80 ms latency and a 2× CPU slowdown. Every measured launch and environment must be below 3,000 ms. The repeated arena check uses 20 fresh contexts per phone size and reports nearest-rank p95. WebKit is a separate unthrottled compatibility run.

The touch check uses 100 two-finger gestures per size, alternating direction. It requires a legal strike during movement, one command, a matching accepted tick, a drawn strike and released controls. With `?gameplayQa=1`, inspect `window.demianGameApplication.gameplayQuality.lightTouches()` for down, registration, consumption, acceptance and draw times, buffer state and rejection reasons. Only the most recent 256 records remain in memory. The trace is disabled during ordinary play and replay.

The broader mobile combat check verifies charge cancellation, then starts the chained movement, strike, dodge and jump gestures in a fresh seeded Expert round. The reversal requires leftward displacement and the end of hit stun. Facing left alone could satisfy the old condition during the guardian's knockback, when a dodge could expire before the player regained control.

The browser profiles provide laboratory evidence. Repeat the cold-launch and simultaneous-input checks on a physical Android phone and iPhone before making device-specific performance claims. Physical scanout, live CDN latency and ranked play are outside these tests.

The review applied the project's performance optimization, game feel and character motion guidance to the launch path, input timing and frame-by-frame pose checks.
