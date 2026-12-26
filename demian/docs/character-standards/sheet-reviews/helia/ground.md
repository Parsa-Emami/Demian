# Helia • grounded Classic Practice

The owner requested grounded travel in place of the earlier hovering effect. [Identity](../../cqa-01/helia-3.18.4.json), [motion reference](../../cqa-01/helia-3.23.0.json) and [original sheet](../../../../sources/helia-v1615/helia.webp) remain unchanged. The [technical revision](../../cqa-01/classic-ground.json) links to the previous implementation. Owner review remains open.

## Motion and camera review

The check covers the dark wavy bob, warm eyes, left wrist watch, sleeves, trouser folds and platform shoes. One pose is drawn at a time. Character scale and the logical pivot remain fixed.

| View | Presentation change | Verification |
| --- | --- | --- |
| World, After Hours, Cafe Rush and gallery | Blend neighbouring joint positions before solving the limbs. Flatten the supporting boot and register its sole to the local pivot. Limit foot drag to airborne actions. | 8,448 pose samples cover eight headings, wraps and transitions. Camera tests separate jump height from foot position. |
| After Hours | Track the same interpolated position used for drawing. | Check the light cone, marker and avatar together while turning. |
| Cafe Rush | In tall phone layouts use a tighter view and a horizontal dead zone around the work area. | Verify all five interaction locations at both horizontal camera limits. |
| Dino Run | Use the ten poses of the rise in both directions. Continue from the current depth after a quick release. Center the exposure of fast clips. Keep the apex tied to jump physics. | The 192 px cells have visible contact rows at 176, 178 and 180. Align only grounded poses. Replay compares the score, course position, bounds and raw animation timeline. |
| Boss Arena and Lantern | Remove the extra visual lift. Retain the physical Y coordinate for the fighter and hit effects. | Review both facing directions, jumps and landings. |
| Coffee Crash, Cafe Critters and Cafe Drift | Preserve portrait controls and Classic art. | Verify portrait load and motion preferences. |

The browser checks use emulated phone and desktop layouts. The portable C++ test exercised 390,127 ticks across 150 scenarios with 90 clears. The preview uses Emscripten 6.0.10. Full Unreal Editor execution, physical GPU and memory measurements, device testing and independent review remain open. This record grants no production authorization.
