# D2D-02 · Pure 2D architecture contract

GameApplication composes GameRegistry, GameRuntime and Runtime2DAdapter. The adapter verifies the live services once at startup. Each game receives a frozen contract2D profile. The kernel under resources/js/game/runtime/d2d only consumes semantic values and numeric geometry. It has no scene, document, storage, network or platform dependency.

| Owner | Contract |
| --- | --- |
| Platform | The registry controls availability and lazy loading. The lobby, identity, score validation, rewards and persistence stay outside rendering and the kernel. |
| Runtime | One GameRuntime owns the fixed 1/60 s clock, overload policy, input polling, suspension, error handling and render cadence. The adapter samples once per fixed update and preserves the router's consumePresses flag. |
| Input | The profile carries action names and axis, hold, press or release modes. The router owns devices and remapping. Axes are finite in [-1,1]. Only true activates a button. Foreign contexts yield neutral input. MENU and PAUSE use their own action lists. |
| Replay | The game model owns the seed, rules and replay timeline. Replay validation never consumes display timestamps, frame counts, interpolated poses or session IDs. Ready screens can sample input before a round begins. |
| Motion | World2D stores the foot contact on x,z with separate nonnegative lift. CharacterRenderState samples the current model and copies the prior pose before a step. Only presentation interpolates. A displacement over four units snaps to the new pose. |
| World | CollisionWorld and NavigationService own scoped queries and grids in world units. Static cafe geometry remains the FBX-derived layout. Controls and physics never use rounded screen coordinates. |
| Camera | Projection maps x,z to logical x,y about viewportWidth / 2 and playfieldCenterY. Pixel snapping is optional at output. Unprojection of a rounded pixel has half a pixel of uncertainty per axis. Camera follow, insets and zoom remain game-specific. |
| Assets | CharacterVisualService owns pack loading, cancellation, release and memory limits. The platform promotes the selected critical sprite before a switch. Games own preload failure handling and scope disposal. |
| Renderer | The current shared-canvas2d-pixel adapter owns availability, logical dimensions, beginFrame and present. A replacement must provide the same lifecycle and monotone presentedFrames counter. Canvas objects and textures stay on the presentation side. |

## Registered spaces

| Space | Games | View |
| --- | --- | --- |
| world | Open World, After Hours, Café Rush | Ground plane and game-specific camera |
| runner | Dino Run | Side view and model ticks |
| grid | Coffee Crash | Board with cached background |
| table | Café Critters | Table with cached background |
| track | Café Drift | Track view |
| arena | Boss Arena | Preview only, subject to the existing build flag |

A completed start or restart allocates a fresh session after the shell transition, before the loop resumes. Pause preserves that session. Menu and disposal clear it. A failed launch uses the existing switch rollback and menu cleanup. The local runtime2D.snapshot() returns a copy with the game, profile, session ordinal, sampled ticks and successful render callbacks that advanced the presentation counter. Cached boards may stay at one presentation while ticks continue. These counters contain no raw input or account data and are unsuitable for scoring or performance certification.

## Verification

Run from demian with the locked dependencies. Run node --test tests/js/D2D*.test.js and npm run test:ci. The Vite parser checks local dependencies transitively in the kernel, model, simulation, replay, collision and navigation modules. Existing Three.js imports are explicitly scoped to legacy files. Removing those model dependencies belongs to D2D-03 and vector consolidation to D2D-04. This phase preserves the existing animation and art references.

Serve an isolated combat-preview static build. Run node tools/d2d/check-runtime.mjs --url http://127.0.0.1:4290/ --out runtime.json for desktop and emulated touch. Run the D2D-01 capture scripts against each release into separate world and arcade directories. Run node tools/d2d/compare.mjs AFTER SITE for the original baseline and append BEFORE for the previous release. Run node tools/d2d/baseline.mjs with --verify and --compare in a full checkout.
