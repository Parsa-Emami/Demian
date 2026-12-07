# DEA-CLOSURE-02 — Tenant and legacy isolation candidate

Baseline: DEA-30 candidate 38bef0b82c485658633b9100d3f25264de825a2a. CLOSURE-01 remains incomplete. This is an isolated stacked development candidate, not permission to merge, deploy or proceed to DEA-31.

## Implemented candidate
- Strict legacy ingress from CLOSURE-01 remains intact; separate test-only tenant route group, not an exception on existing legacy routes.
- Trusted platform enrollment of existing explicitly linked tenant player membership; 256-bit random one-time bearer, hashed at rest, five-minute lifetime. Exchange consumes enrollment, rotates prior sessions and creates 30-minute session. Current verified host, tenant revision, active membership and enabled identity revision are checked on every operation; no positive cache.
- Trusted platform fixture QR issuance scoped to active branch, session and membership, two-minute lifetime. Consume once under tenant transaction; old branch revision or token replay denied. No static table-code migration or reward issuance.
- Reward projection: require explicit existing legacy player mapping and explicit tenant/branch coupon links; join only the current tenant's active branches and exact player. Return bounded nonsecret fields, never coupon plaintext/ciphertext/hash.
- Leaderboard projection: exact tenant calendar and revision, current active membership/identity, matching rule version; bounded 10000 source rows, anonymous top 100 and own rank, no global fallback. Open calendar only (not certified sealed final results).
- Composite foreign keys, bounded token lifetimes, transactional credential rotation and QR consumption; no destructive rollback of populated tables.
- Separate HTTP fixture routes, strict bearer and query/body validation, no-store responses. No routes in production; fixture switch default false; strict legacy mode required. Actual edge throttling, trusted operator authentication, credential delivery, retention and browser/PWA integration are still release blockers.

## Verification
PlayerBoundaryTest exercises isolated tenant IDs, enrollment/QR replay, token storage, revocation, expiry, branch and identity revision drift, tenant suspension, foreign host and selector injection, mapped reward read, anonymous ranking and legacy host rejection. The independent MySQL harness races one enrollment and one QR between two worker processes, requires one accepted and one denied for each, emits only counts/outcomes. CI has not been certified at this commit.

## Remaining ISO-10 and ISO-12 blockers
No actual database ownership was inferred. The existing legacy dataset migration remains suspended pending operator-approved mapping and financial reconciliation. The existing global legacy routes have not been converted to native tenant-aware gameplay, QR table launch, reward issuance, coupon redemption, player registration/recovery or verified-run submission. The read projections above do not transfer ownership or authorize live mutation of legacy rows. Current single-cafe behavior is not changed. No real credential, QR, payment, tax or reward issued.

Owner must supply canonical origin names and an authorized isolated restore (not live credentials or raw player data in chat/Git); verify each source dataset, player/branch/table/coupon ownership and per-currency financial reconciliation. An independent reviewer must validate the exact candidate and migration/rollback evidence. No production or tenant onboarding authorized. Merge only after CLOSURE-01 and dependency acceptance, ancestry reconciliation and exact-head main-target CI. CLOSURE-03/04 and DEA-31 remain gated.
