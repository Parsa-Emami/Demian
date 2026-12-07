# DEA V1 — 70 phase execution checklist

Derived from roadmap.json; canonical prerequisites and evidence paths there. Each phase requires implementation, tests, independent review, exact-head CI, predecessor acceptance, merge and receipt. Current progress is read from roadmap plus live GitHub, not this checklist.

| Phase | Deliverable | Acceptance |
|---|---|---|
| DEA-01 — Comprehensive Enterprise Architecture Audit & Migration Blueprint | Baseline inventory, target design, migration, risk register and 70 phase contracts | Validate contract graph, baseline source references and additive-only diff |
| DEA-02 — Domain-Driven Design Foundation & Modular Boundary Enforcement | Map existing Domain namespaces; establish explicit ports and composition root without moving all code | Dependency rules reject framework imports in new pure domain code and cyclic module imports |
| DEA-03 — Context and dependency map | Inventory imports, calls, tables and owners; publish directed context graph and baseline violations | Detect cycles and unowned tables; allow only reviewed expiring exceptions |
| DEA-04 — Application contracts and ADR governance | Define commands, queries, versioned DTOs, error vocabulary and ADR review rules | Contract compatibility fixtures and invalid dependency tests |
| DEA-05 — Technical debt and dependency governance | Catalog severity, owners, expiry and remediation; reconcile Composer and npm locks | Reject new unapproved dependency cycles and expired exceptions |
| DEA-06 — Architecture fitness baseline | Executable dependency and layering checks, scoped baselines and CI report | Positive and negative fixtures; existing tests remain enabled |
| DEA-07 — Tenant domain | Tenant IDs, lifecycle and explicit platform vs tenant scope | Reject invalid IDs and invalid state transitions |
| DEA-08 — Organization and branch hierarchy | Organization equals tenant boundary; branch belongs to exactly one tenant; staff memberships | Reject cross-tenant branch and membership references |
| DEA-09 — Tenant persistence isolation | Additive tenant keys, composite constraints, repository scope and table ownership matrix | SQLite and MySQL negative cross-tenant FK/read/write tests |
| DEA-10 — Tenant context resolution | Trusted host mapping plus authenticated membership; fail closed on missing or mismatched context | Spoofed host, header, path, cache and session tests |
| DEA-11 — Tenant-aware identity | Explicit player membership, tenant-bound staff sessions and token rotation | Replay token across tenants fails; legacy account recovery preserved |
| DEA-12 — Tenant-aware RBAC | Platform and tenant roles; explicit branch scope and deny by default | Permission matrix; IDOR and privilege escalation negatives |
| DEA-13 — Cache, queue and storage isolation | Tenant-keyed cache, jobs and paths; bounded worker context reset | Sequential cross-tenant job and stale cache tests; path traversal negatives |
| DEA-14 — Tenant provisioning | Idempotent operator-approved creation and suspend/resume; no automatic financial enablement | Retry/concurrency, partial failure and suspension tests |
| DEA-15 — Legacy migration | Map existing records to owner-approved legacy tenant; batch resumable backfill and reconciliation | Restore rehearsal; exact row counts and financial ledger reconciliation |
| DEA-16 — Tenant isolation acceptance | Exercise all read/write/export/job/QR/reward surfaces using two tenant fixtures | Zero cross-tenant disclosure or mutation; migration and legacy regressions |
| DEA-17 — Platform super-admin | Separate control-plane authorization, audited scoped support sessions and step-up | Tenant admin cannot enter control plane; support expiry tests |
| DEA-18 — Organization owner dashboard | Tenant scoped summary and settings with approval boundaries | Two-tenant browser and HTTP access matrix |
| DEA-19 — Organization admin dashboard | Tenant scoped campaigns, players and permissions; no platform privileges | IDOR and role-specific UI/API tests |
| DEA-20 — Branch manager dashboard | Branch-restricted operations and reporting; preserve current CafeAccess semantics | Cross-branch denial and branch report reconciliation |
| DEA-21 — Cashier dashboard | Reuse current one-use redemption with tenant/branch context | Concurrent two-cashier redemption exactly once; old receipts preserved |
| DEA-22 — Staff administration | Tenant memberships, invitations and session revocation | Last-owner safeguards, revocation and audit tests |
| DEA-23 — Competition and campaigns | Tenant competition calendars, ranking and reward budgets; retain rules/replay versions | Tenant score separation, reward idempotency and budget race tests |
| DEA-24 — Organization configuration | Versioned tenant configuration with safe defaults and feature gates | Invalid settings rejected; rollback and legacy behavior tests |
| DEA-25 — Subscription domain | Subscription states independent from coupons; trial/grace/suspend policy | Transition matrix, clock boundary and retry tests |
| DEA-26 — Commercial plans | Versioned immutable plan terms; currency and period semantics | Historical plan price unchanged; invalid currency rejection |
| DEA-27 — Feature entitlements | Server-side entitlement decisions; fail closed with explicit grace policy | Plan bypass and stale cache tests |
| DEA-28 — Usage metering | Tenant-scoped deduplicated usage with bounded cardinality | Duplicate events, period boundaries and reconciliation |
| DEA-29 — Billing ledger | Immutable balanced entries or equivalent auditable accounting, integer minor units | Concurrency, reversal, rounding and currency segregation |
| DEA-30 — Invoices | Immutable finalized invoice snapshots and legal configuration | Totals, duplicate numbering and correction fixtures |
| DEA-31 — Payment provider ports | Sandbox adapter and deterministic fake; credentials external; no live activation | Timeout, retry, provider mismatch and no-secret tests |
| DEA-32 — Payment webhook security | Verify raw payload signature, timestamp and event identity; outbox deduplication | Forged, replayed, delayed and out-of-order events |
| DEA-33 — Subscription lifecycle | Renewal, cancellation, change, dunning and grace; explicit proration policy | Clock, retry and concurrent subscription state tests |
| DEA-34 — Financial acceptance | Reconcile provider sandbox, invoices and ledger; separate operator live approval | Exact balance, refund reversal and signed webhook negatives |
| DEA-35 — Tenant branding engine | Versioned typed brand tokens with allowlisted assets and default fallback | Invalid tokens, cross-tenant asset and accessibility tests |
| DEA-36 — Brand media and typography | Rights-checked asset uploads and safe rendering, size and type limits | Malicious SVG/file, contrast and fallback tests |
| DEA-37 — Custom domain management | Verified domain ownership, unique host map, TLS external approval | Host spoofing, takeover and stale mapping tests |
| DEA-38 — Environment customization | Data-driven cafe environment configuration without collision or game rule changes | Deterministic collision/replay and mobile performance regression |
| DEA-39 — Tenant character catalogs | Rights and DCS art gate per asset; tenant-scoped manifests | Character identity, pivot and asset isolation checks; human art approval external |
| DEA-40 — Game catalog customization | Tenant game availability only; versioned rules and no unauthorized ranked activation | Catalog/rules compatibility and entitlement tests |
| DEA-41 — Tenant PWA | Origin-bound manifest, cache and SW release identities; safe upgrade and rollback | Offline, logout, cache isolation and update tests |
| DEA-42 — Localization and timezone | Tenant locale/timezone presentation and explicit competition clock version | DST and Tehran legacy fixtures; integer currency formatting |
| DEA-43 — Tenant analytics | Scope current BI queries/exports; platform rollups separately authorized | Cross-tenant export and totals reconciliation |
| DEA-44 — Event analytics contracts | Versioned minimized events, dedupe, retention and tenant context | Schema, duplicate event and privacy tests |
| DEA-45 — Retention analytics | Defined active/repeat cohorts and coverage metadata | Known fixture denominators; missing data stays null |
| DEA-46 — Cohort analytics | Cohorts by explicitly observed activity with privacy suppression | Small cohort suppression, window boundaries and replay tests |
| DEA-47 — Customer lifetime value | Only observed receipts and documented costs; model assumptions explicit | Absent POS/cost data returns unknown; currency and erasure tests |
| DEA-48 — Campaign performance | Reuse Phase 19/20 metrics, separate descriptive uplift from causal ROI | Matched window and missing evidence tests |
| DEA-49 — POS integration port | Authenticated import adapter, provenance and idempotent receipt ingest | Duplicate, malformed and foreign-tenant receipts rejected |
| DEA-50 — SaaS revenue analytics | MRR/ARR, churn and invoices from billing ledger only | Reconcile currencies, credits and trial exclusion |
| DEA-51 — Zero-trust authorization review | Inventory all externally reachable operations and object scope | Deny by default, token replay and tenant privilege tests |
| DEA-52 — Threat model refresh | STRIDE by data flow, misuse cases, mitigations and risk owners | Trace threats to negative tests or explicit release blockers |
| DEA-53 — Audit integrity | Append-only scoped records, redaction and tamper detection; no absolute immutability claim | Mutation detection, access isolation and no-secret checks |
| DEA-54 — Privacy and governance | Data classification, retention, export/erasure, lawful retention and operator review | Export/erasure cross-tenant tests and financial preservation |
| DEA-55 — Backup and disaster recovery | Extend existing cPanel runbooks with tenant recovery and offsite receipt | Disposable restore, reconcile ledger, independent real restore gate |
| DEA-56 — Supply chain security | Pin dependencies/actions by reviewed immutable refs and least-privilege CI | Dependency review and workflow privilege checks |
| DEA-57 — SBOM and vulnerability triage | Generate reproducible component inventory, license review and exception expiry | Validate SBOM completeness and failure policy |
| DEA-58 — Observability | Structured metrics/traces, low cardinality and tenant-safe redaction; OTel optional | No PII/secrets, context reset and alert tests |
| DEA-59 — SLI/SLO and error budget | Define measured availability, latency and error targets; no SLA claim | Synthetic alert and missing-data behavior tests |
| DEA-60 — Performance and load | Disposable MySQL and authorized staging scenarios, 50 then 100 clients | Report exact environment and p95/p99; resource limits and no data loss |
| DEA-61 — Release gates | Extend existing Phase 11 fail-closed policy with DEA evidence | Reject stale SHA, missing reviewer and mismatched evidence |
| DEA-62 — Migration safety | Preflight, expand/contract, compatibility and resumable cutover | Backfill interruption, rollback and reconciliation fixtures |
| DEA-63 — Rollback architecture | Code rollback while preserving committed data; forward repair for irreversible changes | Restore drill and old/new compatibility tests |
| DEA-64 — Feature flags | Scoped defaults off, audited changes and separate financial gates | Unknown flags deny, rollback and tenant scope tests |
| DEA-65 — Resilience testing | Controlled disposable failure injection for DB/cache/queue/providers | No duplicate rewards/billing; bounded retry and recovery |
| DEA-66 — End-to-end regression | Seven games, practice, optional combat, PWA, legacy and multi-tenant API/browser flows | Existing and new full suites pass on exact candidate |
| DEA-67 — Independent security acceptance | External authorized review, physical and financial security evidence | No unresolved critical/high release blockers; reviewer receipts |
| DEA-68 — Enterprise documentation | Operator/developer/admin docs, support and incident runbooks | Clean install rehearsal and runbook evidence |
| DEA-69 — Evidence-based release audit | Reconcile phase evidence, exact release SHA and human gates | Reject missing/stale evidence; no automatic activation |
| DEA-70 — Enterprise V1 publication | Owner-approved release, versioned package and explicit rollout/rollback | Existing Phase 11 plus DEA approval; real infrastructure/payment gates |
