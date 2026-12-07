# DEA-CLOSURE-02F — Isolation acceptance candidate

Status: IMPLEMENTED CANDIDATE; CI and independent operational acceptance required. No merge or deployment authorized.

## Prior-phase remediation
- 02D head 59d100d705eb0e4403abcc359854fe507c5cd2aa, PR 206, run 47842430404: successful SQLite, MySQL and PHP 8.4 jobs; restored schema and inventory equal; 64 legacy tables, 15 fixture mappings, 192+192 denied DML probes, two-currency reconciliation, resume and tamper detection. Global write freeze remains unverified.
- 02E: added competition.manage entitlement enforcement to native finalization when entitlement fixture is enabled; regression checks denial, no seals/coupons, open competition and audit reason. Corrected test lookup to enum value. Head cdae409c1590ab65db76fb5fe13ad8b39ddc05ab, PR 207, run 47844352055 pending at recording.
- Restore fixes mirrored into candidate: semantic charset/collation normalization after actual metadata comparison, schema-scoped discovery and fail-closed structured inventory comparisons.

## Candidate implementation
A same-run evidence job validates six source-SHA-bound artifacts for browser/SQLite, MySQL queue recovery, QR/enrollment contention, settlement contention, migration restoration and 50-user HTTP load. Missing, stale, malformed or insufficient evidence fails the lab gate. It never grants production or tenant onboarding authorization. CI pull-request checkout SHA may be the synthetic merge commit; acceptance is scoped to the checked-out source, not a claim of independent approval.

Six additional games have a separate default-off, testing-only native replay surface, tenant/member-bound runs, pinned rules and seed, strict proof kinds, server-derived scoring, replay retries and no legacy or financial writes. After Hours and Cafe Rush have route and original-frame contracts; Cafe Critters, Cafe Drift, Coffee Crash and Open World have their corresponding action/frame/finite-route contracts. No financial prize, leaderboard, unrestricted Open World, main visual shell integration or deployment is claimed. NativeTurnRehearsalAdapter is an isolated client adapter, not an installed renderer. Existing Dino-Run fixture path is unchanged.

## Acceptance boundaries
F-01 through F-12 operational gates stay open until independently evidenced. Lab success cannot close them. No independent reviewer signoff, real tenant migration, production credentials, global write freeze, physical mobile/PWA acceptance, or all-game visual runtime acceptance has been obtained. Candidate inherits stacked dependencies; mirrored fixes may require ancestry reconciliation before merge. Main remains unchanged.

Tests authored: four acceptance-gate Node scenarios, four native turn replay PHPUnit scenarios and one additional client adapter test. Results must come from CI, not this document.
