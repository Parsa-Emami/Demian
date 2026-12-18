# DCS-V16-C — Ultimate Combat Character Standard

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

Use [Helia 16.12](cqa-01/helia-v1612.md) and [§63.21 of the character master](DCS-V16-ULTIMATE-MASTER-PROMPT.md) for new fighters and redesigns. Match the alternating support, weight transfer, opposite arm swing and contact continuity in both facings. Inspect the first moving frame after recovery, guard release, landing and a direction change. Build each fighter from their own face, stance, body proportions and costume. For a cane, wing or cape, show the attachment and secondary motion separately from the supporting leg. Keep combat ticks, hitboxes, timings and dedicated move art under the combat contract. Dino Run uses its independent 16.9 Helia pack.

For [Helia 16.13](cqa-01/helia-v1613.md), verify the shared east and west stride art against the two Arena facings. Apply launch carry and aerial steering only to the Open World character controller. Keep Arena simulation, attack timings and Dino Run movement independent.

## Articulated parts and elemental combat

Use [§63.23 of the character master](DCS-V16-ULTIMATE-MASTER-PROMPT.md) for all new fighters, bosses and redesigns. Read historical Helia versions as revision-specific examples. The [16.16 Practice adapter](cqa-01/helia-v1616.md) has a grounded body and no optional attachments. It uses dedicated guard, recoil, jab, cross, power, aerial, vertical and backward poses. The simulation owns the windows. The four attack clips hold sample 4 throughout the active ticks.

1. Author a move record with integer startup, active and recovery ticks, cancel-in/out, hitstop, root delta, hit/hurt shapes, parry, stagger, death and telegraph events. Resolve damage in the simulation. The renderer consumes this record, including during replay and rollback.
2. Declare each wing, cape, hand or weapon as cosmetic or gameplay-bearing. A damaging wing sweep or ice burst needs an explicit move, socket trajectory and collision shape in simulation coordinates. A decorative trail never increases range. Keep an unambiguous silhouette for the active limb at both facings.
3. Attach sustained material and transient particles separately. Drive anticipation, contact hold, decay and interruption from event IDs and ticks. Reset cached motion on teleport and rollback. Deduplicate replayed sounds and burst IDs. End emitters on cancel, death, respawn, scene change and disposal.
4. Test left fire wing plus right ice fist, swapped sides, mismatched wings, cape plus both wings and a plain fighter. Compare replay hashes, hit windows, damage and cancels with all effects enabled, disabled and reduced. Include airborne reversal, guard, parry, hitstop and overlapping boss warnings. Verify the low-cost shape cue still identifies the element against bright and dark scenes. Report missing evidence explicitly.
