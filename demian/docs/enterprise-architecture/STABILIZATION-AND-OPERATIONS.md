# DEA-68 — Enterprise documentation and launch stabilization

**Candidate, not production acceptance.** The checked-in roadmap calls DEA-68 Enterprise documentation (operator/developer/admin guides, support and incident runbooks; clean installation rehearsal). The recent stacked branches used additional stabilization/commercial labels for phases 56–67. Those labels do not establish formal acceptance of the original roadmap. Preserve the authoritative titles, dependency graph, baseline and historical receipts; do not infer 68 verified phases from branch numbers.

## Developer: clean installation and evidence

Use an authorized disposable checkout of the exact candidate revision. Requirements: PHP 8.4 with Composer 2 and required platform extensions, Node 24/npm, Python 3, Git, and Chromium tooling for the separate browser acceptance. For the isolated SQLite rehearsal use a temporary database, a new test-only application key, no external services and no real customer data. Do not copy production environment files or credentials.

From `demian/`:

    composer validate --no-check-publish
    composer audit --locked --no-interaction
    composer install --prefer-dist --no-interaction --no-plugins
    composer check-platform-reqs
    npm ci --ignore-scripts
    npm audit --package-lock-only --audit-level=low
    node tools/architecture/dependency_governance.mjs
    node --test tests/js/architecture/DependencyGovernance.test.js tests/js/architecture/FitnessPolicy.test.js
    vendor/bin/phpunit tests/Feature/EnterpriseQualityContractTest.php tests/Feature/EnterpriseSecurityBoundaryTest.php

Run the canonical backend, browser, release, container and cumulative workflows on the exact candidate. The existing npm build command is `npm run build`; use the existing release packaging checks for the full static/PWA and API artifact, not an ad hoc production build. Preserve the source commit, actual test output, artifacts and dependency checks; record failures, not just successes.

## Operator: service startup, health and recovery

See [Infrastructure deployment](INFRASTRUCTURE-DEPLOYMENT.md), [Observability](OBSERVABILITY-SRE.md), [Performance](PERFORMANCE-RESILIENCE.md), [Service catalog](OPERATIONAL-READINESS.md), and [runbooks](operations/OPERATIONAL-RUNBOOKS.md). Use the existing cPanel API-only packaging, preflight, backup and isolated restore/staging drills or the disposable container lab. Never run migrations or restore onto a production database from this candidate. Confirm approved environment, exact signed artifact, owner, external probe, database/cache readiness, queue worker and scheduled jobs. Compare liveness `/up` and readiness `/api/v1/arcade/health`. Health alone does not establish financial, isolation, mobile or operational acceptance.

The container candidate now uses PHP 8.4 Apache on Debian Trixie, installs available OS updates, compiles extensions in a separate stage, resolves shared library package owners and removes compiler/build packages from the runtime. No scan waiver; review fresh image findings, extension checks, non-root/read-only/secret boundaries, DB outage and recovery. Base image digests and reproducibility must still be approved for production. A newer distribution is not proof of zero vulnerabilities.

## Admin and support: tenant and financial boundaries

Review [Security](SECURITY-VALIDATION.md), [Governance](GOVERNANCE-RISK-COMPLIANCE.md), [customer pilot](CUSTOMER-PILOT-READINESS.md), and [commercial launch](COMMERCIAL-LAUNCH-READINESS.md). Platform operator, owner, organization admin, branch manager and cashier must have separately authorized scopes; never use platform privilege as a tenant workaround. Existing native/financial fixtures remain restricted to test-only configuration. Onboarding, subscription publication, coupon redemption, payment, reconciliation and export/erasure require their own explicit acceptance. No real money, real player data or customer messaging in the rehearsal.

