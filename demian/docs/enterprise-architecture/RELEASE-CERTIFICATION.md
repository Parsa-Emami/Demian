# DEA-66 — Enterprise release certification candidate

This is a read-only engineering evidence gate, not certification, deployment, or approval. The draft depends on DEA-64 operations and DEA-65 pilot contracts. It never enables production, financial flags, or customer data. It does not claim that predecessor checks have passed.

## Required evidence

The versioned plan contains 14 unverified review requirements: architecture/main integration, dependency audit and SBOM, independent security, tenant isolation, financial reconciliation/concurrency, physical iOS/Android acceptance, representative performance, backup/restore, signed release/provenance, staging deployment, rollback and migration compatibility, pilot UAT, privacy/legal, and independent final approval. Assign real owners and obtain independent evidence for each; no auto-approval or self-attestation. Twelve known workflow paths are required based on prior phase contracts; verify the actual names on integration. Additional applicable recovery, deployment and financial workflows must be inventoried on the real repository before approval. Existing gates remain mandatory.

## Workflow history and artifacts

The CLI validates exact source SHA, clean checkout, expected workflow paths, main branch push/manual event, latest run number and attempt, and a 30-day UTC freshness window. Missing, pending, failed, skipped, stale or future results block history screening. It does not attest individual job execution or artifact provenance. The manual main-only workflow retrieves paginated history using the repository's read-only token, checks main SHA before and after evaluation, and never invokes deployment. A successful contract job proves only model validation. A successful history job proves only the observed workflow metadata, not independent approval. Imported JSON is untrusted; the report deliberately leaves `workflow_history_authenticated=false` and `artifact_provenance_verified=false`. Check GitHub's API run provenance, required jobs, artifact IDs, hashes, signatures, and independent reviewers separately.

Optional local artifact verification checks a manifest bound to the exact SHA against actual byte lengths and SHA-256. It rejects missing files, path traversal, symlinks, duplicate names and excess size; it never extracts archives. Use an isolated, immutable directory with no concurrent writers. Matching an untrusted manifest does not establish provenance or completeness. No actual release archive is created or signed by this phase. Size limit: 2 GiB aggregate, 32 files.

## Deployment and rollback rehearsal requirements

1. Establish exact main commit, immutable signed release, approved secrets and environment, isolated staging, baseline and maintenance/communication plan.
2. Run dependency/security scans, tenant and financial regression and operational checks. Restore encrypted backup into separate environment, reconcile ledger, replay and tenant isolation. Record measured RPO/RTO, no production claims.
3. Rehearse compatible migrations (including rollback/forward repair), health, read/write boundaries, mobile physical devices, representative load and monitoring. Use synthetic data and sandbox finance. Preserve old build and immutable backup. No automatic downgrade of database schema or restoration onto production.
4. Stop on failed security, tenant, financial, recovery or privacy evidence. Independent reviewers inspect artifacts and sign the change decision. Rollback requires operator authorization and reconciliation; no automatic production mutation. Require actual post-deploy smoke and audit before closure.

## Reproduce locally

```
PYTHONDONTWRITEBYTECODE=1 python3 demian/tools/architecture/test_operational_readiness.py
PYTHONDONTWRITEBYTECODE=1 python3 demian/tools/architecture/test_pilot_readiness.py
PYTHONDONTWRITEBYTECODE=1 python3 demian/tools/architecture/test_release_certification.py
PYTHONDONTWRITEBYTECODE=1 python3 demian/tools/architecture/release_certification.py --output /tmp/dea66-contract.json
```

For supplied run history: add `--runs /tmp/runs.json --as-of 2026-12-08T12:00:00Z`. For supplied artifacts: add `--artifact-manifest /tmp/manifest.json --artifact-dir /tmp/immutable-artifacts`. Output outside the working tree. Report includes missing workflow files; this is expected in the standalone local candidate containing only DEA-64–66. CI contract explicitly rejects missing workflow files on integration. No fabricated workflow data is used for actual acceptance. Synthetic fixtures are tests only.

## Outstanding integration

Local Git history starts from the standalone DEA-64 import, not Demian's actual main or DEA-63 commit. Apply additive patches on a reviewed remote branch; reconcile actual paths, extend cumulative quality required list with DEA-64–66 as appropriate, and review prior npm advisory remediation and browser/security/backend acceptance. Full historical audit, actual package signing, restore/deploy/rollback, performance, physical device, customer and legal reviews remain open. `release_blocked=true` and `production_authorized=false` are invariant. Do not advertise production readiness or certification.
