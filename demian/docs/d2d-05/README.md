# D2D-05 · One camera for the Open World café

Use **F** to switch between the room overview and character follow. In follow mode, turn the wheel over the canvas or pinch with two fingers to zoom between 82% and 125%. **R** returns to the current character at the default scale. Map zoom stays independent. Browser shortcuts such as Ctrl+wheel remain available.

## How the camera follows

OpenWorldGame and OpenWorldPixelRenderer share a single CameraController. The controller extends PixelCamera2D. The project camera and scene guidance informed the split between fixed-step movement, interpolated presentation and disposal. The Open World scene now draws directly to Canvas 2D. The optional FBX inspector still has a separate 3D view.

- The actor and camera read the same interpolated ground pose. Jumps and idle animation do not lift the camera. Movement stays aligned with the floor axes at every zoom.
- An elliptical dead zone absorbs tiny changes. Velocity anticipates travel by up to 145 ms. Lead is limited to the smaller of 1.1 world units and 6.5% of the shorter usable view dimension. Reversals and braking dissipate it faster.
- The projection blends zoom and position in screen space. A switch of actor or a move over four world units clears the previous lead and snaps to the destination. Reduced motion disables predictive lead and cuts directly to the new frame.
- At standard sizes the nominal 3.75-unit body occupies 90 CSS pixels at default zoom. The renderer measures the objective and touch controls on layout changes. A short viewport can reduce scale to fit seven ground units. The bounded margin around the café lets the garden show while keeping the actor inside the frame near walls.

## Reproduce

From the demian directory, run the camera regressions and serve the exported practice site.

```sh
node --test tests/js/D2DArchitecture.test.js tests/js/open-world/*.test.js
python3 -m http.server 4342 --bind 127.0.0.1 --directory _site
```

In another terminal run the browser check. Set DEMIAN_BROWSER_EXECUTABLE if using a local Chromium binary. Repeat with --reference against a separately served 3.8.0 build and a separate output directory.

```sh
node tools/d2d/check-camera.mjs --url http://127.0.0.1:4342/ --out /tmp/demian-camera
```

The harness steps Chromium's clock, moves with keyboard or stick, checks the inverse projection, blends into overview, zooms both ways, resets, relocates to a save point and resizes. It disables player contact with other actors on the test aisle so NPCs cannot change the camera trace. The full run writes six PNGs per profile. Two sample frames are retained here.

The 30, 60 and 120 Hz tests compare identical motion at common timestamps. They bound divergence to four CSS pixels through a sprint, reversal and stop. These are simulated update frequencies. Software-rendered Chromium with touch emulation cannot establish physical Android or iPhone frame rates, GPU behavior or production availability.

## Browser results

Practice build 3.9.0 · a2fd2ae2 · 9f921c90f8d2e897

The same input sequence had no visible zoom effect on [3.8.0](reference-3.8.json). The [3.9.0 trace](camera.json) records effective zoom relative to the default 24 CSS pixels per world unit. Idle drift measures movement over 320 ms after a 1.12 s settling period. Landscape used reduced motion.

| Profile | 3.8 zoom in | 3.9 zoom in | 3.9 zoom out | 3.9 idle drift in CSS px |
| --- | ---: | ---: | ---: | ---: |
| desktop | 1.000× | 1.241× | 0.948× | 0.000139 |
| portrait | 1.000× | 1.250× | 0.820× | 0.000093 |
| landscape | 1.000× | 1.250× | 0.820× | 0.000001 |

[Portrait at the entrance](portrait-start.png) · [Landscape after a pinch](landscape-zoom.png)

- [Café replay](spatial-parity.json) compares the same geometry, navigation, routes and motion with 3.8.0.
- [Character replay](character-parity.json) covers 26 characters. The isolated runner test disables obstacles.
- [Open World sessions](open-world-browser.json) exercise four viewports, map, quick save, character follow and disposal.
- [Runtime sessions](runtime.json) cover eight games on desktop and touch.
