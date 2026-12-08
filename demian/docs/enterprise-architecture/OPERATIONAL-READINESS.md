# DEA-64 — Enterprise operational readiness and service management

**Candidate implementation; independent repository integration and CI pending.**

The service catalog is an operations-as-code draft: nine services, eight runbooks, four candidate configuration assets and three open problems. Roles are proposed, not appointed people. The validator checks identifiers, ownership, dependency cycles, runbooks, asset paths, problem status, proposed capacity and change policy. It does not verify that configuration assets exist in the upstream repository or that services are deployed; actual CMDB discovery and owner assignment remain required. The triage CLI classifies bounded synthetic signals and never performs an action or contacts an external service.

Proposed capacity: 50 baseline and 100 target concurrent players, not measured results. Use authorized staging to test p50/p95/p99, DB and queue saturation, failure recovery, tenant isolation and finance invariants under representative traffic. Existing DEA-60 Redis synthetic tests do not certify player concurrency. Proposed API SLO 99.9% rolling 30 days follows DEA-59; no SLA, budget or outage coverage is certified. No maintenance window, alert receiver or production configuration change.

## Acceptance

Run `PYTHONDONTWRITEBYTECODE=1 python3 demian/tools/architecture/test_operational_readiness.py` and `PYTHONDONTWRITEBYTECODE=1 python3 demian/tools/architecture/operational_readiness.py --output /tmp/dea64.json`. Use `--service SVC-02 --signal unavailable` for read-only triage. CI produces a source-bound candidate inventory artifact; it cannot authorize production. Add `.github/workflows/dea64-operational-readiness.yml` to the existing cumulative evaluator after inspecting the actual upstream version. Keep all prior gates.

## Outstanding predecessor work

Previous DEA-63 report identified npm findings for nanoid, postcss, shell-quote, concurrently, source-map-js and vite. No current lockfile or upstream CI was accessible during preparation; do not invent package versions or mark issues fixed. In an authorized checkout inspect the exact lock, run `npm audit --package-lock-only`, plan targeted compatible updates using npm, review changed dependency graph and integrity, run `npm ci`, build and all regression gates, then repeat audit. No force upgrade or suppression. Previous PWA acceptance and stacked PR integration also require actual verification. The attached DEA-55 report describes backup/recovery candidate, with offsite/WORM/PITR and independent restore acceptance pending; preserve these obligations.