Support starts by identifying the authorized tenant/branch and incident type through the approved channel, recording redacted context, routing to the accountable role and using the existing runbook. Escalate security, cross-tenant exposure, financial mismatch or critical outage immediately to a human. Preserve evidence and ledger, do not replay writes, reset arbitrary caches or delete data; independent approval is required before resuming affected activity. Proposed response targets are not an SLA. Assign real staff and secure ticketing/notification systems before launch.

## Stabilization, regression and improvement

| Finding | Candidate action | Required proof |
| --- | --- | --- |
| npm audit reported six vulnerabilities | GitHub-hosted npm resolver without force or scripts, compatible manifest preserved, byte-exact lock imported | exact new-head audit, npm ci, frontend/browser/architecture regression |
| Image scan reported 397 high/critical findings (389 high, 8 critical) | Debian Trixie candidate; OS patching and smaller runtime | fresh Trivy scan, build, non-root and recovery lab |
| Browser timeout after cache activation | verify the actual controller release via existing scoped PACK_STATUS protocol, in both A clients and B scope; preserve rollback, private offline rejection and tamper assertions | actual Chromium success plus physical iOS/Android acceptance |
| FIT-06/10/11/13 dependency drift | append DEP-002 and ADR-055; do not rewrite baseline | strict architecture fitness and historical registry checks |
| Stacked PRs and roadmap divergence | explicit original roadmap reconciliation and cumulative exact-main review | dependency-ordered acceptance, independent review and merge receipts |
| Operational proof outstanding | proposed 50/100 targets, runbook, staged restore and capacity criteria | representative load, restore, mobile devices, signed acceptance |

The npm candidate was produced by runs 48098092341 and 48098634915; both reported zero npm advisories and successful npm ci. Downloaded lock SHA-256 `01836794f5dfda69924bd8797a3229d909d319c8967705e359ec5da19f0878cc`, Git blob `5b6d22216a3a2549ec2518451e2bc7d71e10ce15`. Manifests unchanged. Composer's prior no-advisory report remains a historical observation. No security findings suppressed. Actual latest candidate must pass all checks.

Use `stabilization/register.json` and the existing technical debt registry: an attempted fix remains open debt until exact-source evidence and independent review. Weekly proposed review: inventory new incidents/advisories, assess severity and customer impact, assign accountable role, reproduce in isolated environment, implement and review a targeted change, rerun affected gates and independent acceptance, record actual evidence. Never extend dates or close a blocker merely to pass CI. Track measured error budget, capacity and incident recurrence; do not invent metric values. No automated production action.

## Release and rollback decision

Use [release certification](RELEASE-CERTIFICATION.md) and [quality engineering](QUALITY-ENGINEERING.md). A contract check or clean-install rehearsal is not independent certification. Block on any failed or missing required CI, unreviewed high/critical findings, financial/tenant data integrity failure, unverified restore or physical devices. Preserve historical release and database evidence; only authorized staff perform approved compatible rollback or forward repair. No automatic financial flags or deployment.

All six stabilization records remain unresolved or candidate-fixed. This PR adds engineering evidence only. Formal DEA-68 status is implementation pending CI/review; original DEA-55/59/66 dependencies, clean install, runbook rehearsal and independent acceptance still need closure.

## Follow-up hardening

The prior minimized Trixie image build succeeded and Trivy still reported 66 high/critical findings (65 high, one critical), down from 397. No suppression is permitted. The scanner now uploads its JSON and an exact-source triage summary even on failure; findings with no published fixed version remain blocking, as do fixable findings. The operator must review upstream fixes or evaluate a compatible alternative runtime and retest. No scan is proof of absence of all vulnerabilities.

The PWA follow-up guards reads of absent cache names, validates a fresh manifest for installation and serializes cache mutation across worker generations using scope-specific Web Locks. Opt-in pack mutation requires a supported Web Locks browser; ordinary navigation and installation remain available without that API. The regression fixture models a browser creating a cache on a named lookup and detects guard removal. Actual Chromium and physical device acceptance remain mandatory. No assertion was removed.
