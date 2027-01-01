# DCS-V16-C — Ultimate Combat Character Standard

For **[fighter]** follow the [Helia family reference](cqa-01/helia-family.json). Helia defines the style, stance and pose of each shared combat action. Hannaneh is the finalized second reference. Check how her knit sleeves, collar and boots follow the same wrists, neck and support foot. Keep each fighter’s own identity, equipment and authorized abilities. Resolve pose conflicts against Helia. Apply this to existing appearances, new fighters and redesigns.

Use the [Helia and Hannaneh 3.42.0 technical pair](cqa-01/classic-pair-3.42.0.json) for exposure order and timing. Compare both facings at the same tick through anticipation, first contact, recoil, guard, directional jumps and landing. Preserve the lead foot, contact window and recovery at 60 ticks per second. Inspect the wrist under the cuff, silhouette of the fist, shoulder rotation and foot plant in each facing at phone scale. Derive anatomy, fabrics and accessories from the fighter's own sheet. Record any clipping and the exact clip, facing and tick in `combatTiming`. The combat sheet pivot belongs to the export grid only. Keep gameplay collision geometry intact. Run `node --test tests/js/HeliaFamilyReference.test.js tests/js/ClassicPairStandard.test.js` from `demian`.

> **Current owner-approved reference** — Match [Helia 3.23.0](cqa-01/helia-3.23.0.json) for anticipation, attack, hit reaction, guard, recovery, facial response and the end of a round. Use each subject’s own sheet. Apply [§63.26 of the character master](DCS-V16-ULTIMATE-MASTER-PROMPT.md) and the [sheet workflow](SHEET-TO-GAME.fa.md) to new fighters and redesigns. Preserve fist dimensions in both guards, dodge rolls and recovery. Keep the authored strike target and leading foot fixed. Match each fighter’s own identity across world and dedicated combat art in both facings. Use Helia 16.19 fallback presentation, 16.18 world motion, 16.9 Runner and the RC1 technical floor. This overrides earlier reference selections.

> **Classic presentation** — Apply [the classic 2D workflow](CLASSIC.md) across the entire game. Use high detail by default. Helia 17.0 adds a new presentation over the approved movement foundation. Keep every character's own sheet and its review independent.

> **Character sheet fidelity** — For every new character and redesign, derive the face, shoulder line, waist, garment widths and leg length from that character’s own approved sheet. Keep the sheet hash with the art. Compare all eight headings at equal sole alignment, identify any newly drawn angles, and preserve the anatomical side of each asymmetric detail. Inspect both north and south runs at the same scale. Preserve palm size independently of forearm projection. Compare both wrists at the passing pose, full swing, speed changes and stops. Trace each limb through both segments and check the loop boundary. Review shoulder, elbow, waist, knee and boot continuity in walk, run, sprint, takeoff and landing. Use [the Helia turnaround checks](../helia-turnaround/README.md) for the review method. Retain the existing motion reference, independent review and device requirements.

This extension applies [DCS-V16 Ultimate](DCS-V16-ULTIMATE-MASTER-PROMPT.md) to independently authored combat packs. Use the existing identity, ART, ANI, BODY, GEN, TEX, FGT, QA, OPS, FACE, FA and MIG requirements as the release baseline. A combat pack is bound to the exact approved locomotion identity and asset hashes for its character. The active roster and noncombat packs remain governed by their existing registries and approvals.

## Character direction and motion

