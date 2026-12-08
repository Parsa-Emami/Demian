# DEA-69 — Evidence-based release audit

## Decision boundary

The official 70-phase roadmap remains authoritative. This is a read-only audit and a blocked release decision, not a deployment mechanism. A green contract workflow proves the audit itself runs; it does not prove the product is release-ready.

The reconciliation register records the actual observed PRs and commit SHAs for DEA-41 through DEA-68. PRs were observed unmerged on 2026-12-08. Scope labels candidate, partial and scope-gap do not imply formal acceptance. In particular, companion security/governance/operations/pilot/release/commercial branches do not substitute for the official migration safety, rollback, scoped feature flags, resilience, end-to-end regression and independent security phases (DEA-62–67). The audit checks ancestry instead of treating a branch title as proof. Earlier formal evidence is read from the tracked evidence and review registries. A receipt must have matching phase identity, an ancestral source and merge where applicable, success workflow links and a review link. Receipt shape and ancestry do not authenticate the reviewer or independently verify historic workflows.

## Exact-source technical acceptance

The contract workflow checks every phase in the authoritative graph, source evidence, open high/critical or release-blocking debt, reconciliation anchors and seven human gates. A separate main-only manual workflow fetches current GitHub Actions history with read-only permissions, rechecks main before and after the audit, selects latest exact-main run/attempt, rejects stale, future, missing, failed, skipped or pending runs. Evidence must not be copied from another commit. Required workflows include cumulative quality, full backend/tenant/financial acceptance, release, infrastructure, browser, security, governance, performance and documentation checks. Some predecessor workflows require manual dispatch on exact main. The audit never treats PR-only evidence as main acceptance.

Optional local artifact verification checks actual bytes against a SHA-256 manifest bound to the exact checkout; it does not verify signature provenance or reviewer identity. Use immutable, access-controlled artifact storage. Do not commit credentials, private customer logs or customer data. Source identity, independent signed approval and actual underlying artifacts still need owner verification.

## Remaining release blockers

- The npm and Composer audits passed on the DEA-68 candidate. Re-run them on the final source.
- The minimized Trixie image reduced high/critical scan findings from 397 to 66. All findings remain blocking, including those without a published fixed version. Review the structured Trivy report; do not suppress or remove the gate.
- The PWA follow-up guards absent named cache reads, validates fresh install manifests and serializes cache mutation across generations. Actual Chromium and physical device evidence are mandatory; compatibility with browsers lacking Web Locks must be reviewed.
- Architecture Fitness dependency inventory reconciliation and exact-source full backend/financial/tenant suite must be accepted.
- Formal roadmap evidence, predecessor merges, original scope gaps, representative load, restore, signed release, staging/rollback, customer/privacy and independent approvals remain unresolved.

## Reproduce

From repository root, use a clean checkout and full Git history:

    PYTHONDONTWRITEBYTECODE=1 python3 demian/tools/architecture/test_enterprise_release_audit.py
    PYTHONDONTWRITEBYTECODE=1 python3 demian/tools/architecture/enterprise_release_audit.py --output /tmp/dea69-inventory.json

For actual main history use the dedicated workflow. The main audit intentionally returns failure while independent evidence authentication is not implemented or verified. Even all green technical metadata cannot authorize production. Reconcile all original phase scopes and their acceptance records first, then obtain independent review and owner-approved publication. No automatic release, deployment, payment enablement, data migration, or merge.
