# D2D-01 · Demian at golden hour

The reference is the repository snapshot at [084be19](https://github.com/Parsa-Emami/Demian/commit/084be19e6ff317f4536d5d0d9637c4a357a4c35e). Its checked-in practice export identifies source bdcc7da and release 3.4.0. The snapshot covers seven games and the Boss Arena preview. The five videos cover the three games inspected in the design report.

| Reference recording | Input and checks |
| --- | --- |
| [Helia · desktop](recordings/world/helia-desktop.mp4) | 1280×720, eight directions, stop, overview, return to follow, sprint and jump |
| [Helia · portrait](recordings/world/helia-portrait.mp4) | 390×844, emulated joystick and eight directions |
| [Mojtaba · landscape](recordings/world/mojtaba-landscape.mp4) | 844×390, emulated joystick with reduced motion |
| [Dino Run](recordings/arcade/dino-run.mp4) | 1280×720, Helia Runner 16.9, obstacle, jump and slide |
| [After Hours](recordings/arcade/after-hours.mp4) | 1280×720, Helia 16.18 in standard practice |

The sidecar JSONs contain the browser version, release manifest hash, input samples, poses, video digests and hashes of the original frame captures. Full stills are kept in the separate review archive. The browser clock advances in 50 ms steps. The videos play at 20 fps, independent of the 60 Hz simulation. These captures cannot establish hardware frame rates, cold-start time, real-device compatibility or independent art approval.

## Reproduce

Use Node 24, Git with the reference commit available, npm ci, Playwright Chromium, Python 3 and FFmpeg with libx264. Run from the demian directory. Set CHROMIUM_PATH if using a system browser. Choose an empty directory for the captures.

```sh
node tools/d2d/baseline.mjs --verify
node tools/d2d/baseline.mjs --compare
python3 -m http.server 4291 --bind 127.0.0.1 --directory ../playable
```

In another terminal from the same directory run the following commands. To record the reference again, serve the playable directory from a worktree at 084be19 instead. The capture harness disables service workers to avoid cached builds.

```sh
node tools/d2d/capture-world.mjs --url http://127.0.0.1:4291/ --out /tmp/demian-review/world
node tools/d2d/capture-arcade.mjs --url http://127.0.0.1:4291/ --out /tmp/demian-review/arcade
node tools/d2d/compare.mjs /tmp/demian-review ../playable
```

The source comparison checks 63 paths. It reports changes to presentation and entry points, and fails on changed gameplay or protected art. The recording comparison verifies digests, dimensions, actions, headings and revisions. It permits less than half a world unit of timing drift at sampled positions and at most two Runner ticks. Read the reported maxima alongside the videos. A camera change may shift screen coordinates even when world positions match.

## Presentation

The original exterior depicts an imagined canal in Babol at sunset. The room uses a hand-knotted carpet motif and magnolia planters. These three original generated illustrations are delivered as WebP in the Open World pack only. They are decorative, have no collision role and have fixed placement relative to the existing FBX floor or viewport. Canvas lighting, shadows and furnishings use the existing game palette, room photographs, collision footprint and sprite frames. No third-party game imagery or scene was used.

The exterior mask follows each contiguous floor run. The furniture pass uses 18 grouped collision footprints and skips the miniature overview. The static cache retains its existing tier limits. Lighting uses a single reusable 128 KiB silhouette mask per drawing context on balanced and high tiers. Reduced motion suppresses petals, camera anticipation and background parallax. The compact landscape prompt sits below the player. The old 3D simulation, saves, collision, scores and replay models remain in place. Complete perspective migration and per-object foreground occlusion are later tasks.

See [verification and limits](verification.md) for the 3.5.0 practice export.