| Requirement | Acceptance evidence |
| --- | --- |
| DCS-C-01 · Identity | Preserve the approved native Master Face, hair, silhouette, clothing, accessories and proportions in every pose. Record source and pose hashes, readable facial landmarks and lighting across eight-view art when the game uses eight directions. Compare native and runtime crops to the strongest approved source. |
| DCS-C-02 · Proportions and pivot | Freeze logical frame and ground-contact coordinates before packing. Maintain the avatar's visual height and foot anchor through crouch, recoil, weapon swings and air-to-ground transfers. Preserve trimmed rectangle offsets in the atlas. |
| DCS-C-03 · Stance and transitions | Author neutral to combat idle, walk↔run, run→attack and dodge, air attack→landing→idle, stagger→knockdown→get up, and victory→idle. Choose an authored clip when foot support, body orientation or weapon grip changes. Carry gait phase for equivalent locomotion and explicit cancels for combat moves. |
| DCS-C-04 · Poses and timing | Publish deliberate keyed poses for anticipation, attack, impact, follow-through and recovery. Use leg spacing, weight transfer, readable contact and stable outline. Identify authored frames, in-betweens and timing holds individually. |
| DCS-C-05 · Combat timeline | Use integer simulation ticks for startup, active, recovery, damage, stiffness, armor, knockback, dodge invulnerability, buffer and cancel windows. Frame durations follow the simulation event map. Validate both boundary ticks and telegraphed direction. |
| DCS-C-06 · Hands and equipment | Bind hand, weapon and effect sockets to named action poses. Freeze hand layering and the shape of the grip. Generate left/right views with the correct hand and equipment side. |
| DCS-C-07 · Anatomy/capabilities | Produce independent wing fold, extension, assisted movement and recovery when the form has wings. Author cape drag, follow-through, recoil and occlusion when it has a cape. Check clipping for armor, weapon shafts, wings, tails and costume. Apply capabilities across all supported body forms and genders. |
| DCS-C-08 · Native cleanup | Inspect transparent boundaries, pixel bleeding, duplicate images, texture dimensions, trim metadata and interpolation behavior on both DPR tiers. Keep distinct key poses and document deliberate holds. |
| DCS-C-09 · Rendering scope | Side-view combat requires complete left and right pose libraries. Arena/top-down combat declares the actual required directions. A single-flip mirror requires documented symmetry approval of silhouette, gear, costume and action. |
| DCS-C-10 · Approval | Independent reviewer inspects matched strips and demonstrated gameplay in six quality variants, at desktop and mobile scale. Record physical Android and iPhone results, verified migration, rollback, and unchanged baseline game behavior. |

## Frame budget and transitions

| Category | Starting authored-pose budgets |
| --- | --- |
| Locomotion and stance | Combat idle 8–12, walk 8–12, run 12–16, guard idle 6–10 |
| Light and heavy | Light 1 and 2 at 8–12, light 3 at 10–14, heavy 12–18, charged 12–20 |
| Air and movement | Jump attack 10–14, downward attack 8–12, air dash and dodge roll 8–12, dash 6–10 |
| Defense | Parry 6–10, perfect parry 8–12, counter 10–16, block reaction 6–10 |
| Reaction | Hit reaction 6–8, heavy hit 8–12, knockback 6–10, stagger 8–12, guard break 10–14, knockdown and get-up 8–12 |
| Resolution | Heal 10–16, special 16–24, ultimate 20–32, defeat 12–18, victory 12–20 |

The art plan chooses the real pose count from visible timing, shape, continuity and gameplay readability. Map idle→combat idle and combat idle→attack to independent key poses. Map attack1→2→3 to action-specific cancel windows and compatible weapon end/start positions. Define attack→idle and heavy→recovery explicitly. Guard→parry→counter uses stable hand contact during defence and attack. Run→dodge, dash→attack, dodge→attack and airborne variants must preserve mechanical invulnerability and first legal action tick. Hit→stagger→knockdown→get-up retains coherent body weight. Victory→idle uses grounded entry and exit poses.

## Manifest requirements

Each clip records `animationId`, `characterId`, `standardVersion`, `direction`, `frameCount`, `frameDurations`, `loop`, `pivot`, `anchor`, `rootMotion`, `groundContact`, `weaponSocket`, `effectSocket`, `hitboxTimeline`, `hurtboxTimeline`, `eventTimeline`, `cancelWindows`, `invulnerabilityWindows`, `transitionRules`, `atlasPath`, `assetVersion` and `contentHash`. The placement and anchor contract applies before and after trimming. Each build emits six profiles from the approved art source with byte, decoded-memory and geometry evidence.

