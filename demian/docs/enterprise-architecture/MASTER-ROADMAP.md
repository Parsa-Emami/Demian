# DEA roadmap — 70 ordered phase contracts

Canonical machine-readable contract: [roadmap.json](roadmap.json). Each phase has acceptance, dependencies, rollback and evidence path. Existing features are reused; external acceptance cannot be manufactured. All phases after DEA-01 are planned, not implemented.

| Phase | Title | Dependencies | Deliverable |
|---|---|---|---|
| DEA-01 | Comprehensive Enterprise Architecture Audit & Migration Blueprint | — | Baseline inventory, target design, migration, risk register and 70 phase contracts |
| DEA-02 | Domain-Driven Design Foundation & Modular Boundary Enforcement | DEA-01 | Map existing Domain namespaces; establish explicit ports and composition root without moving all code |
| DEA-03 | Context and dependency map | DEA-02 | Inventory imports, calls, tables and owners; publish directed context graph and baseline violations |
| DEA-04 | Application contracts and ADR governance | DEA-03 | Define commands, queries, versioned DTOs, error vocabulary and ADR review rules |
| DEA-05 | Technical debt and dependency governance | DEA-03 | Catalog severity, owners, expiry and remediation; reconcile Composer and npm locks |
| DEA-06 | Architecture fitness baseline | DEA-04, DEA-05 | Executable dependency and layering checks, scoped baselines and CI report |
| DEA-07 | Tenant domain | DEA-06 | Tenant IDs, lifecycle and explicit platform vs tenant scope |
| DEA-08 | Organization and branch hierarchy | DEA-07 | Organization equals tenant boundary; branch belongs to exactly one tenant; staff memberships |
| DEA-09 | Tenant persistence isolation | DEA-08 | Additive tenant keys, composite constraints, repository scope and table ownership matrix |
| DEA-10 | Tenant context resolution | DEA-09 | Trusted host mapping plus authenticated membership; fail closed on missing or mismatched context |
| DEA-11 | Tenant-aware identity | DEA-10 | Explicit player membership, tenant-bound staff sessions and token rotation |
| DEA-12 | Tenant-aware RBAC | DEA-11 | Platform and tenant roles; explicit branch scope and deny by default |
| DEA-13 | Cache, queue and storage isolation | DEA-10, DEA-12 | Tenant-keyed cache, jobs and paths; bounded worker context reset |
| DEA-14 | Tenant provisioning | DEA-09, DEA-12, DEA-13 | Idempotent operator-approved creation and suspend/resume; no automatic financial enablement |
| DEA-15 | Legacy migration | DEA-09, DEA-11, DEA-14 | Map existing records to owner-approved legacy tenant; batch resumable backfill and reconciliation |
| DEA-16 | Tenant isolation acceptance | DEA-12, DEA-13, DEA-15 | Exercise all read/write/export/job/QR/reward surfaces using two tenant fixtures |
| DEA-17 | Platform super-admin | DEA-16 | Separate control-plane authorization, audited scoped support sessions and step-up |
| DEA-18 | Organization owner dashboard | DEA-17 | Tenant scoped summary and settings with approval boundaries |
| DEA-19 | Organization admin dashboard | DEA-18 | Tenant scoped campaigns, players and permissions; no platform privileges |
| DEA-20 | Branch manager dashboard | DEA-19 | Branch-restricted operations and reporting; preserve current CafeAccess semantics |
| DEA-21 | Cashier dashboard | DEA-20 | Reuse current one-use redemption with tenant/branch context |
| DEA-22 | Staff administration | DEA-19, DEA-20 | Tenant memberships, invitations and session revocation |
| DEA-23 | Competition and campaigns | DEA-16, DEA-21 | Tenant competition calendars, ranking and reward budgets; retain rules/replay versions |
| DEA-24 | Organization configuration | DEA-22, DEA-23 | Versioned tenant configuration with safe defaults and feature gates |
| DEA-25 | Subscription domain | DEA-16, DEA-24 | Subscription states independent from coupons; trial/grace/suspend policy |
| DEA-26 | Commercial plans | DEA-25 | Versioned immutable plan terms; currency and period semantics |
| DEA-27 | Feature entitlements | DEA-26 | Server-side entitlement decisions; fail closed with explicit grace policy |
| DEA-28 | Usage metering | DEA-27 | Tenant-scoped deduplicated usage with bounded cardinality |
| DEA-29 | Billing ledger | DEA-28 | Immutable balanced entries or equivalent auditable accounting, integer minor units |
| DEA-30 | Invoices | DEA-29 | Immutable finalized invoice snapshots and legal configuration |
| DEA-31 | Payment provider ports | DEA-30 | Sandbox adapter and deterministic fake; credentials external; no live activation |
| DEA-32 | Payment webhook security | DEA-31 | Verify raw payload signature, timestamp and event identity; outbox deduplication |
| DEA-33 | Subscription lifecycle | DEA-27, DEA-32 | Renewal, cancellation, change, dunning and grace; explicit proration policy |
| DEA-34 | Financial acceptance | DEA-29, DEA-30, DEA-33 | Reconcile provider sandbox, invoices and ledger; separate operator live approval |
| DEA-35 | Tenant branding engine | DEA-16, DEA-24 | Versioned typed brand tokens with allowlisted assets and default fallback |
| DEA-36 | Brand media and typography | DEA-35 | Rights-checked asset uploads and safe rendering, size and type limits |
| DEA-37 | Custom domain management | DEA-35 | Verified domain ownership, unique host map, TLS external approval |
| DEA-38 | Environment customization | DEA-36 | Data-driven cafe environment configuration without collision or game rule changes |
| DEA-39 | Tenant character catalogs | DEA-36, DEA-38 | Rights and DCS art gate per asset; tenant-scoped manifests |
| DEA-40 | Game catalog customization | DEA-27, DEA-38, DEA-39 | Tenant game availability only; versioned rules and no unauthorized ranked activation |
| DEA-41 | Tenant PWA | DEA-37, DEA-40 | Origin-bound manifest, cache and SW release identities; safe upgrade and rollback |
| DEA-42 | Localization and timezone | DEA-24, DEA-41 | Tenant locale/timezone presentation and explicit competition clock version |
| DEA-43 | Tenant analytics | DEA-16, DEA-23 | Scope current BI queries/exports; platform rollups separately authorized |
| DEA-44 | Event analytics contracts | DEA-43 | Versioned minimized events, dedupe, retention and tenant context |
| DEA-45 | Retention analytics | DEA-44 | Defined active/repeat cohorts and coverage metadata |
| DEA-46 | Cohort analytics | DEA-45 | Cohorts by explicitly observed activity with privacy suppression |
| DEA-47 | Customer lifetime value | DEA-46 | Only observed receipts and documented costs; model assumptions explicit |
| DEA-48 | Campaign performance | DEA-43, DEA-47 | Reuse Phase 19/20 metrics, separate descriptive uplift from causal ROI |
| DEA-49 | POS integration port | DEA-48 | Authenticated import adapter, provenance and idempotent receipt ingest |
| DEA-50 | SaaS revenue analytics | DEA-34, DEA-43, DEA-49 | MRR/ARR, churn and invoices from billing ledger only |
| DEA-51 | Zero-trust authorization review | DEA-16, DEA-34, DEA-42, DEA-50 | Inventory all externally reachable operations and object scope |
| DEA-52 | Threat model refresh | DEA-51 | STRIDE by data flow, misuse cases, mitigations and risk owners |
| DEA-53 | Audit integrity | DEA-51 | Append-only scoped records, redaction and tamper detection; no absolute immutability claim |
| DEA-54 | Privacy and governance | DEA-52, DEA-53 | Data classification, retention, export/erasure, lawful retention and operator review |
| DEA-55 | Backup and disaster recovery | DEA-15, DEA-54 | Extend existing cPanel runbooks with tenant recovery and offsite receipt |
| DEA-56 | Supply chain security | DEA-06, DEA-52 | Pin dependencies/actions by reviewed immutable refs and least-privilege CI |
| DEA-57 | SBOM and vulnerability triage | DEA-56 | Generate reproducible component inventory, license review and exception expiry |
| DEA-58 | Observability | DEA-50, DEA-53 | Structured metrics/traces, low cardinality and tenant-safe redaction; OTel optional |
| DEA-59 | SLI/SLO and error budget | DEA-58 | Define measured availability, latency and error targets; no SLA claim |
| DEA-60 | Performance and load | DEA-16, DEA-42, DEA-59 | Disposable MySQL and authorized staging scenarios, 50 then 100 clients |
| DEA-61 | Release gates | DEA-34, DEA-42, DEA-54, DEA-57, DEA-60 | Extend existing Phase 11 fail-closed policy with DEA evidence |
| DEA-62 | Migration safety | DEA-15, DEA-55, DEA-61 | Preflight, expand/contract, compatibility and resumable cutover |
| DEA-63 | Rollback architecture | DEA-62 | Code rollback while preserving committed data; forward repair for irreversible changes |
| DEA-64 | Feature flags | DEA-27, DEA-61, DEA-63 | Scoped defaults off, audited changes and separate financial gates |
| DEA-65 | Resilience testing | DEA-58, DEA-63, DEA-64 | Controlled disposable failure injection for DB/cache/queue/providers |
| DEA-66 | End-to-end regression | DEA-42, DEA-50, DEA-65 | Seven games, practice, optional combat, PWA, legacy and multi-tenant API/browser flows |
| DEA-67 | Independent security acceptance | DEA-52, DEA-54, DEA-66 | External authorized review, physical and financial security evidence |
| DEA-68 | Enterprise documentation | DEA-55, DEA-59, DEA-66 | Operator/developer/admin docs, support and incident runbooks |
| DEA-69 | Evidence-based release audit | DEA-61, DEA-67, DEA-68 | Reconcile phase evidence, exact release SHA and human gates |
| DEA-70 | Enterprise V1 publication | DEA-69 | Owner-approved release, versioned package and explicit rollout/rollback |
