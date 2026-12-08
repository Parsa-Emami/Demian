# Operational runbooks — DEA-64 (draft)

All actions require authorized staff. These runbooks never authorize a deployment, production fault injection, deletion, financial replay or automatic recovery. Record UTC time, exact release, impact, role, evidence references and resolution; do not include credentials or personal data. Confirm the environment and approvals before any state-changing action.

| ID | Detection | Triage and containment | Recovery and exit criteria |
|---|---|---|---|
| RB-01 | PWA update/rollback failure | Check release identity, worker lifecycle and scope-specific caches; preserve other tenant scopes. Pause release. | Reproduce Chromium and physical device flow; validate rollback, offline behavior, tampered manifest denial and tenant isolation. |
| RB-02 | API readiness failure or SQL outage | Check external reachability, /up vs arcade readiness, DB connectivity and approved alerts. Escalate; prevent unsafe financial writes through approved procedures. | Confirm healthy DB, readiness, migration compatibility and financial/tenant integrity; compare to pre-incident baseline. |
| RB-03 | Queue age or failed jobs | Assess criticality, worker capacity, timeout and retry policy. Do not replay financial jobs without idempotency and reconciliation. | Drain approved queues, confirm lag and duplicate prevention, account for failed jobs. |
| RB-04 | Ledger/coupon mismatch | Escalate to finance and security; preserve audit trail; suspend affected operations under approved policy. | Reconcile exact currency totals and immutable ledger; independent approval before resuming writes. |
| RB-05 | Backup or restore failure | Preserve source and backup; verify keys and manifest without exposing secrets. Restore only to isolated target. | Verify data and tenant integrity, legal holds and financial reconciliation, actual RPO/RTO. |
| RB-06 | Redis unavailable or saturated | Check optional read pressure and circuit/bulkhead, avoid unbounded SQL fallback. Preserve core transaction path. | Rehearse approved fallback and recovery, verify admission and latency, no financial impact. |
| RB-07 | Telemetry missing | Distinguish zero traffic, dropped spans, collector outage and scrape failure. Check external probes. | Restore measurement coverage; don't infer availability from absent metrics. Verify alert delivery separately. |
| RB-08 | CI/advisory/release failure | Freeze promotion, identify exact commit/check; inspect redacted logs and dependencies. No waiver or gate bypass. | Regenerate locks using package manager in authorized environment, audit, install, build and rerun exact-source suites; require independent release review. |

## Incident workflow

Detect → establish scope and incident lead → triage (P1/P2 candidate, human confirmation) → approve containment → recover → verify integrity → record postmortem and assigned corrective actions. No automated remediation or pager is configured. The CLI produces a role and runbook suggestion only.

## Change and maintenance

Proposed change record: ID, exact SHA, scope, risk links, planned window, deployment/rollback plan, verification and approvals by engineering, operations and security; finance for financially material changes. Separate requester and approver. No confirmed maintenance window or on-call contacts. Use approved operator process to schedule downtime, notify affected users and verify recovery.
