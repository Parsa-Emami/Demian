# Source-bound baseline audit

Baseline commit: a730783d7048e13a366c77390c114626a108733b. This is a targeted architectural inspection of directory inventories and selected sources, not a full code-path/security audit or executed test suite. Findings and source blob IDs are recorded in [baseline.json](baseline.json). Recheck any changed source at DEA-02.

## A-01 — AGENTS.md
Preserve current engine, identity, input, fixed simulation and release controls.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/AGENTS.md).

## A-02 — demian/composer.json
Laravel ^13.8, PHP ^8.3 declaration; Domain PSR-4 mapping; production PHP 8.4 contract differs from CI 8.3.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/demian/composer.json).

## A-03 — demian/docs/DDD-BACKEND-MIGRATION.md
Existing DDD contexts Economy, GameEngine, UserManagement; adapt rather than replace.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/demian/docs/DDD-BACKEND-MIGRATION.md).

## A-04 — demian/app/Providers/AppServiceProvider.php
Clock and transaction ports bound; current request throttling.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/demian/app/Providers/AppServiceProvider.php).

## A-05 — demian/app/Infrastructure/DatabaseTransaction.php
Existing Laravel transaction adapter.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/demian/app/Infrastructure/DatabaseTransaction.php).

## A-06 — demian/database/migrations/2026_11_05_000000_create_arcade_platform_tables.php
Global player token and leaderboard uniqueness; no tenant key in initial arcade schema.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/demian/database/migrations/2026_11_05_000000_create_arcade_platform_tables.php).

## A-07 — demian/routes/web.php
Cashier and cafe admin routes; existing capability gates.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/demian/routes/web.php).

## A-08 — demian/routes/api.php
v1 arcade APIs; player and staff security boundaries.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/demian/routes/api.php).

## A-09 — demian/docs/ROADMAP-90-PHASE-19.md
BI exists, global report capability; no actual POS or causal ROI.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/demian/docs/ROADMAP-90-PHASE-19.md).

## A-10 — demian/docs/ROADMAP-90-PHASE-20.md
Pilot measurement workflow only; exclusive events still outstanding.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/demian/docs/ROADMAP-90-PHASE-20.md).

## A-11 — demian/docs/gameplay/PHASE_10_CPANEL_PRODUCTION_ARCHITECTURE.fa.md
Static + separate Laravel API; DB-backed session/cache/queue; real cPanel acceptance external.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/demian/docs/gameplay/PHASE_10_CPANEL_PRODUCTION_ARCHITECTURE.fa.md).

## A-12 — demian/docs/gameplay/PHASE_11_FINAL_QA_GO_NO_GO.fa.md
Production NO-GO absent human evidence.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/demian/docs/gameplay/PHASE_11_FINAL_QA_GO_NO_GO.fa.md).

## A-13 — demian/docs/combat-universe/DCU-MASTER-ROADMAP.md
Combat preview only, independent roadmap and acceptance.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/demian/docs/combat-universe/DCU-MASTER-ROADMAP.md).

## A-14 — .github/workflows/arcade-backend.yml
SQLite/MySQL CI matrix.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/.github/workflows/arcade-backend.yml).

## A-15 — .github/workflows/deploy-demian-pages.yml
Full PR frontend and reusable backend checks; preserves asset gates.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/.github/workflows/deploy-demian-pages.yml).

## A-16 — demian/tools/run_js_tests.mjs
Recursively collects .test.js, so contract test integrates without modifying workflow.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/demian/tools/run_js_tests.mjs).

## A-17 — LICENSE
MIT grants nonexclusive commercial use; cannot promise exclusivity.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/LICENSE).

## A-18 — demian/docs/licenses/ASSET-LICENSES.md
Original reference media retain original rights.
[Source at baseline](https://github.com/Parsa-Emami/Demian/blob/a730783d7048e13a366c77390c114626a108733b/demian/docs/licenses/ASSET-LICENSES.md).

## Architectural gaps and preservation
- Domain inventory: src/Domain/{Arcade,Economy,GameEngine,Shared,UserManagement}; app/Services/{Arcade,Characters,Events}. Arcade service directory holds replay, reward, coupon, staff, identity, analytics and operations: identify ownership before extracting modules. Do not mistake namespace existence for complete DDD adoption.
- resources/js/game has application, contracts, games, combat, characters, rendering2d, rendering3d, runtime, network, telemetry and security; preserve deterministic simulation and separate presentation. No game art work in this phase.
- Current branch RBAC is not SaaS tenant isolation. Initial arcade player/run/replay/leaderboard schema has global uniqueness. Audit every later migration and all queries, jobs, exports and caches before tenancy cutover. No claim that an existing exploitable vulnerability was demonstrated.
- Existing loyalty, mission, referral, notification, commercial analytics and pilot services are reusable. Do not duplicate them. No live payments, tenant isolation, trademark registration, paying customers or causal ROI verified. Exclusive cafe events remain an independent open deliverable.
- Current CI uses PHP 8.3 and MySQL 8.4; production contract PHP 8.4. DEA-02 must verify actual lockfile/platform compatibility and add PHP 8.4 coverage without changing production requirements implicitly.
- Production, ranked, reward and art acceptance remain governed by existing fail-closed gates. Combat remains opt-in preview. No claim of physical device or cPanel validation.
