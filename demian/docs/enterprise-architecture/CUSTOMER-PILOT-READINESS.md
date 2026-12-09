# DEA-65 — Customer onboarding, UAT and pilot readiness

**Candidate only.** This phase is a proposed next phase following DEA-64, not a verified upstream roadmap contract. It is a read-only planning and evidence-screening layer; it does not create tenants, issue invitations, activate rewards, accept payment, send notifications, or onboard real customers. The only planned environment is isolated staging, one synthetic tenant, no real customer data, sandbox finance, proposed 50 concurrent simulated players. No capacity result or customer acceptance is implied.

## Acceptance sequence

The versioned pilot plan links 11 gates to the DEA-64 service catalog. The dependency graph includes security/release acceptance before tenant provisioning or recovery tests; staff training and sandbox redemption before customer UAT; and exit/rollback rehearsal before independent go/no-go. Owner roles are proposed, not appointed staff. The predecessor workflow list records ten required review anchors, not their current status; verify actual workflow identities and results in the real repository. No new production routes, migrations, credentials or feature switches.

| Gate | Required evidence (not yet collected) |
| --- | --- |
| PIL-01 | Signed scope, eligible customer and exclusions; no contract claimed |
| PIL-02 | Reviewed controller/processor roles, terms, lawful basis, retention, access/export/erasure and consent where applicable |
| PIL-03 | Exact source security, release, supply-chain and cumulative acceptance; zero prohibited unresolved findings |
| PIL-04 | Synthetic tenant provisioning, branch membership, least privilege, invitation/revocation and negative cross-tenant tests using a separate synthetic control tenant outside the pilot |
| PIL-05 | Independent restore rehearsal, approved RPO/RTO, incident response handover and queue monitoring |
| PIL-06 | Staff/cashier training with test accounts, credential rotation and access revocation |
| PIL-07 | Sandbox coupon issuance/redemption, duplicate rejection, ledger and reconciliation invariants; no real money |
| PIL-08 | Actual Chromium/Firefox/WebKit, physical iOS/Android, rollback/offline and measured staging load; 50 simulated concurrent players is a proposed target |
| PIL-09 | Customer acceptance of synthetic scenarios, accessibility and issue triage; recorded feedback without personal data in Git |
| PIL-10 | Independent review of all gates, unresolved problems, legal/finance approvals, rollback and owner decisions |
| PIL-11 | Export/erasure subject to approved retention, disable access, reconcile sandbox records and restore/rollback rehearsal |

## UAT matrix and exit policy

Use disposable staging identities and data: create synthetic cafe and branch, assign owner and cashier, register/recover player, complete verified run, inspect weekly leaderboard, issue sandbox coupon, redeem once and reject replay, deny another tenant's request, revoke staff credentials, simulate DB/cache outage, recover, exercise offline update/rollback, export and remove eligible synthetic records. Capture expected and observed result, exact deployed revision, timestamp, environment and reviewer role in an access-controlled system. Do not commit raw tokens, customer identities, private data or logs. Stop on any isolation, financial, security, restore, privacy, critical outage or withdrawal signal; notify the accountable human role through approved channels, preserve redacted evidence and follow DEA-64 runbook. No auto-restart, deletion, transfer or production action. Live onboarding needs separately approved release decision, customer authorization and deployment controls.

## Evidence screening

`pilot_readiness.py` validates the draft plan, service links, DAG, mandatory predecessor identifiers and safety limits. Optional claim screening rejects missing/failed/pending, stale (>30 days), future, mismatched source, duplicate or malformed claims and active stop conditions. Input records are **untrusted**: SHA-256 format does not verify an artifact, reviewer identity or signature. Even all claimed passes cannot authorize pilot or production; independently fetch, verify and review underlying artifacts. The evaluator is not a replacement for DEA-61 cumulative gate. It returns nonzero for incomplete claim sets and never contacts an external system. No real evidence is included in this package; test claims are synthetic.

## Local reproduction

```sh
PYTHONDONTWRITEBYTECODE=1 python3 demian/tools/architecture/test_operational_readiness.py
PYTHONDONTWRITEBYTECODE=1 python3 demian/tools/architecture/test_pilot_readiness.py
PYTHONDONTWRITEBYTECODE=1 python3 demian/tools/architecture/pilot_readiness.py --output /tmp/dea65.json
PYTHONDONTWRITEBYTECODE=1 python3 demian/tools/architecture/pilot_readiness.py --stop-condition financial-integrity-failure --output /tmp/dea65-triage.json
```

## Integration blockers

GitHub connector was unavailable during preparation. The local candidate contains DEA-64 files and DEA-65 additions, not a clone of Demian. Inspect upstream before applying patches. Integrate both workflow identities into the actual cumulative evaluator and verify predecessor workflow paths; do not overwrite upstream changes. DEA-63's reported npm audit issues, Chromium acceptance, source security, commercial/legal review and cumulative merges remain unverified. No npm lockfile changes or independent capacity/customer acceptance are claimed. The standalone CI workflow has not run remotely. No actual production approval or SLA.
