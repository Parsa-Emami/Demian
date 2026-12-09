# DEA-03 context and data ownership map

Baseline: 301c2f6e35520a61f9e63d5968f099444e2b24d7. Stacked on DEA-02 #172 and DEA-01 #171. Ownership is proposed governance, not a runtime access grant. All 37 migration files were inspected for literal Schema::create declarations; 73 migration-created tables and the framework migrations table have exactly one named logical owner in [table-ownership.json](table-ownership.json).

| Owner | Tables | Intended write boundary |
|---|---:|---|
| platform-identity | 3 | platform-identity application/adapter |
| platform-operations | 6 | platform-operations application/adapter |
| character-assets | 1 | character-assets application/adapter |
| legacy-events | 2 | legacy-events application/adapter |
| player-identity | 2 | player-identity application/adapter |
| game-replay | 2 | game-replay application/adapter |
| competition | 12 | competition application/adapter |
| reward-coupon | 16 | reward-coupon application/adapter |
| staff-access | 2 | staff-access application/adapter |
| fraud | 5 | fraud application/adapter |
| referral | 5 | referral application/adapter |
| cafe-branch | 4 | cafe-branch application/adapter |
| campaign | 3 | campaign application/adapter |
| commercial-analytics | 5 | commercial-analytics application/adapter |
| loyalty | 3 | loyalty application/adapter |
| notification | 3 | notification application/adapter |

## Inventory and limitations
Run from demian: `php tools/architecture/context_map.php > context-map.json`. The scanner inventories PHP files in app, src/Domain, routes, config, bootstrap and database migration/factory/seeder directories. It emits deterministic named-reference edges, unresolved references, candidate table accesses and read/write method signals with file/line references, transaction/lock sites and dynamic table candidates. CI uploads the exact-candidate report. A file-level signal is NOT proof of an individual query's read/write behavior; raw SQL, indirect Eloquent calls, closures, aliases, grouped imports and dynamic targets require manual review. No claim of complete semantic call graph. Legacy service dependencies remain compatibility edges until reviewed. Table scope classification remains proposed until DEA-09; no data isolation implemented here.

## Transaction boundaries
- Replay: start/complete and idempotency in ArcadeRunService/ArcadeTurnRunService; verified results feed competition, not directly billing.
- Competition: WeeklySettlementService/WeeklyAwardFinalizationService and associated allocation/locks; preserve sealed outcomes and current coordinator.
- Reward: CouponIssuanceService, InCafeCouponService, RewardCampaignService; issuance, redemption and ledger consistency remain atomic; no subscription ledger mixed in.
- Staff and fraud: CafeStaffAdminService, ArcadeAntiCheat and ArcadeFraudAppeals; audit and privilege updates retain existing transaction scope.
- Referrals, quiet offers and pilot: existing per-feature lock records and unique constraints; do not change locking order without evidence.
- Analytics: RetentionReader read-only port and existing reporting snapshot; no ownership of underlying receipt/identity tables.
- Infrastructure DatabaseTransaction implements shared port; no blanket cross-domain transaction rewrite. Report names potential transaction boundaries; exact call graph and transaction nesting require review before migration.

## Dependency rules
Keep pure Domain/Application guard from DEA-02; no new unregistered modules or cycles. New migration table without owner, duplicate create, unregistered model, unresolved dynamic create/rename or explicit unowned DB::table literal fails inventory. Dynamic table usage elsewhere is reported for review; this is not an authorization system. No claim of absence of SQL injection or cross-tenant leakage.
