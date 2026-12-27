# Helia • Classic Practice 3.38

The technical candidate uses the approved identity, left wrist and reference poses. Keep the 3.18.4 decision and the 3.23.0 movement reference. Review the rendered result independently before any new art sign-off. The rollout covers Practice. Ranked, scoring, collision, saves and roster activation are unchanged.

## Shot and motion review

The camera follows from a closer desktop framing and leaves room above a jump. Phone framing retains the walking scale. The simulation owns height, direction and contacts. Drawing uses the most recent pose for the same actor and carries its weight into the next action. Rebuild elbow and knee bends while moving the shoulder and hip anchors. The runner uses its own shoulder path and boot registration. The instantaneous projected silhouette changes as the actor crouches or faces the camera.

Test the live Open World queue at 60 ticks per second on a 390 × 844 phone layout. Each of eight headings has 300 ticks, including a stop, sprint, takeoff, landing, slide exit and reversal. Normalize to a 160 × 160 cell and subtract game travel and physical jump height. The maximum one-tick displacement of the head landmark was 40.05 px in 3.37 and 4.31 px here in Chromium. WebKit with reduced motion measured 4.33 px here. The scale of the reference head stayed at 0.282 and grounded alpha stayed within 1.5 px of the 94% foot pivot. These are pose measurements. They do not measure display latency or full device performance.

Run from `demian/` after the Classic static build.

```sh
node tools/qa/check_helia_travel.mjs
node tools/qa/check_helia_travel.mjs --webkit --reduce
node tools/qa/check_helia_continuity.mjs
node tools/qa/check_runner_pose.mjs --webkit
DEMIAN_QA_SITE=_site node tools/qa/check_runner_ink.mjs --webkit
node tools/qa/check_scene_graphics.mjs
node tools/qa/export_helia_sheets.mjs
```

The studio route used camera systems, game feel, Pixelorama, Jolt, Caspian, Material Maker and Rally guidance for pose registration, contact, layer depth and contrast. Local validation covered the JavaScript suite, Python generation tests, skill integrity, UI layers, static assets, release audit, retained bundles, shared native traces and Caspian texture reproduction. The browser checks use software rendering and emulated layouts. Physical devices, production hosting and Unreal Editor remain outside this result.

## Design references

Study the visual problem in each reference and use original Classic drawing code and Demian art.

- [GDC motion transitions](https://www.gdcvault.com/play/1025165/Inertialization) informed the short decay of the previous pose.
- [Ubisoft La Forge character control](https://www.ubisoft.com/en-us/studio/laforge/news/VjEIwquaIyEZZSw5RZI0V/drecon-datadriven-responsive-control-of-physicsbased-characters) prompted separate checks of contact and response.
- [Dead Cells animation study](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-) informed silhouette review at gameplay size.
- [Camera design study](https://www.gamedeveloper.com/design/scroll-back-the-theory-and-practice-of-cameras-in-side-scrollers) informed framing and jump headroom.

For rollback revert the complete release merge so the runtime, sealed manifests, Caspian textures and portable build stay paired.

## Dino Run correction in 3.38.1

Restore Helia's 3.37 runner from 5c36243b, including the original trim, arm path, slide and both Caspian textures. The 3.38 world poses, camera and environment remain active. The 3.38 joint sampler described above was specific to the replacement rig. Use the same command to compare all 708 rendered runner frames against the archived 3.37 renderer, pixel by pixel. Chromium matched all frames. Pixelorama and Caspian checks covered the slide, reference registration and native sheet integrity. Physical devices and Unreal Editor remain unverified.