Reference reviews start with Darya, Arsal and Helia from the live manifest. The engineering preview resolves existing character art with named walk, run, air, landing and dodge fallbacks and impact effects. The new Guardian atlas is an original practice candidate. Both require the applicable character art and device approvals before the full combat experience can enter an active production catalog.


## Mandatory DCU clean-sheet art and joystick foundation (DCU-19 onward)

Normative extension of DCS-V16-U section 63.17. Applies to all future DCU phase work; does not retroactively certify existing Practice assets. For any requested character redesign, author a fresh complete character pack as if creating a new character, preserving identity, stable ID, approved capability rules and rollback only. The general Helia structural floor is mandatory for comparable playable humans; bosses and nonhuman forms use explicit anatomy and capability contracts, not forced human proportions.

| Gate | Required implementation and evidence |
| --- | --- |
| DCU-NEXT-01 | Joystick-first real-time movement: virtual touch stick and physical gamepad stick share InputRouter semantic movement; keyboard fallback, independent action buttons, multi-touch, configurable position/handedness, accessible alternatives. |
| DCU-NEXT-02 | Radial deadzone, normalized bounded vector, sensitivity and stable facing; horizontal projection in side-view, legal 2D movement in arena modes. Release, pointercancel, lost capture, blur, pause, restart, visibility change and gamepad disconnect clear held input. No stuck movement or conflicting devices. |
| DCU-NEXT-03 | Fixed-step authoritative input: sample at the existing 60 Hz simulation boundary. Keep V1/V2 replay behavior; any analog magnitude or new 2D command semantics require a versioned quantized command/replay schema, validators and deterministic fixtures. Never let render interpolation, touch layout or FX change combat, damage, collision or score. |
| DCU-NEXT-04 | New identity-owned masters and directional combat atlas: native pixel-art quality, authored stance and locomotion plus all legal combat action keys, sockets, ground contacts, hit/hurtbox and tick timeline metadata; independent directional poses for asymmetric art. Six quality variants; dedicated Runner where applicable. No placeholder or generic effect-only attack as final art. |
| DCU-NEXT-05 | Natural motion: authored key-to-key transitions, phase and support-foot continuity, weight transfer, joint and grip integrity, anticipation, readable impact, follow-through and recovery. Review matched old/new and Helia structural baseline at native and gameplay size; use measured planted-foot error and worst-frame evidence. |
| DCU-NEXT-06 | Presentation uplift: coherent lighting, silhouette and pixel clusters, arena depth/readability, bounded event-driven hit effects, camera feedback, sound and reduced-motion alternatives. Separate art/FX from authoritative simulation, no hidden input lock or damage changes. |
| DCU-NEXT-07 | Evidence: joystick direction/magnitude and release tests; simultaneous move+attack/guard/dodge, rapid reversal, orientation/safe-area, keyboard and gamepad parity, replay determinism, all applicable combat states and directions, atlas hashes, matched captures, measured FPS/memory/cold-warm load and physical Android/iPhone. Set quantitative budgets before implementation and record baseline versus candidate. Keep independent review and protected release controls. |

Boss Arena Practice is the foundation pilot for these gates before adding new real-time games or scaling boss production. In turn-based or stationary modes, accessible menu/target navigation replaces unnecessary continuous movement; shared input lifecycle and quality gates still apply. DCU-19 and later must record gate applicability and PASS/FAIL/BLOCKED/NOT_TESTED with real evidence. Do not claim new joystick controls or artwork merely from this specification.

## Helia Practice comparison

[Helia 16.8](cqa-01/helia-v168.md) restores the published 16.6 full-body poses in Boss Arena. Verify both facings on the world atlas, including the wave and dash attack mappings. The [16.7 dedicated clips](cqa-01/helia-v167.md) remain available for historical comparison. For subsequent characters compare both directions with the matching profile, then verify the exact frame sampled at contact and the outcome at the last in-range and first out-of-range positions. Exercise forward, vertical and backward jumps through ascent, apex and descent. Keep move windows, reach, energy and damage in the simulation. Record any fallback shown while art loads. Test a new pack on its own identity and evidence.

