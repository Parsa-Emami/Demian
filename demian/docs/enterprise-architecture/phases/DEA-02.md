# DEA-02 — DDD foundation and modular boundary enforcement

Source base: fe8d8188668e32f43d0df171b11ee39ddf153c08; dependency PR #171 remains subject to acceptance. This stacked implementation must not merge into main before DEA-01.

## Implemented
- Preserve Domain PSR-4 namespaces; 32 existing PHP sources inspected, five modules: Arcade (3), Economy (15), GameEngine (8), Shared (2), UserManagement (4). Economy depends on Shared clock and transaction ports; Arcade, GameEngine and UserManagement have no observed imports into other Domain modules. New Analytics application module depends on Arcade/CohortRetention and Shared/Clock.
- Real vertical slice: existing RetentionReport public snapshot API -> RetentionSnapshot use case -> RetentionReader port -> DatabaseRetentionReader adapter. Existing SQL selection, limits, dates, order, strict replay filters and aggregation retained; composition root binds reader. No new queries or schema, no tenant activation. Internal constructor dependency changes; known callers use container resolution.
- PHP tokenizer checks protected Domain/Application directories, module registration, namespace paths, named qualified dependencies, common framework helpers and selected I/O, group imports and module cycles. Existing PHP Unit suite auto-runs gate and negative fixtures. Standalone check: `php tools/architecture/check.php` from demian. Legacy WeeklyContent direct JSON read pinned to exact Git blob 04ccfe533fae1add8300c8d3d72b78a122adfbbe; no blanket exception. Remove via explicit catalog port/compatibility design in DEA-03/04 before expanding the pure domain claim.
- Composer lock declares PHP ^8.3 and platform override 8.3.0; Laravel and PHPUnit packages require compatible 8.3. Existing CI runs 8.3; production target 8.4. Full dependency/platform test remains pending. No change to dependencies.

## Boundary and scope
Domain -> same context or Shared; Shared cannot reference business contexts. Application Analytics -> Domain Arcade/Shared, same Application module. No concrete infrastructure/framework in protected roots. Infrastructure implements application ports and may reference Laravel; providers compose adapters. Legacy app/Services remains a compatibility zone, not certified modular. Static scanner is an incremental guard, not a complete PHP semantic analyzer: dynamic strings, reflection, alias resolution and arbitrary side effects need further review. Complete dependency/call graph, controller/service ownership and table-writer map remain DEA-03/09. Do not claim multi-tenant isolation or independent security certification.

## Acceptance
Run `php tools/architecture/check.php`, PHPUnit EnterpriseBoundaryTest, RetentionSnapshotTest, existing RetentionReportTest and full SQLite/MySQL and frontend checks. Validate exact-head PR diff and both phase dependency and review receipts. No production/financial flag changes. Revert DEA-02 compatible code only; no DB migration rollback needed.
