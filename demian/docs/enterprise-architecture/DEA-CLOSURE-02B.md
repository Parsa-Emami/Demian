# DEA-CLOSURE-02B — Native tenant data plane candidate

Baseline efdf736b26317596ee3dcd0bfa0e23e1b60346b0 (PR #203). CLOSURE-01 and CLOSURE-02 are not fully accepted. No production activation or merge authorization.

| Contract | Implementation |
|---|---|
| C02B-01 | Native profile with explicit fixture policy acknowledgement, composite membership key and mapped legacy player exclusion. |
| C02B-02 | Dino-Run start from current authenticated tenant/player, exact open calendar and rules, server seed, pinned rules digest, expiry, bounded start frequency and scoped request idempotency. |
| C02B-03 | Actual RunnerReplayVerifier and ReplayTimeGuard, canonical input digest, pinned run/identity/tenant, atomic proof and score, repeat verification and tamper rejection. No legacy score projection or prize settlement. |
| C02B-04 | Open: native competition sealing, winner selection, approved budget and issuance. No fake financial reward. |
| C02B-05 | Open: native coupon storage and branch-bound redemption/receipt, once budget and issuance are approved. |
| C02B-06 | Partial: native profile/run/replay writes separate from legacy tables; existing legacy mutation routes are unchanged; native profile and commands deny members with existing legacy player links. No migration of legacy records, database-role isolation or global mutual-exclusion guarantee. |
| C02B-07 | Partial: random hashed-at-rest single-use recovery capability returned once over fixture HTTP no-store. No actual SMS/email/provider identity proof or delivery. |
| C02B-08 | Partial: authenticated player may issue recovery code (3/hour, 20-minute validity), redeem only at matching host and current revisions, rotate/revoke sessions and previous grants. Owner-assisted recovery revokes native recovery grants. Not contact-based self-service or password reset. |
| C02B-09 | Open: real restored data ownership and rollback rehearsal; populated native tables refuse destructive down migration. |
| C02B-10 | Partial: feature tests added for native HTTP isolation, real terminal replay, idempotence, score tampering, recovery and absence of legacy writes; not executed locally; CI and independent review pending. |

Native routes are separate, testing-only, feature switch off by default, and require existing player boundary and strict legacy origin mode. No public gameplay integration or credential delivery. Native run currently supports Dino-Run only; other games retain existing behavior. Current competition calendar is reused only as a scoped schedule. Existing legacy sealing and leaderboard do not consume native scores. A separate native settlement design must reconcile exactly all terminal runs, freeze rules and rank data, and constrain liability before adding coupons. Do not mix the two scoring planes. No commercial policy, identity verification, network transport, distributed lock order, privacy retention or actual physical device acceptance certified.

Operational gates: authorized isolated restored database, explicit approved ownership mapping, per-currency reconciliation, mutually exclusive write access for migrated datasets, backup/restore and rollback evidence, security and finance approval, exact-head main-target CI and dependency-order merge. Do not supply raw player data or credentials in Git. DEA-31 remains blocked.