[Helia 16.12](cqa-01/helia-v1612.md) supplies the directional gait cycles for the Practice world atlas. Keep the 16.8 whole-body Boss Arena route and its existing wave and dash mappings. Verify both facings, takeoff, landing and the first frame back in locomotion. The animation clock cannot change active ticks or simulation range.

## Grounded movement reference for every fighter

Use [the current movement reference](cqa-01/helia-3.23.0.json) with [the earlier approved Helia presentation](cqa-01/helia-3.18.4.json) and [§§63.24 and 63.26 of the character master](DCS-V16-ULTIMATE-MASTER-PROMPT.md) for new fighters and redesigns. Match the alternating support, weight transfer, opposite arm swing and contact continuity in both facings. Inspect the first moving frame after recovery, guard release, landing and a direction change. Build each fighter from their own face, stance, body proportions and costume. For a cane, wing or cape, show the attachment and secondary motion separately from the supporting leg. Keep combat ticks, hitboxes, timings and dedicated move art under the combat contract. Dino Run uses its independent 16.9 Helia pack.

For [Helia 16.13](cqa-01/helia-v1613.md), verify the shared east and west stride art against the two Arena facings. Apply launch carry and aerial steering only to the Open World character controller. Keep Arena simulation, attack timings and Dino Run movement independent.

## Combat Universe · authoring a new fighter or revising an existing one

Start with the exact installed fighter and its identity hashes. Record the version, fixed tick frequency, input bindings and a replay before editing. Name one readable response to each boss pattern and the skill it tests. Escalate that skill between phases. Compare anticipation, impact and recovery from both facings, at the edge of reach and at the actual phone display size.

### Combat contract

- Specify an immutable move ID, stance, startup, active and recovery ticks, interrupt rules, cancel-in and cancel-out edges, per-tick root delta, resource cost, cooldown, hitbox, hurtbox and victim limit. Include telegraph lead, hitstop, block, parry, stagger, status, death and round-end events. Declare the origin and local forward axis. Use half-open tick intervals. Treat a missing definition as unresolved.
- Resolve accepted inputs, motion, targeting, collision and outcomes in simulation. Sample presentation against those ticks. A missing atlas, dropped draw, frozen pose, camera shake, zoom, user setting or load order must preserve the same replay outcome. Pin the version, fighter, seed, difficulty and input stream. Recompute old recordings with the original rules.
- Keep a high-contrast pose and an alternative sound or HUD cue ahead of impact. Use existing semantic actions for remappable keyboard, touch and gamepad controls. Verify hold and toggle behavior where supported. With reduced motion or muted audio, check that the active window and the player's next legal response remain readable.
- Test the last startup tick, first and last active tick, first recovery tick and both ends of each cancel. Include failure cases for insufficient stamina, cooldown, simultaneous actions, damage on activation, pause, restart and round termination.

### Optional attachments and status effects

Supply a per-stance socket map for each hand, wing root, wing tip and cape clasp. Include anatomical side, local transform, silhouette allowance, occlusion order in each facing, effect event, lifetime, cap and fallback. Keep the watch on the anatomical left wrist. Author crossing arms and overlapping cape and wings explicitly. Use the character's own body proportions and joint constraints. Test idle, guard, charge, directional jump, turn, attack, stagger and fall with the effects both visible and disabled.

| Example design | Required visual check | Explicit simulation decision |
| --- | --- | --- |
| Flame on the left fist, ice on the right | Follow the appropriate palm through a cross, parry, cancel and turn. Preserve knuckles and the left watch. Give ice and fire different shapes and sounds. | Document whether burn and chill exist. If enabled, version duration, stack cap, immunity, reapplication, simultaneous-hit order and cleanup. |
| Burning wing tips and a long cape | Anchor to the tips through fold, spread and recovery. Pin the cape above its hem and keep the path of the striking arm visible. | Define a wing attack or glide separately if intended. A glowing outline cannot extend reach. |
| Concealed owner with a ground companion | Hide body, shadow, pet, attached particles and position-revealing trails together. Reserve any locator for the owner. Distinguish public hazards that were already launched. | Define acquisition, tracking, committed attacks, reveal events and cooldown. Keep decorative companions outside target lists, collision and replay decisions. |

