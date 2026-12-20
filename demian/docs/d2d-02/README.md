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

## 3.6.0 practice verification

Source [59bc2adf](https://github.com/Parsa-Emami/Demian/commit/59bc2adfe3d0917e165a6dc42fe960abe043ebd5) produced release `26716bf8710ed20a`. The adjacent reports were collected from that static export. The checked-in playable directory also retains earlier versioned chunks.

The project routing, scene setup and performance guidance informed the single clock, adapter boundary, retained Three.js 0.185.1 integration and cached board checks. Existing collision geometry, animation assets, model timing and renderer ownership were preserved. The 63-path D2D-01 check found zero changes in the protected art and gameplay groups. CharacterRenderState and PixelCamera2D now delegate the same arithmetic to World2D.

| Check | Observed result |
| --- | --- |
| JavaScript | 1,142 tests passed, zero skipped. Separate run of 39 release, atomic bundle and Helia continuity checks passed against the export. |
| Source validation | 77 project guides and 207 pinned files verified. Motion, UI layers, cafe presentation, final and Phase 8 checks passed. |
| Assets and PWA | 699 runtime references validated. Six retained generations, eight entry/game files, lazy game styles, Helia 16.18 and offline manifest checks passed. |
| [Session checks](runtime.json) | All eight games launched, entered gameplay, advanced, paused and exited on desktop and emulated touch. The board and table tests resize the viewport to trigger a real presentation. |
| [Open World](open-world-browser.json) | All four layouts passed movement, streaming, discovery, camera switching, save and cleanup checks. Rapid scripted travel can temporarily stack notifications over the scene. |
| [Darya](darya-browser-checks.json) | Passed at 390 × 844 and 1440 × 900. The prior [mobile build](https://github.com/Parsa-Emami/Demian/actions/runs/50637251356/job/156249589891) could release the key after a simulation change before a matching canvas draw. Reproduced on 3.5.0. The probe now requires a matching draw for each walk and crawl heading. The stronger probe passed on both releases. |

Software-rendered Chromium 158 used the practice roster and combat preview. Captures and counters establish behavior only. Real Android and iPhone performance, independent art review, live ranked submission and commercial acceptance remain unverified.

## Comparison with previous practice releases

The [3.4.0 baseline](comparison-3.4.0.json) and [3.5.0 comparison](comparison-3.5.0.json) passed for five scenarios totaling 652 recorded frames per release. Against 3.5.0, the largest sampled position differences were 0.00013 world units for desktop Helia, 0.0411 for portrait Helia, 0.0543 for landscape Mojtaba and 0.1327 for After Hours, rounded up. Dino Run differed by at most one tick with the same final obstacle count. The comparison checks the motion samples and recording integrity. Particle placement and video bytes can vary between runs.

All 40 Python character and trace tests passed. The [mobile touch report](mobile-touch-qa.json) covers six scenarios including two simultaneous touches, cancellation and rotated hit targets. The character controls probe selects the practice jump action explicitly so the mode and lesson buttons cannot start a different session.
