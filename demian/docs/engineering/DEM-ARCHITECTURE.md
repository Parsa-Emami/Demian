# Demian: application architecture and trust boundaries

Read this as a **source map**, not a production acceptance report. This guide was checked against [`eb99484`](https://github.com/Parsa-Emami/Demian/tree/eb9948405a657b4149c2b9d79c7f7585d686659a). Code in `main`, a runnable public practice build, a CI fixture that passes, and a deployed café service are four different things.

| Surface | What it is | What it does not prove |
| --- | --- | --- |
| [Public practice](https://parsa-emami.github.io/Demian/) | Static Vite/JavaScript browser arcade, with a local practice loop | No Laravel API, official rankings, prizes or tenant onboarding |
| Laravel legacy web/API | Versioned arcade API, browser pages and session-protected staff routes | Presence in source is not live activation or multi-tenant isolation of legacy data |
| Tenant-native foundation and lab | Explicit tenant/branch scope, isolated stores and dedicated fixture routes | No public native route, automatic migration, production worker or customer readiness |

## DEM-03: Laravel architecture

```mermaid
flowchart LR
  Browser["Browser practice build"] --> Static["GitHub Pages static assets"]
  Client["Approved backend client"] --> Legacy["Legacy web/API groups"]
  Legacy --> Edge["Origin, auth, validation and throttles"]
  Edge --> Arcade["Arcade services and replay verification"]
  Arcade --> LegacyDB["Legacy arcade tables"]
  Lab["Isolated test fixture"] --> Native["Native gateway / tenant runtime"]
  Native --> Resolve["Verified host + current scoped membership"]
  Resolve --> Tenant["Tenant application / domain"]
  Tenant --> Adapters["Infrastructure repositories"]
  Adapters --> TenantDB["Separate native data plane"]
```

- [Composer](../../composer.json) declares Laravel 13 and maps `App\\` to `app/` and `Domain\\` to `src/Domain/`. [Bootstrap](../../bootstrap/app.php) registers route groups and makes fixture route registration testing-only.
- Controllers/middleware translate and authorize HTTP requests; [application contracts](../enterprise-architecture/APPLICATION-CONTRACTS.md) and the [domain](../../src/Domain/Tenancy/Tenant.php) express typed tenancy rules; infrastructure adapters persist through Laravel's database facilities. The legacy arcade uses existing service/Eloquent paths, not a claim that every module is already behind a domain port.
- The [context map](../enterprise-architecture/CONTEXT-MAP.md) records logical ownership and compatibility dependencies. The [fitness policy](../enterprise-architecture/ARCHITECTURE-FITNESS.md) checks architectural conventions; it is not a complete semantic analysis or a substitute for authorization tests.

## DEM-04: Tenant and branch scoping

A tenant is an organization. A branch belongs to one tenant; branch selection is not proof of membership or permission. The reviewed design uses a shared schema with explicit scope, not a separate database per café and not implicit MySQL row-level security.

1. The [request adapter](../../app/Http/Tenancy/TenantRequestContext.php) supplies a validated request host, not a tenant ID selected by the browser.
2. The [context resolver](../../app/Application/Tenancy/TenantContextResolver.php) checks the verified host mapping against an authenticated, unexpired actor and current tenant/branch/membership records and revisions. No default tenant if the context is absent or invalid.
3. The [database reader](../../app/Infrastructure/Tenancy/DatabaseTenantContextReader.php) resolves host and membership with explicit tenant predicates. [Composite persistence keys](../enterprise-architecture/TENANT-PERSISTENCE.md) enforce owned relationships; the application still checks authorization on each operation.
4. The [tenant permission policy](../../app/Application/Tenancy/TenantPermissionPolicy.php) checks role and target. Roles across an organization and a single branch are different; a valid tenant actor is not implicitly a platform administrator.

The [isolation suite](../../tests/Feature/TenantIsolationAcceptanceTest.php) and its [acceptance scope](../enterprise-architecture/TENANT-ISOLATION-ACCEPTANCE.md) distinguish controlled two-tenant fixtures from unresolved real-data migration, operational guardrails and legacy paths. See the [tenancy contract](../enterprise-architecture/MULTI-TENANT-ARCHITECTURE.md) for design trade-offs.

## DEM-05: Three credential boundaries

| Surface | Authentication | Authorization |
| --- | --- | --- |
| Legacy player API | [Single bearer credential](../../app/Http/Middleware/AuthenticateArcadePlayer.php), looked up by digest with expiry | Current player identity plus resource-specific scope; e.g. only the run owner may complete that run. Selected mutations require legal acknowledgement. |
| Legacy café staff web | [Separate short-lived Laravel session](../../app/Http/Middleware/AuthenticateCafeCashier.php), active/revision-checked staff, production HTTPS requirement | [Action permission middleware](../../app/Http/Middleware/RequireCafePermission.php) in the CSRF-protected web group. Coupons are redeemed in a configured café staff path, not a public checkout API. |
| Native lab | Separate scoped player/staff session; [verified host and current membership](../enterprise-architecture/TENANT-CONTEXT.md) | Audience-specific operations and target checks; fixture-only and disabled by default. No implied bridge between the legacy credential and general native staff access. |

[Security architecture](../enterprise-architecture/SECURITY-ARCHITECTURE.md) and [GitHub Security](https://github.com/Parsa-Emami/Demian/security) (use a private reporting channel for sensitive details).

## DEM-06: From a ranked run to a verified score

The legacy Dino Run path illustrates the distinction; none of these writes are made by static practice.

1. **Reserve a run.** A [start service](../../app/Services/Arcade/ArcadeRunService.php) checks the player and open competition, pins the rules/expiry and issues a server seed. A matching active repeat uses the same player-scoped request ID; conflicting details are not accepted.
2. **Verify the input replay.** Completion checks ownership, rules and expiry, then the server replay verifier derives the score from a bounded input trace. Browser-reported points are not authority.
3. **Persist under locks.** The [completion service](../../app/Services/Arcade/ReplayCompletionService.php) rechecks the player/run/proof and competition before recording a verified score and replay. Same-evidence completion can return the existing result; different evidence is rejected. Eligible best results are projected into leaderboard rows in that transaction.
4. **Settle separately.** Competition seal/finalization, award allocation, issuance and staff redemption are separate actions, not side effects of an individual score update. See [weekly settlement](../../app/Services/Arcade/WeeklySettlementService.php) and [award finalization](../../app/Services/Arcade/WeeklyAwardFinalizationService.php).
5. **Keep the planes separate.** The [native lab](../enterprise-architecture/DEA-CLOSURE-02E.md) uses separately scoped profiles, runs and scores. Do not infer legacy leaderboard write-through, live integration, or real prize settlement from a fixture.

## DEM-07: Background work and optional read protection

- [Queue](../../config/queue.php) and [cache](../../config/cache.php) default to database drivers when no override is configured. This is a source default, not an observed hosting setup.
- The [tenant report scheduler](../../app/Infrastructure/Tenancy/TenantReportScheduler.php) records pending intent under current scope, then schedules its specific job after commit. The [private report design](../enterprise-architecture/TENANT-INFRASTRUCTURE.md) separates scoped metadata, worker validation and file integrity. Cache is a hint, not an authorization decision or a durable ledger. The scheduler does not promise exactly-once delivery, and dispatch failure can leave pending work.
- The [opt-in Redis performance profile](../enterprise-architecture/PERFORMANCE-RESILIENCE.md) is off by default; the [selected leaderboard middleware](../../app/Http/Middleware/LimitOptionalLeaderboardRead.php) uses admission and circuit behavior only when enabled. It does not write scores into Redis, replace SQL, or enable production HA.

## DEM-08: API and verification route

Start with the [API surface guide](DEM-API-SURFACES.md). Source and tests outrank this explanation if they diverge. The repo's [production acceptance issue](https://github.com/Parsa-Emami/Demian/issues/117) is the operational gate. Unverified staging, real-device play, backup/restore, and independent release sign-off are not closed by this documentation.