Measure the worst simultaneous effect load against baseline at each quality tier. Reduce embellishments first. Preserve contact poses and gameplay events. Reject a design if hiding its decorative layer changes a hit or if its effects obscure the next boss cue.

### Helia 16.17 · Moonstep in Clockwork Practice

A successful dodge while ready starts concealment for 90 ticks at 60 Hz. The next activation is available 480 ticks after the start. The existing stamina cost and ten protected dodge ticks remain unchanged. Movement and jumping preserve concealment. Starting an attack, guard or charge, receiving a hit, expiration or finishing the round reveals Helia. The Guardian stops acquiring her during concealment. An attack already in progress can still connect. Show remaining time and cooldown in the HUD. Hide the rabbit with Helia. Use the local floor marker only in the player's own view.

Use `clockwork-practice-helia-v1` for these replays. Preserve v1 and v2 behavior for existing recordings. Run `node --test tests/js/combat/HeliaMoonstep.test.js` and `node tools/combat/check_boss_arena.mjs` on a combat-enabled export. Verify keyboard and native touch in a browser and record physical gamepad and handset observations separately. This Practice rule grants no ranked approval.

### Required movement comparison for each new fighter or redesign

Use the original [16.9 Runner seal](cqa-01/helia-v169.json) and the [16.18 world and Arena seal](cqa-01/helia-v1618.json). Compare both facings at the same ground line and actual game scale. Record the fighter's own proportions, limb limits, leading hand, pivot, stance and attachment sockets. Reuse the reference timing and contact logic while preserving each fighter's visual identity.

1. Drive travel phase from displacement. Keep facing independent of travel during a retreat. For a grounded human, author 32 distinct poses per gait and view. Test both contacts at 0 and 16 and interrupt from every displayed frame. Compare the impulse, opposite-arm swing, foot clearance and return to support with Helia. Use the same lateral frames for side-view locomotion. Preserve the dedicated guard, recoil, jab, cross, power, aerial, vertical and backward actions.
2. During a strike, the first active simulation tick selects pose 4. The windup, active duration, recovery, cancellation and hitboxes come from the move rules. Replay the same input at multiple display rates and quality tiers. Check that dodge, hitstop, knockback and the next attack stay on their original ticks. Keep the eight phase-specific slide exits in the separate Runner.
3. Record paired captures with the cape folded and extended, wings spread and tucked, and any elemental hand or wing layers on and off. Check the anatomical left wrist in both facings. Compare cue visibility, silhouette and targeting at concealment entry and reveal. Test Helia with her rabbit visible, concealed and restored. Preserve collision and damage results in each run.

### Mojtaba 16.18 · winged fighter

Follow [§63.25](DCS-V16-ULTIMATE-MASTER-PROMPT.md) in both facings. Keep the glasses, beard, left wristwatch and shoulder roots stable. Fold the wings during recovery. Anchor ember punches and the violet Pixel Spirit to the attacking hand. Render all eight Arena actions in the same logical cell as travel. Compare jab, power, guard and recoil against the original simulation timing and hit volumes. Keep Moonstep exclusive to Helia.

### Caspian — مسیر دوبعدی Unreal

[دستور جاری دمیان و ۷۰ معیار دوبعدی](../combat-universe/CLASSIC-2D.fa.md) بر هر توصیهٔ متعارض در این سند مقدم است. بخش‌های سه‌بعدی صرفاً پژوهش تاریخی هستند. استفاده از مدل سه‌بعدی شخصیت، باس یا محیط در مسیر بازی مجاز نیست.
