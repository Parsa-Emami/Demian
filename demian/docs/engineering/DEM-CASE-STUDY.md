# Demian case study: make play easy without making a score authoritative

**Project:** Demian, a mobile-first café arcade by Parsa Emami. **Decision status:** public Practice can be demonstrated; Ranked and real rewards are **NO-GO** for production under [the open acceptance gate](https://github.com/Parsa-Emami/Demian/issues/117). Source reviewed on 2026-12-12 at [`c2a4895`](https://github.com/Parsa-Emami/Demian/tree/c2a48958be6d21ba3b27a2ee3d205308d4c4ac57). This is an architecture and playtest-evidence record, not a launch announcement.

[Try browser Practice](https://parsa-emami.github.io/Demian/) · [Mobile playtest discussion](https://github.com/Parsa-Emami/Demian/discussions/239) · [Engineering walkthrough PR](https://github.com/Parsa-Emami/Demian/pull/274)

## The problem

Someone in a café should be able to try a quick game without an account, even if the competition service is unavailable. A scored competition has different needs: versioned rules, a verified result, recoverable retries, and a separate decision about who is entitled to a reward. Treating both experiences as one deployment would make a backend outage stop Practice, or make browser-local state authoritative for a prize.

## Three deliberately separate paths

| Path | Design choice | Trade-off |
| --- | --- | --- |
| **Public Practice** | Static, mobile-first browser build on GitHub Pages; does not require the Laravel API or a database. The local play/retry loop is deliberately useful without official results. | Easy to try and publish independently; no proof of availability or throughput for the café backend. |
| **Legacy Laravel ranked path, in source** | Server-created run, pinned rules and expiry, replay-derived score, transactionally persisted result, then a separate settlement and award lifecycle. | More state and operational prerequisites. Retrying the same action is safe only within the documented boundary; a result does not directly create a coupon. |
| **Tenant-native laboratory** | Establish context from a verified host and current membership, check audience and permissions, then persist in a separately scoped data plane. Routes remain testing-only and the fixture flags fail closed. | Explicit boundaries are testable and can coexist with legacy paths, but do not establish production rollout or migration readiness. |

**Rejected shortcuts:** browser-submitted points as authority; a tenant ID supplied by the client as authorization; and awarding a coupon on score completion. The chosen boundaries make the happy path less simple internally, but keep user experience, data ownership, and prize authorization separate.

```mermaid
flowchart LR
  P["Browser Practice"] --> S["Static Pages: play and retry"]
  A["Approved ranked client"] --> R["Laravel: reserve versioned run"]
  R --> V["Server: verify replay"]
  V --> T["Transaction: verified result"]
  T --> L["Leaderboard projection when eligible"]
  T --> G["Separate, guarded weekly settlement"]
  G --> C["Separate award and staff redemption"]
  F["Isolated test fixture"] --> N["Verified host + membership"]
  N --> D["Tenant-native data plane"]
```

The links in the diagram are responsibilities, not proof that a public Ranked service exists.

### What makes a verified score different?

1. [Reserve a run](../../app/Services/Arcade/ArcadeRunService.php) with a server seed and the rules version and expiry. The service locks the owning player on start; a matching, still-active player-scoped request may reuse the existing run.
2. Derive a score from the replay on the server, not from a browser score. [Completion](../../app/Services/Arcade/ReplayCompletionService.php) locks player and run again before writing. A repeated completion with the same proof can return the existing result; changed proof conflicts. An eligible leaderboard result is a projection of the verified write.
3. [Weekly settlement](../../app/Services/Arcade/WeeklySettlementService.php) seals a snapshot; [award finalization](../../app/Services/Arcade/WeeklyAwardFinalizationService.php) requires its own explicit policy and rollout conditions. Score acceptance alone grants neither a reward nor cashier permission.
4. In the separately scoped lab, [the resolver](../../app/Application/Tenancy/TenantContextResolver.php) checks membership and revisions, [bootstrap](../../bootstrap/app.php) registers fixtures in testing only, and [the gateway](../../app/Http/Tenancy/NativeRuntimeGateway.php) checks its additional fixture flags and request boundary. The [isolation suite](../../tests/Feature/TenantIsolationAcceptanceTest.php) is a controlled regression, not a claim about previously deployed legacy data.

See also [the architecture and API write-up PR](https://github.com/Parsa-Emami/Demian/pull/273). The two documentation PRs are review artifacts; their presence does not activate any runtime or publish a new Pages route.

## Observed outcome: the loss screen is also an onboarding screen

| Evidence | Observation | Confidence boundary |
| --- | --- | --- |
| [External public feedback, 8 December](https://github.com/Parsa-Emami/Demian/discussions/239) | PlayDrop reported a signed-out Dino Run session on public **v2.11.2**, using Chromium 151 touch emulation at **390 × 844**. After the loss, the explanation encouraged jump/slide practice but the existing drill was not beside Retry. | One external report on an older build, not a physical-device or café acceptance record, not a quantified funnel. |
| [Maintainer response, 11 December](https://github.com/Parsa-Emami/Demian/discussions/239#discussioncomment-20326517) / [follow-up #240](https://github.com/Parsa-Emami/Demian/issues/240) | The proposed check is whether a player can start the existing drill or retry from the same loss card. | A new maintainer-side browser check is recorded below; independent retest is still pending. |
| [Archived product walkthrough](https://github.com/Parsa-Emami/Demian/pull/274) | Real browser QA captures show the café practice surface and an archived Boss Arena run. | Not a current physical handset test, independent observation, or Ranked/prize evidence. |
| [Repository Practice build `2.19.0`](https://github.com/Parsa-Emami/Demian/commit/c2a48958be6d21ba3b27a2ee3d205308d4c4ac57) | The merge records a new portable Practice build and retained Ranked controls. | A repository revision is not evidence that a given public browser or a café ran that revision. |

**Maintainer-side retest, 12 December (desktop Chrome; not a physical phone): FAIL.** The public lobby displayed **v2.19.0**. In Dino Run, the start card offered a jump/slide drill and disabled official competition without the API. One normal Practice run hit a barrel and opened the loss card; it recommended the two moves but offered only Retry, Return to café, Leaderboard, and My discounts. The drill was not available on that card. The result explicitly said it was local Practice with no prize or official leaderboard update. This is not an independent or physical-device check.

**What to retest on a named Practice build:** open Dino Run signed out; play until the loss result; from that result card, verify that both Retry and the jump/slide drill are discoverable and work without leaving the card. Record build URL and SHA or release ID, device/browser and whether it was emulated, observed steps and result, and a privacy-safe evidence reference if needed. A result is `not run`, `pass` or `fail`; only an actual retest changes it. Existing feedback should be attached to the existing discussion or follow-up when permitted, not counted as a separate new test.

## Acceptance decision

- **Practice can be shared as a preview.** The [game catalog](../../resources/js/game/catalog/GameCatalog.js) is the source reference for the seven standard staging titles. If a preview shows an optional Boss Arena entry, record it separately; do not count it as an eighth standard acceptance test or omit one of the seven required games.
- **Ranked and real rewards remain NO-GO.** Keep [#117](https://github.com/Parsa-Emami/Demian/issues/117) authoritative. Browser emulation, CD/CI and the public playtest are not substitutes for the exact-SHA staging and physical-device runs, at least three actual café volunteers, operator-approved payout/redeem checks, and four distinct reviews called for there.
- **What would change the decision:** the owner records a fresh, privacy-safe evidence set tied to the release SHA using the [field worksheet](../../ops/phase11/FIELD_DEVICE_CAFE_UAT.fa.md) and [Phase 11 example](../../ops/phase11/acceptance.example.json). The example file is deliberately blocked, not evidence. Record a short public result summary only; identities, phone/OTP details, private captures and the real acceptance dossier do not belong in Git. Follow protected approval and the separate live café acceptance policy before any financial activation.

No release tag, environment changes, staging load test, player outreach, or production enablement is part of this documentation.
