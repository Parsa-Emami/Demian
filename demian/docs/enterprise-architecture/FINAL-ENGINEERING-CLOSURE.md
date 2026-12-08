# DEA-69-CLOSURE — Final engineering acceptance (candidate)

This companion phase follows the official DEA-69 audit and does not change the 70-phase roadmap or declare DEA-70 accepted. No deployment, merge, financial activation, real customer onboarding or independent certification is performed. Keep the existing fail-closed release decision.

## Official scope remediation

| Official phase | Engineering change / acceptance | Remaining independent evidence |
| --- | --- | --- |
| DEA-62 Migration safety | Read-only migration inventory guard compares SHA-256 of common historical migrations, rejects edits/removals before deploy, rejects divergent rollback histories. Existing release migration additions require exact previous:new SHA acknowledgement. Canonical package contains guard. | Real old/new application compatibility on a representative restored database, interrupted backfill/cutover and reconciliation. The file inventory cannot prove SQL compatibility. |
| DEA-63 Rollback architecture | Real cPanel rollback script requires valid current and target release markers, safe journal, migration history comparison, atomic symlink replacement and exact health response. Disposable filesystem tests exercise success, forward restoration, failed health, stale source and tamper rejection. | Actual cPanel staging, approved rollback pair, database integrity and offsite restore. Fixture HTTP and host preflight are deliberately stubbed. |
| DEA-64 Feature flags | Additional candidate-container financial flags explicitly deny enabled and ambiguous values. cPanel preflight rejects ambiguous boolean spellings and disallows staging settlement/policy activation. Laravel fixture tests exercise per-tenant plan policy changes, rejection of unknown keys, deny on cross-tenant access and restoration through a new immutable plan version. | Independent review of every feature and environment flag, actual production permissions and approved feature rollout. Native fixture routes remain testing-only. |
| DEA-65 Resilience | Existing disposable container outage/recovery lab now also probes unsafe optional financial flag injection; existing Redis coordination lab remains mandatory. | Representative queue/provider fault injection, idempotent financial recovery, real load, and independent restore. |
| DEA-66 End-to-end | Dedicated engineering suite plus exact-source backend, package and PWA workflow gates. Browser diagnostic rerun records synthetic scope/release/cache operations, without weakening original assertions. | Full browser/game/device acceptance and original E2E scope; no claim that all tests pass. |
| DEA-67 Independent security | Existing fail-closed image and source security gates remain required; 66 unresolved high/critical image findings with no published fixed version in the previous scan. | Patched or independently reviewed alternate runtime with zero blocking findings, independent authorized reviewer, physical and financial acceptance. |

## Safe migration and rollback usage

The new guard is included in the backend artifact and uses only canonical real directories, regular migration files and SHA-256, with no database access or secrets. It reports additions and removals; it does not read the migration table or run migrations. Do not edit historical migrations to satisfy it. Create a reviewed new forward migration instead.

When the existing cPanel deploy script detects new migration files beside a prior active release, it requires the environment acknowledgement `DEMIAN_MIGRATION_COMPATIBLE_PAIR=OLD_SHA:NEW_SHA`, supplied only after an operator verifies an independently restored staging database, old and new code compatibility, migration interruption/retry and reconciliation. The acknowledgement is not proof; do not generate it automatically. Never reverse migrations automatically, overwrite real data, or infer compatibility merely from unchanged file hashes.

Code rollback still requires the existing explicit compatibility acknowledgement. Both releases need exact markers; common migration files must match, and histories must be comparable. The journal must be writable and not a symlink. Failure of the target health response restores the original code; no artisan command is executed by rollback. Real schema and data integrity must be checked independently before resuming financial writes.

## Reproduce

From repository root, run `python3 demian/tools/architecture/test_release_operations.py` in a disposable local environment with PHP 8.4, Python 3 and standard GNU utilities. The suite uses temporary directories and a fake local curl executable, not a remote host. The dedicated workflow runs this suite, actual migration inventory and targeted Laravel SQLite tests; the existing full MySQL and SQLite backend, cPanel exact archive, browser and container workflows remain separately required.

For diagnostic browser reproduction only: `cd demian && DEMIAN_PWA_CACHE_TRACE=1 node tools/check_tenant_pwa_scopes.mjs`. The synthetic localhost test server logs bounded cache calls from its own fixture workers; production template, scopes and private-data assertions remain unchanged. The ordinary browser test still runs first and retains its failure result if the diagnostic rerun succeeds.

## Release decision

This is concrete engineering remediation, not closure of every release blocker. The audit still requires original roadmap phase evidence, exact-main workflows, actual image security and Chromium acceptance, representative load, restore, signed artifact and independent human review. All six scope-gap classifications remain open until the underlying evidence is accepted. DEA-70 is not published.
