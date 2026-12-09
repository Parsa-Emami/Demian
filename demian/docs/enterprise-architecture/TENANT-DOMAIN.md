# DEA-07 — Tenant domain

Tenant is the independently contracted organization, not a branch and not a separate duplicate Organization aggregate. Canonical lower-case UUID v4/v7 supplied by caller; no sentinel/default tenant, no generator or storage introduced. OrganizationName validates display text (including Persian); it is not an authentication or DNS identity. Stable ID is immutable. Scope has explicit platform/tenant constructors and never resolves headers, sessions or host names. It is a domain intent value, NOT authorization or a capability token; only trusted future application context may construct it. No HTTP or CLI entrypoint registered.

## Lifecycle

| Current | Allowed next |
|---|---|
| pending | active, archived |
| active | suspended |
| suspended | active, archived |
| archived | none |

Register pending at revision 1, platform only. Active tenant use requires matching explicit tenant scope and active state. Platform scope is not implicit tenant access. No automatic activation, default tenant fallback, destructive deletion or financial enablement. Archival is terminal and retains records. Immutable transitions increment revision, reject backward timestamps and preserve original identity; restore checks state/revision parity and emits no events. Equality of timestamps is allowed for operations within the same clock tick. Events are immutable versioned payloads without organization names or contact details. They are not dispatched; future atomic outbox is separate.

## Repository contract

All three operations are platform administration ports, not tenant data query APIs. find must require platform scope, return null only for absent ID and restore without events; insert must atomically reject duplicate IDs and non-pending revision 1 snapshots; replace must require exact expected revision, next revision exactly +1, same identity/name/creation timestamp, valid transition and monotonic timestamp, atomically reject stale or absent record with TenantConcurrencyConflict. Implementations must enforce scope themselves. One transition per persisted update; multiple immutable transitions in memory are useful only for modeling/tests, not a batch write. No production adapter/binding provided; in-memory test fixture demonstrates contract, not DB concurrency proof. Persist events and state atomically in later provisioning/outbox design. DEA-08 adds Branch hierarchy; DEA-09 implements storage constraints; DEA-10–12 establish trusted resolution and access policy. No onboarding before DEA-16. No legal deletion or independent security certification.

Baseline 9d16106738d2bee389565af0b2e4c1ac86bb57af; prior DEA-06 strict CI and mobile acceptance remain prerequisites. Existing application runtime, tables, APIs and flags unchanged.