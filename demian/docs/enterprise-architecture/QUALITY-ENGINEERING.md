# DEA-61 — Enterprise quality engineering and cumulative acceptance

## Quality strategy

Preserve existing PHPUnit unit/feature suites, strict architecture fitness, SQLite/MySQL matrix, tenant dashboard and native-runtime Chromium fixtures, security/finance/operational certification, cPanel package rehearsal, recovery and release gates. Do not replace failing tests with mocks or bypass real acceptance. Add deterministic stale-service-worker tests, a narrowly scoped mutation check, exact-source JUnit aggregate and independent Chromium quality workflow. The previous infrastructure, telemetry and Redis labs remain separate evidence.

## Defect remediation: PWA release cache race

Prior Chromium run 48042910089 failed in check_tenant_pwa_scopes.mjs line 69 because the old scope-A cache was present after update. A plausible mechanism is read paths calling CacheStorage.open after activation deletes old caches (open creates missing caches). Replace read-only cache operations with CacheStorage.match scoped by cacheName, and restrict manifest population to installation. Never scan across tenant cache names. Strengthen the fixture to observe controllerchange in both clients, fetch after activation and assert obsolete cache absence and foreign-scope retention. A deterministic fixture forbids cache creation on stale manifest, navigation and icon reads; a targeted mutant reintroduces open and must be rejected. Actual Chromium update, offline, rollback and corrupted-manifest scenarios remain mandatory. This repair is a candidate until browser CI passes; no physical device acceptance claim.

## Readiness fault contract

DEA-58 repeatedly stopped after the database outage step, without reporting the HTTP status. Add a diagnostic status on mismatch and narrowly map QueryException on GET /api/v1/arcade/health to the existing redacted 503 contract, including database-backed throttle failures before the controller. Keep existing throttling and origin authorization. API tests verify exact JSON keys, no-store, no sensitive SQL/credential content and no change to unrelated route failures. The underlying outage cause is not proven until the container lab reruns.

## Redis integration suite separation

DEA-60 backend runs reached PHPUnit success (687 tests; one Redis-only skip), but DEA-34 financial evidence rejected the skipped test. Move the real Redis case outside the default Unit/Feature suites and require it explicitly in the dedicated Redis lab without an environment-dependent skip. Preserve the zero-skip financial policy. This fix requires exact-head matrix and Redis CI acceptance.

## Evidence and quality gates

- Backend matrix runs full PHPUnit before generating exact-SHA JUnit report. Required executed classes: OperationalCertificationTest, EnterpriseObservabilityTest, EnterprisePerformanceTest and EnterpriseQualityContractTest. Fail on empty or failing suite or absent/skipped required class. Report counts separately; no manufactured coverage percentage.
- Independent DEA-61 workflow runs evidence-parser negatives, scoped PWA regression, targeted mutation and Chromium scope/update/rollback/tamper tests.
- Main-only cumulative workflow reads exact current main SHA and paginated workflow runs; latest completed successful push/manual run required per listed workflow. Missing, pending, cancelled, skipped, stale or failing evidence blocks acceptance. Workflow success is diagnostic, not proof of all individual production capabilities. Some labs require manual dispatch on main. No production authorization is emitted; review branch protections and required checks separately.
- Existing DEA-56/57/58/59/60 and PR06 evidence remain required. Historical phase-by-phase audit, real main merge and independent review remain outstanding. No exact-main evidence can be claimed while stacked PRs remain unmerged.

## Remaining quality scope

Extend property-based cases to diverse financial, time and tenant inputs; introduce full mutation tooling with measured mutation score, coverage baseline and risk-based minimums. Verify API schemas and compatibility against real clients. Execute Firefox/WebKit and physical iOS/Android tests in approved labs; Chromium emulation alone is insufficient. Run authorized load, failover, migration and tenant recovery drills against representative data. Verify all security advisories with updated lockfiles and real scans; no suppressions. Track known defects: prior Composer advisory failures, DEA-58 outage acceptance, PWA candidate repair, cumulative integration. Do not certify or deploy until resolved and verified.

## Reproduction

From demian:
    node --test tests/js/architecture/ReleaseCacheRace.test.js tests/js/architecture/TenantPwa.test.js tests/js/architecture/NativePwaLogout.test.js
    node tools/check_tenant_pwa_scopes.mjs
    python3 tools/architecture/test_quality_evidence.py
    python3 tools/architecture/test_cumulative_quality.py

Install locked npm dependencies and Playwright Chromium beforehand. The tests use synthetic data, localhost and isolated browsers.
