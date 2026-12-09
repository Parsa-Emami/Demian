# Target architecture and module map

## Decision
Evolve existing Laravel modular monolith with explicit application ports and adapters. Static browser runtime remains independently deployable; no new service mesh, database engine, mandatory Redis, or synchronous network hops. Use DDD only where invariants justify it. Start with existing PSR-4 Domain and App composition root. Add modules incrementally; never duplicate legacy and target writers.

| Context | Owns | Existing integration | Allowed collaboration |
|---|---|---|---|
| Platform/Tenancy | organizations, branches, verified hosts, lifecycle | CafeAccess, branch IDs | exposes verified context to all tenant use cases |
| Identity/Access | players, staff, memberships, credentials | ArcadePlayer, PlayerContact, OTP, CafeAccess | Tenancy; no direct billing/reward table mutations |
| Game Runtime/Catalog | game definitions, versioned rules, replay | Domain GameEngine/Arcade, JS game registry | exposes validated result to Competition |
| Character/Motion/Assets | approved manifests, identity and art | character packs, DCS, Helia | read-only runtime contracts; external art gates |
| Combat | combat simulation, rules and preview | DCU | versioned runtime contracts; independent ranked gate |
| Competition | seasons, scores, rankings, sealed outcomes | WeeklyCompetition/FairScoring/Leaderboard services | consumes replay result; requests Reward |
| Reward/Coupon | issuance, eligibility, liability, redemption | CouponIssuance, InCafeCoupon, WeeklyAward | consumes sealed outcomes; no billing checkout |
| Loyalty/Campaign | XP, missions, referrals, offers | existing policy/services | explicit reward port and analytics events |
| Subscription/Billing | plans, entitlements, invoices, payments | new bounded context; not CouponShopService | Tenancy, external provider port |
| Branding | themes, domains, tenant assets and catalog | existing UI/asset contracts | Tenancy, read-only catalog |
| Analytics | reporting projections, coverage, exports | BusinessAnalytics, CommercialPilot | read interfaces/events; no financial writes |
| Notifications | delivery preferences and transport | BrowserPush, SMS gateway | tenant-scoped outbox jobs |
| Operations/Audit | health, audit, backups, release evidence | ops and Phase 11 | explicit privileged ports; never unrestricted tenant queries |

## Dependencies
HTTP/CLI/jobs -> application use cases -> domain ports -> domain invariants. Infrastructure implements ports; composition root wires adapters. Domain must not import Laravel, HTTP or concrete storage in new pure modules. Cross-context calls go through public application contracts or versioned events; no cross-context direct writes. Existing exceptions inventoried in DEA-03 with owner/expiry; no new unreviewed violations. Shared kernel limited to IDs, clock, money and transaction primitives; no generic service dumping ground. CQRS for reporting where measured; transactional outbox for durable external events with idempotent consumers. No blanket event sourcing. Extract services only when measured workload/team boundaries justify the cost.

## Topology
Browser/PWA (untrusted) -> HTTPS API; staff browser -> CSRF-protected portal; trusted API -> MySQL InnoDB, database cache/queue/session, scoped asset storage; cron executes bounded jobs; provider calls via ports. Staging has separate secrets, database and origins. Keep current cPanel deployment and immutable SHA-bound build. All production claims require real evidence.
