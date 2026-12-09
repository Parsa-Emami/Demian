# Architectural decision log — provisional baseline decisions

Decisions govern the proposed migration subject to review and evidence. Supersede with a numbered ADR when evidence changes; no runtime implementation implied.

## ADR-001 — Modular monolith
Decision and rationale: Microservices and full rewrite rejected initially; retain existing Laravel and PSR-4 domains; extract only on measured need.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-002 — Bounded contexts
Decision and rationale: Reuse existing contexts and services; explicit owned tables and ports before moves.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-003 — Tenancy
Decision and rationale: Shared schema first, organization tenant and branch child; dedicated DB option only after requirement.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-004 — Isolation
Decision and rationale: Scoped repositories plus composite constraints; no global scope alone.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-005 — Identity
Decision and rationale: Explicit tenant membership; preserve legacy login and recovery pending migration.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-006 — Authorization
Decision and rationale: Separate platform and tenant roles; deny by default, support step-up.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-007 — Events
Decision and rationale: Versioned domain contracts; no synchronous network dependency.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-008 — Outbox
Decision and rationale: Transactional outbox only when durable cross-boundary delivery is needed; idempotent consumer.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-009 — Migration
Decision and rationale: Expand/backfill/validate/switch/contract, no destructive live rollback.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-010 — API versioning
Decision and rationale: Keep existing v1; additive contracts and explicit breaking version.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-011 — Cache
Decision and rationale: Scope keys and invalidation by tenant; database cache supported.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-012 — Queue
Decision and rationale: Bounded database queue/cron supported; clear context; retry safely.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-013 — Asset storage
Decision and rationale: Scoped paths and safe media; local storage first, adapter for object storage.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-014 — Subscription
Decision and rationale: Separate billing from cafe vouchers; no live payment in design phase.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-015 — Financial integrity
Decision and rationale: Integer minor units, currency segregation, unique receipts, compensating entries.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-016 — White label
Decision and rationale: Versioned branding, verified host mapping, existing PWA release gates.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-017 — Observability
Decision and rationale: Redacted structured events and low-cardinality metrics; OTel only if justified.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-018 — Recovery
Decision and rationale: Offsite encrypted backups and actual restore evidence; owner-approved RPO/RTO.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-019 — Release
Decision and rationale: Existing Phase 11 remains authoritative; exact SHA evidence and default-off features.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-020 — Game isolation
Decision and rationale: Keep browser fixed-step simulation; server verified results are untrusted until validated.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-021 — Character compatibility
Decision and rationale: DCS/Helia acceptance and fixed proportions unchanged.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-022 — Combat integration
Decision and rationale: Preview stays opt-in; independent DCU release gates.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-023 — Trust boundaries
Decision and rationale: Never trust browser score, host or tenant identity; validate at server.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-024 — Privacy
Decision and rationale: Minimize, scope, export and erase subject to legal retention; no public evidence PII.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.

## ADR-025 — Infrastructure evolution
Decision and rationale: cPanel-compatible DB/cron first; measured capacity determines upgrades.
Consequence: corresponding roadmap phase must demonstrate compatibility, security and rollback; reconsider on measured operational constraint, changed requirements or failed acceptance.
